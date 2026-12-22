const c = (n) => `rgb(var(--${n}) / <alpha-value>)`;
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './features/**/*.{ts,tsx}'],
  // The app switches themes itself, so NativeWind must not follow the system setting.
  darkMode: 'class',
  presets: [require('nativewind/preset')],
  theme: {
    // Weight comes from the font file. Adding fontWeight as well would make Android draw fake bold.
    fontWeight: {},
    extend: {
    colors: { bg: c('bg'), surface: c('surface'), card: c('card'), line: c('line'), text: c('text'), muted: c('muted'), link: c('link'), violet: '#8B5CF6', blue: '#387BFF', cyan: '#22D3EE', pink: '#FF4D94', good: '#22C55E', bad: '#EF4444' },
    fontFamily: { sans: ['Jakarta-Medium'], semi: ['Jakarta-SemiBold'], bold: ['Jakarta-Bold'], black: ['Jakarta-ExtraBold'] },
    },
  },
};
