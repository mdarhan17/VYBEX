import type { ReactNode } from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
const I = { stroke: '#15131F', strokeWidth: 5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
/** Original drawings, so memes made with them are free to share. */
export const STICKERS: Record<string, { label: string; art: ReactNode }> = {
  shades: { label: 'Sunglasses', art: <G><Path d="M4 38H96" {...I} /><Path d="M8 38H46V52Q44 68 27 68T8 52Z" fill="#15131F" {...I} /><Path d="M54 38H92V52Q90 68 73 68T54 52Z" fill="#15131F" {...I} /><Path d="M16 46L26 44M62 46L72 44" stroke="#fff" strokeWidth={5} strokeLinecap="round" /></G> },
  sweat: { label: 'Sweat drop', art: <Path d="M50 8Q84 54 74 74T50 92 26 74Q16 54 50 8Z" fill="#5CC8FF" {...I} /> },
  boom: { label: 'Burst', art: <Path d="M50 4L60 28L84 14L76 40L98 50L76 60L86 86L60 74L50 97L40 74L14 86L24 60L2 50L24 40L16 14L40 28Z" fill="#FFD34E" {...I} /> },
  heart: { label: 'Heart', art: <Path d="M50 88Q8 58 10 34T34 12Q46 14 50 28Q54 14 66 12T90 34Q92 58 50 88Z" fill="#FF4D94" {...I} /> },
  arrow: { label: 'Arrow', art: <Path d="M10 18Q44 12 62 58L46 62L76 92L90 52L76 54Q60 4 10 18Z" fill="#EF4444" {...I} /> },
  bubble: { label: 'Speech bubble', art: <Path d="M18 8H82Q96 8 96 22V54Q96 68 82 68H46L26 92V68H18Q4 68 4 54V22Q4 8 18 8Z" fill="#fff" {...I} /> },
  tear: { label: 'Crying eyes', art: <G><Circle cx={28} cy={36} r={20} fill="#fff" {...I} /><Circle cx={72} cy={36} r={20} fill="#fff" {...I} /><Circle cx={30} cy={42} r={8} fill="#15131F" /><Circle cx={70} cy={42} r={8} fill="#15131F" /><Path d="M22 56V92M78 56V92" stroke="#5CC8FF" strokeWidth={14} strokeLinecap="round" /></G> },
  bar: { label: 'Censor bar', art: <Rect x={2} y={38} width={96} height={24} rx={3} fill="#000" /> },
};
export const Sticker = ({ id, size }: { id: string; size: number }) => <Svg width={size} height={size} viewBox="0 0 100 100">{STICKERS[id]?.art}</Svg>;
