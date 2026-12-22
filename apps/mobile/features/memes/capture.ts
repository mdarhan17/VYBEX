import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import type { Background, Layer, Stroke } from './drafts';
export interface Scene { bg: Background; layers: Layer[]; strokes: Stroke[]; W: number; H: number }
/** Phones save exactly what is on screen, at full size. */
export const capture = (ref: RefObject<ComponentRef<typeof View> | null>, s: Scene): Promise<string> => captureRef(ref, { format: 'jpg', quality: 0.92, width: 1080, height: Math.round((1080 * s.H) / s.W), result: 'tmpfile' });
