import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
/** Two nested Vs: the voice and its echo. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="4 8 92 92" accessibilityLabel="VYBEX">
      <Defs><LinearGradient id="vy" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#8B5CF6" /><Stop offset="1" stopColor="#387BFF" /></LinearGradient></Defs>
      <Path d="M16 30L50 86L84 30" stroke="url(#vy)" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M38 24L50 44L62 24" stroke="#22D3EE" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
