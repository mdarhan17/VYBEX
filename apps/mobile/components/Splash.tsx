import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { LogoMark } from './Logo';
/** The mark hums while the session loads. */
export function Splash() {
  const v = useSharedValue(0);
  useEffect(() => { v.value = withRepeat(withSequence(withTiming(1, { duration: 80 }), withTiming(-1, { duration: 80 }), withTiming(0.4, { duration: 80 }), withTiming(0, { duration: 700 })), -1, false, undefined, ReduceMotion.System); }, [v]);
  const s = useAnimatedStyle(() => ({ transform: [{ translateX: v.value * 5 }, { rotate: `${v.value * 2.5}deg` }] }));
  return <View className="flex-1 items-center justify-center bg-bg" accessibilityLabel="Opening VYBEX"><Animated.View style={s}><LogoMark size={104} /></Animated.View></View>;
}
