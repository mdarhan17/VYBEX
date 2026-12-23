import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileTypeFromFile } from 'file-type';
import sharp from 'sharp';
import { LIMITS } from '@vybex/shared';
import { Media, Post } from '../models/index.js';
import { enqueueVideo } from '../jobs/queues.js';
import { logger } from '../config/logger.js';
import { AppError, badRequest, unavailable } from '../utils/errors.js';
import { toUser } from '../sockets/hub.js';
import { mediaDto } from './present.js';
import { storage } from './storage.js';
const run = promisify(execFile);
const IMAGES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/avif']);
const VIDEOS = new Set(['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/x-m4v']);
const newKey = (ext: string, isPrivate = false) => { const id = randomBytes(18).toString('hex'); return `${isPrivate ? 'p' : 'u'}/${id.slice(0, 2)}/${id}.${ext}`; };

/** The type comes from the file's own bytes. The name and content type sent by the client are ignored. */
export type Purpose = 'post' | 'chat' | 'voice' | 'story' | 'snap';
export async function ingest(ownerId: string, path: string, purpose: Purpose = 'post') {
  const isPrivate = purpose !== 'post';
  if (purpose === 'voice') { try { return await ingestVoice(ownerId, path); } finally { await rm(path, { force: true }); } }
  const type = await fileTypeFromFile(path);
  if (type && IMAGES.has(type.mime)) { try { return await ingestImage(ownerId, path, isPrivate); } finally { await rm(path, { force: true }); } }
  if (type && VIDEOS.has(type.mime) && purpose !== 'chat') return ingestVideo(ownerId, path, purpose);
  await rm(path, { force: true });
  throw new AppError(415, 'unsupported_file', purpose === 'chat' ? 'Chats support photos for now: JPG, PNG, WebP or GIF' : 'Use a JPG, PNG, WebP or GIF image, or an MP4, MOV or WebM video');
}
async function ingestImage(ownerId: string, path: string, isPrivate: boolean) {
  if ((await stat(path)).size > LIMITS.imageBytes) throw new AppError(413, 'file_too_large', 'Images can be up to 12 MB');
  const dir = await mkdtemp(join(tmpdir(), 'vybex-'));
  try {
    // Re-encoding removes location data and anything hidden in the file.
    const full = await sharp(path, { animated: true, limitInputPixels: 50_000_000 }).rotate().resize({ width: 1600, height: 2400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(join(dir, 'f.webp'))
      .catch(() => { throw badRequest('That image could not be read. Try another one.', 'image_unreadable'); });
    await sharp(path, { limitInputPixels: 50_000_000 }).rotate().resize({ width: 480, withoutEnlargement: true }).webp({ quality: 72 }).toFile(join(dir, 't.webp'));
    const meta = await sharp(join(dir, 'f.webp')).metadata();
    const k = newKey('webp', isPrivate), t = newKey('webp', isPrivate);
    const [url, thumbUrl] = await Promise.all([storage.put(k, join(dir, 'f.webp'), 'image/webp'), storage.put(t, join(dir, 't.webp'), 'image/webp')]);
    return mediaDto(await Media.create({ ownerId, type: 'image', isPrivate, ...(isPrivate ? {} : { url, thumbUrl }), keys: [k, t], width: full.width, height: meta.pageHeight ?? full.height, bytes: full.size }));
  } finally { await rm(dir, { recursive: true, force: true }); }
}
async function probe(path: string) {
  // Only plain local files are allowed, so a crafted playlist cannot make FFmpeg open other files or addresses.
  const { stdout } = await run('ffprobe', ['-v', 'error', '-protocol_whitelist', 'file', '-print_format', 'json', '-show_format', '-show_streams', path], { timeout: 20_000 });
  const j = JSON.parse(stdout) as { format: { duration?: string }; streams: { codec_type: string; width?: number; height?: number; tags?: { rotate?: string }; side_data_list?: { rotation?: number }[] }[] };
  const v = j.streams.find((s) => s.codec_type === 'video');
  if (!v?.width || !v.height) throw new Error('no video stream');
  const turned = Math.abs(v.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0) % 180 === 90;
  return { seconds: Number(j.format.duration ?? 0), width: turned ? v.height : v.width, height: turned ? v.width : v.height, audio: j.streams.some((s) => s.codec_type === 'audio') };
}
async function ingestVoice(ownerId: string, path: string) {
  const dir = await mkdtemp(join(tmpdir(), 'vybex-a-')), out = join(dir, 'a.m4a');
  try {
    const { stdout } = await run('ffprobe', ['-v', 'error', '-protocol_whitelist', 'file', '-select_streams', 'a:0', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', path], { timeout: 15_000 });
    if (!stdout.includes('audio')) throw new Error('no audio');
    await run('ffmpeg', ['-y', '-v', 'error', '-protocol_whitelist', 'file', '-i', path, '-t', String(LIMITS.voiceSeconds), '-map', '0:a:0', '-map_metadata', '-1', '-c:a', 'aac', '-b:a', '48k', '-ac', '1', '-movflags', '+faststart', out], { timeout: 60_000 });
    const d = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out], { timeout: 15_000 }), ms = Math.round(Number(d.stdout) * 1000);
    if (!(ms > 200)) throw new Error('empty');
    const k = newKey('m4a', true); await storage.put(k, out, 'audio/mp4');
    return mediaDto(await Media.create({ ownerId, type: 'audio', isPrivate: true, keys: [k], durationMs: ms, bytes: (await stat(out)).size }));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw unavailable('Voice notes need FFmpeg installed on the server', 'ffmpeg_missing');
    throw badRequest('That recording could not be read. Try again.', 'audio_unreadable');
  } finally { await rm(dir, { recursive: true, force: true }); }
}
async function ingestVideo(ownerId: string, path: string, purpose: Purpose) {
  const max = purpose === 'post' ? LIMITS.videoSeconds : LIMITS.storySeconds;
  let info;
  try { info = await probe(path); } catch (e) {
    await rm(path, { force: true });
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw unavailable('Video uploads need FFmpeg installed on the server', 'ffmpeg_missing');
    throw badRequest('That video could not be read. Try another one.', 'video_unreadable');
  }
  if (!(info.seconds > 0) || info.seconds > max + 1) { await rm(path, { force: true }); throw badRequest(`This video can be up to ${max < 120 ? `${max} seconds` : `${max / 60} minutes`} long`, 'video_too_long'); }
  const m = await Media.create({ ownerId, type: 'video', status: 'processing', isPrivate: purpose !== 'post', tempPath: path, width: info.width, height: info.height, durationMs: Math.round(info.seconds * 1000) });
  await enqueueVideo(String(m._id));
  return mediaDto(m);
}
/** Background step: makes an H.264 MP4 that every phone can play, plus a cover image. */
export async function processVideo(mediaId: string) {
  const m = await Media.findById(mediaId).lean();
  if (!m || m.status !== 'processing' || !m.tempPath) return;
  const dir = await mkdtemp(join(tmpdir(), 'vybex-v-'));
  try {
    const out = join(dir, 'v.mp4'), thumb = join(dir, 't.webp'), frame = join(dir, 'f.png');
    await run('ffmpeg', ['-y', '-v', 'error', '-protocol_whitelist', 'file', '-i', m.tempPath, '-t', String(LIMITS.videoSeconds), '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1',
      '-vf', "scale=w='if(gt(iw,ih),min(1280,iw),min(720,iw))':h=-2,format=yuv420p", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-maxrate', '3M', '-bufsize', '6M', '-g', '60',
      '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-movflags', '+faststart', out], { timeout: 15 * 60_000, maxBuffer: 4 << 20 });
    const info = await probe(out);
    await run('ffmpeg', ['-y', '-v', 'error', '-ss', String(Math.min(1, info.seconds / 3)), '-i', out, '-frames:v', '1', frame], { timeout: 60_000 });
    await sharp(frame).resize({ width: 480 }).webp({ quality: 74 }).toFile(thumb);
    const k = newKey('mp4', m.isPrivate), t = newKey('webp', m.isPrivate);
    const [url, thumbUrl] = await Promise.all([storage.put(k, out, 'video/mp4'), storage.put(t, thumb, 'image/webp')]);
    const done = await Media.findByIdAndUpdate(mediaId, { status: 'ready', ...(m.isPrivate ? {} : { url, thumbUrl }), keys: [k, t], width: info.width, height: info.height, durationMs: Math.round(info.seconds * 1000), bytes: (await stat(out)).size, tempPath: null }, { returnDocument: 'after' }).lean();
    if (done) toUser(String(done.ownerId), 'media:status', mediaDto(done));
    await Post.updateMany({ mediaIds: mediaId, status: 'processing' }, { status: 'active' });
    await rm(m.tempPath, { force: true });
  } finally { await rm(dir, { recursive: true, force: true }); }
}
export async function failVideo(mediaId: string, err: string) {
  logger.error({ mediaId, err }, 'video processing failed');
  const m = await Media.findByIdAndUpdate(mediaId, { status: 'failed', tempPath: null }).lean();
  if (m?.tempPath) await rm(m.tempPath, { force: true });
  if (m) toUser(String(m.ownerId), 'media:status', { ...mediaDto(m), status: 'failed' });
  await Post.updateMany({ mediaIds: mediaId, status: 'processing' }, { status: 'failed' });
}
export async function deleteMedia(ids: unknown[]) {
  for (const m of await Media.find({ _id: { $in: ids } }).lean()) {
    await Promise.all(m.keys.map((k) => storage.remove(k)));
    if (m.tempPath) await rm(m.tempPath, { force: true });
    await Media.deleteOne({ _id: m._id });
  }
}
