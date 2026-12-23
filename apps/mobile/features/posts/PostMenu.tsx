import { router } from 'expo-router';
import { Ban, Copy, EyeOff, Flag, GitFork, ListPlus, Pencil, Quote, Repeat2, Trash2, VolumeX } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { View } from 'react-native';
import type { Post } from '@vybex/shared';
import { Confirm, Row, Sheet } from '@/components/ui';
import { toast } from '@/store/ui';
import { deletePost, hidePost, postLink, restrict, toggleRepost } from './actions';
import { editorStart } from '@/features/memes/drafts';
import { AddToPlaylist } from './Playlists';
import { ReportSheet } from './ReportSheet';
import { SendTo } from './SendTo';
/** Opens the editor with the original picture, ready for new text on top. */
const remix = (p: Post) => { const m = p.media[0]; if (!m?.url) return; editorStart.current = { bg: { uri: m.url, width: m.width, height: m.height, name: `Meme by ${p.author.displayName}`, remote: true }, remixOf: p.id }; router.push('/meme/editor'); };
export type MenuKind = 'more' | 'repost' | 'send' | null;
export function PostMenu({ post, kind, onClose, onRemoved }: { post: Post; kind: MenuKind; onClose: () => void; onRemoved?: () => void }) {
  const [report, setReport] = useState(false), [list, setList] = useState(false), [confirm, setConfirm] = useState<'delete' | 'block' | null>(null), a = post.author;
  const then = (f: () => void) => () => { onClose(); f(); };
  const locked = post.visibility !== 'public';
  return <>
    <Sheet open={kind === 'repost'} onClose={onClose}><Row icon={Repeat2} label={post.viewer.reposted ? 'Undo repost' : 'Repost'} hint={locked ? 'Only followers can see this post, so it cannot be reposted' : 'Share it with your followers'} disabled={locked} onPress={then(() => void toggleRepost(post))} /><Row icon={Quote} label="Quote" hint="Add your own words" disabled={locked} onPress={then(() => router.push({ pathname: '/create/post', params: { quote: post.id } }))} /></Sheet>
    <Sheet open={kind === 'send'} onClose={onClose} title="Send post">{kind === 'send' && <SendTo post={post} onClose={onClose} />}</Sheet>
    <AddToPlaylist postId={list ? post.id : null} onClose={() => setList(false)} />
    <Sheet open={kind === 'more'} onClose={onClose}><View>
      {post.kind === 'meme' && post.allowRemix && locked === false && <Row icon={GitFork} label="Remix this meme" hint="Make your own version" onPress={then(() => remix(post))} />}{(post.kind === 'video' || post.kind === 'short') && <Row icon={ListPlus} label="Add to playlist" onPress={then(() => setList(true))} />}
      <Row icon={Copy} label="Copy link" onPress={then(async () => { await Clipboard.setStringAsync(postLink(post.id)); toast('Link copied'); })} />
      {post.viewer.isAuthor ? <><Row icon={Pencil} label="Edit text" onPress={then(() => router.push({ pathname: '/create/post', params: { edit: post.id } }))} /><Row icon={Trash2} danger label="Delete post" onPress={then(() => setConfirm('delete'))} /></>
        : <><Row icon={EyeOff} label="Not interested" onPress={then(() => void hidePost(post))} /><Row icon={VolumeX} label={`Mute ${a.displayName}`} hint="Hide their posts without telling them" onPress={then(() => void restrict(a, 'mute', true))} /><Row icon={Ban} danger label={`Block ${a.displayName}`} onPress={then(() => setConfirm('block'))} /><Row icon={Flag} danger label="Report post" onPress={then(() => setReport(true))} /></>}
    </View></Sheet>
    <Confirm open={confirm === 'delete'} onClose={() => setConfirm(null)} title="Delete this post?" text="The post, its comments and its likes will be gone for good." action="Delete post" onConfirm={async () => { if (await deletePost(post)) onRemoved?.(); }} />
    <Confirm open={confirm === 'block'} onClose={() => setConfirm(null)} title={`Block ${a.displayName}?`} text="You will not see each other's posts or profiles, and neither of you can send messages. They are not told." action="Block" onConfirm={async () => { await restrict(a, 'block', true); onRemoved?.(); }} />
    <ReportSheet target={report ? { type: 'post', id: post.id } : null} onClose={() => setReport(false)} />
  </>;
}
