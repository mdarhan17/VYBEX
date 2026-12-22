import { memo } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import type { Layer } from './drafts';
import { textLines } from './layout';
import { Sticker } from './stickers';
/** Outline first, then fill on top, so letters stay sharp on any background. */
export function MemeText({ layer: l, canvas }: { layer: Layer; canvas: number }) {
  const { size, w, h, lh, lines, outline } = textLines(l, canvas);
  return <Svg width={w} height={h}>{lines.flatMap((t, i) => { const p = { x: w / 2, y: size * 0.98 + i * lh, fontSize: size, fontFamily: 'Jakarta-ExtraBold', textAnchor: 'middle' as const }; return [...(l.outline ? [<SvgText key={`o${i}`} {...p} stroke={outline} strokeWidth={size * 0.2} strokeLinejoin="round" fill="none">{t}</SvgText>] : []), <SvgText key={`f${i}`} {...p} fill={l.color}>{t}</SvgText>]; })}</Svg>;
}
/** Drag with one finger, pinch and twist with two. */
export const LayerView = memo(function LayerView({ layer: l, W, H, selected, locked, onSelect, onChange, onEdit }: { layer: Layer; W: number; H: number; selected: boolean; locked: boolean; onSelect: (id: string) => void; onChange: (id: string, p: Partial<Layer>) => void; onEdit: (id: string) => void }) {
  const dx = useSharedValue(0), dy = useSharedValue(0), ds = useSharedValue(1), dr = useSharedValue(0);
  const commit = (x: number, y: number, s: number, r: number) => { onChange(l.id, { x: Math.min(1, Math.max(0, l.x + x / W)), y: Math.min(1, Math.max(0, l.y + y / H)), scale: Math.min(4, Math.max(0.35, l.scale * s)), rot: l.rot + r }); dx.value = 0; dy.value = 0; ds.value = 1; dr.value = 0; };
  const end = () => { 'worklet'; scheduleOnRN(commit, dx.value, dy.value, ds.value, dr.value); };
  const pan = Gesture.Pan().enabled(!locked).minDistance(2).onStart(() => scheduleOnRN(onSelect, l.id)).onUpdate((e) => { dx.value = e.translationX; dy.value = e.translationY; }).onEnd(end);
  const pinch = Gesture.Pinch().enabled(!locked).onUpdate((e) => { ds.value = e.scale; }).onEnd(end), twist = Gesture.Rotation().enabled(!locked).onUpdate((e) => { dr.value = (e.rotation * 180) / Math.PI; }).onEnd(end);
  const two = Gesture.Tap().enabled(!locked).numberOfTaps(2).onEnd((_e, ok) => { if (ok && l.kind === 'text') scheduleOnRN(onEdit, l.id); }), one = Gesture.Tap().enabled(!locked).onEnd((_e, ok) => { if (ok) scheduleOnRN(onSelect, l.id); });
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: dx.value }, { translateY: dy.value }, { translateX: '-50%' }, { translateY: '-50%' }, { rotate: `${l.rot + dr.value}deg` }, { scale: ds.value }] }));
  return <Animated.View style={[{ position: 'absolute', left: l.x * W, top: l.y * H, pointerEvents: locked ? 'none' : 'auto' }, st]}><GestureDetector gesture={Gesture.Simultaneous(pan, pinch, twist, Gesture.Exclusive(two, one))}><View collapsable={false} accessible accessibilityLabel={l.kind === 'text' ? `Text: ${l.value}` : 'Sticker'} accessibilityHint="Tap to select. Tap twice to edit." style={{ borderWidth: 2, borderStyle: 'dashed', borderRadius: 10, borderColor: selected ? '#22D3EE' : 'transparent' }}>{l.kind === 'text' ? <MemeText layer={l} canvas={W} /> : <Sticker id={l.value} size={W * 0.24 * l.scale} />}</View></GestureDetector></Animated.View>;
});
