import type { TextStyle, ViewStyle } from 'react-native';

export type ColorScheme = 'light' | 'dark';

export const lightColors = {
  primary: '#1769F5',
  primaryPressed: '#0F55CC',
  onPrimary: '#FFFFFF',
  navy: '#142B59',
  heroBg: '#142B59',
  bg: '#F6F9FF',
  surface: '#FFFFFF',
  surfaceAlt: '#F0F5FD',
  border: '#E4EBF7',
  tint: '#EAF1FF',
  tintStrong: '#D9E6FF',
  text: '#142B59',
  muted: '#667799',
  mutedLight: '#9AA8C4',
  disabled: '#A9C3F7',
  danger: '#E5484D',
  dangerBorder: '#F7C9CB',
  dangerBg: '#FEF0F0',
  warningBg: '#FFF8E6',
  warningBorder: '#F6E0A4',
  warningText: '#8A6100',
  like: '#E1306C',
  likeBg: '#FFF0F5',
  likeBorder: '#F8D7E3',
  bubbleOther: '#EAF0FB',
  success: '#12A36B',
  successBg: '#E6F7F0',
  overlay: 'rgba(20, 43, 89, 0.45)',
  white: '#FFFFFF',
} as const;

export const darkColors: { [K in keyof typeof lightColors]: string } = {
  primary: '#8AB4FF',
  primaryPressed: '#6EA1FF',
  onPrimary: '#08172D',
  navy: '#EBF2FF',
  heroBg: '#07101E',
  bg: '#0B1220',
  surface: '#121D30',
  surfaceAlt: '#17253B',
  border: '#2A3A55',
  tint: '#1A2B47',
  tintStrong: '#243B60',
  text: '#E5EDF9',
  muted: '#B1BED2',
  mutedLight: '#91A0B8',
  disabled: '#425A7D',
  danger: '#FF858B',
  dangerBorder: '#66313B',
  dangerBg: '#3B202B',
  warningBg: '#352D1D',
  warningBorder: '#64512B',
  warningText: '#F2CF7B',
  like: '#FF79A6',
  likeBg: '#3A2030',
  likeBorder: '#63324B',
  bubbleOther: '#1C2A41',
  success: '#55D6A4',
  successBg: '#17382F',
  overlay: 'rgba(0, 0, 0, 0.68)',
  white: '#FFFFFF',
};

export type ThemeColors = { [K in keyof typeof lightColors]: string };
export type ThemeShadows = ReturnType<typeof createShadows>;
export type ThemeTypography = ReturnType<typeof createTypography>;

export function getThemeColors(scheme: ColorScheme): ThemeColors {
  return (scheme === 'dark' ? darkColors : lightColors) as ThemeColors;
}

export const radii = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const motion = { fast: 160, base: 240, slow: 360 } as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
export const SCREEN_PADDING = 20;

function createShadows(scheme: ColorScheme): Record<'card' | 'floating' | 'bar', ViewStyle> {
  const dark = scheme === 'dark';
  return {
    card: {
      shadowColor: dark ? '#000000' : '#1B3A8C',
      shadowOpacity: dark ? 0.28 : 0.08,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: dark ? 2 : 3,
    },
    floating: {
      shadowColor: dark ? '#000000' : '#1769F5',
      shadowOpacity: dark ? 0.38 : 0.35,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 8 },
      elevation: 8,
    },
    bar: {
      shadowColor: '#000000',
      shadowOpacity: dark ? 0.42 : 0.1,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: -4 },
      elevation: 12,
    },
  };
}

export function getThemeShadows(scheme: ColorScheme): ThemeShadows {
  return createShadows(scheme);
}

function createTypography(palette: ThemeColors) {
  return {
    title: { fontSize: 28, fontWeight: '800', color: palette.text, letterSpacing: -0.3 } as TextStyle,
    heading: { fontSize: 18, fontWeight: '700', color: palette.text } as TextStyle,
    subtitle: { fontSize: 14, color: palette.muted } as TextStyle,
    body: { fontSize: 15, lineHeight: 22, color: palette.text } as TextStyle,
    caption: { fontSize: 12, color: palette.muted } as TextStyle,
    label: { fontSize: 13, fontWeight: '600', color: palette.text } as TextStyle,
  };
}

export function getThemeTypography(palette: ThemeColors): ThemeTypography {
  return createTypography(palette);
}

export const avatarPalette = ['#1769F5', '#8B3FD9', '#12A36B', '#F0872B', '#0E9EC5', '#D6457A'];

export function colorForName(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return avatarPalette[h % avatarPalette.length];
}
