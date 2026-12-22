import { router } from 'expo-router';
import { Text } from 'react-native';
/** Hashtags and mentions open their page. */
export function RichText({ text, className = '', lines, light }: { text: string; className?: string; lines?: number; light?: boolean }) {
  const parts = text.split(/([#@][\p{L}\p{N}\p{M}_.]{2,40})/gu);
  return <Text numberOfLines={lines} className={`font-sans text-text ${className}`}>{parts.map((p, i) => { if (!/^[#@]/.test(p)) return p; const v = p.slice(1).replace(/\.+$/, ''), tag = p[0] === '#'; return <Text key={i} accessibilityRole="link" className={light ? 'font-bold text-white' : 'font-semi text-link'} onPress={() => router.push(tag ? { pathname: '/tag/[tag]', params: { tag: v.toLowerCase() } } : { pathname: '/user/[username]', params: { username: v.toLowerCase() } })}>{p}</Text>; })}</Text>;
}
