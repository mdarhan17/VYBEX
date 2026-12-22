import * as ImagePicker from 'expo-image-picker';
import { LIMITS } from '@vybex/shared';
import type { LocalFile } from '@/services/api';
const toFile = (a: ImagePicker.ImagePickerAsset): LocalFile => { const video = a.type === 'video'; const mime = a.mimeType ?? (video ? 'video/mp4' : 'image/jpeg'); return { uri: a.uri, name: a.fileName ?? `upload.${video ? 'mp4' : 'jpg'}`, mime, type: video ? 'video' : 'image', width: a.width, height: a.height, durationMs: a.duration ?? null }; };
export async function pickImages(max: number = LIMITS.carousel, crop?: [number, number]): Promise<LocalFile[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: max > 1, selectionLimit: max, quality: 0.9, ...(crop ? { allowsEditing: true, aspect: crop } : {}) });
  return r.canceled ? [] : r.assets.slice(0, max).map(toFile);
}
export async function pickVideo(maxSeconds: number): Promise<LocalFile | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], videoMaxDuration: maxSeconds, allowsEditing: true, quality: 0.9 });
  return r.canceled || !r.assets[0] ? null : toFile(r.assets[0]);
}
export async function captureWithCamera(kind: 'image' | 'video', maxSeconds = 60): Promise<LocalFile | null> {
  const p = await ImagePicker.requestCameraPermissionsAsync();
  if (!p.granted) throw new Error('VYBEX cannot use the camera. Allow it in your phone settings.');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: [kind === 'image' ? 'images' : 'videos'], videoMaxDuration: maxSeconds, quality: 0.9 });
  return r.canceled || !r.assets[0] ? null : toFile(r.assets[0]);
}
