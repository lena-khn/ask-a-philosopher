// Design tokens — mirror the `AaP/` styles in Figma (see developer-handoff.md §2).
import type { TextStyle } from 'react-native';

export const colors = {
  background: '#0E0E0E',
  surfaceCard: '#1C1C1C',
  surfaceRaised: '#201F1F',
  surfaceSheet: '#1A1A1A',
  surfacePressed: '#131313',
  border: '#313131',
  textPrimary: '#FFFFFF',
  textSecondary: '#C5C5C5',
  textMuted: '#9C9C9C',
  accentLight: '#EDEDED',
  danger: '#C95D55',
  dangerText: '#E28076',
  gold: '#D6AA5A',
  online: '#78BE82',
  // Figma: 2px #D9D9D9 @24% inside a group at 13% opacity → about 3% overall.
  dotGrid: 'rgba(217,217,217,0.032)',
  primaryGradient: ['#F5EDDF', '#F4F4F4', '#B8CFE1'] as const,
} as const;

/** Reader-only light theme (the rest of the app is dark-only). */
export const readerThemes = {
  // Figma "Reader — Selection toolbar" (dark) and "Reader — Light mode".
  dark: { background: '#0E0E0E', text: '#FFFFFF', muted: '#9C9C9C', heading: '#C5C5C5', title: '#FFFFFF', circle: '#1E1E1E', icon: '#FFFFFF', bar: '#201F1F', sheet: '#1A1A1A', border: '#313131' },
  light: { background: '#F7F5F0', text: '#201F1F', muted: '#6E6A63', heading: '#414141', title: '#201F1F', circle: '#EEEBE4', icon: '#201F1F', bar: '#EEEBE4', sheet: '#EFECE5', border: '#D8D3C8' },
} as const;

export const fonts = {
  extralight: 'PlusJakartaSans_200ExtraLight',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  italic: 'PlusJakartaSans_400Regular_Italic',
  semiboldItalic: 'PlusJakartaSans_600SemiBold_Italic',
  serif: 'Pochaevsk_400Regular',
} as const;

const lh = (size: number, pct: number) => Math.round((size * pct) / 100);

export const type = {
  display: { fontFamily: fonts.serif, fontSize: 34, lineHeight: lh(34, 118), color: colors.textPrimary },
  title: { fontFamily: fonts.serif, fontSize: 24, lineHeight: lh(24, 118), color: colors.textPrimary },
  quote: { fontFamily: fonts.serif, fontSize: 16, lineHeight: lh(16, 128), color: colors.textPrimary },
  header: { fontFamily: fonts.medium, fontSize: 17, color: colors.textPrimary },
  heading: { fontFamily: fonts.semibold, fontSize: 15, color: colors.textPrimary },
  label: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textPrimary },
  body: { fontFamily: fonts.regular, fontSize: 13, lineHeight: lh(13, 150), color: colors.textSecondary },
  bodySmall: { fontFamily: fonts.regular, fontSize: 12, lineHeight: lh(12, 148), color: colors.textSecondary },
  caption: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  button: { fontFamily: fonts.semibold, fontSize: 14, color: colors.background },
  eyebrow: { fontFamily: fonts.medium, fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase', color: colors.textMuted },
} satisfies Record<string, TextStyle>;

/** Card background used on Home (Figma "Rectangle 55"): dark diagonal gradient + 1px #313131 border. */
export const cardGradient = { colors: ['#0E0E0E', '#181818', '#0F0F0F'] as const, locations: [0, 0.48, 1] as const, start: { x: 0, y: 0 }, end: { x: 1, y: 1 } };
/** 1px white @25% inner highlight on the top-left edge (Figma inner shadow 1,1). */
export const innerHighlight = { borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)', borderLeftColor: 'rgba(255,255,255,0.25)' } as const;

export const space = { gutter: 22, safeTop: 52 } as const;
export const radius = { pill: 62, card: 16, sheet: 24, cover: 6, artwork: 15 } as const;
/** Minimum touch target (dp). */
export const HIT = 48;
