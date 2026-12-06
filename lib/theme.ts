// ClubPost design tokens – single source of truth for colors, radii, spacing, shadows.
import type { TextStyle, ViewStyle } from 'react-native';

export const colors = {
  primary: '#1769F5', // royal blue
  primaryPressed: '#0F55CC',
  navy: '#142B59',
  bg: '#F6F9FF', // soft very-light blue / warm white
  surface: '#FFFFFF',
  border: '#E4EBF7',
  tint: '#EAF1FF', // light blue fill
  tintStrong: '#D9E6FF',
  text: '#142B59',
  muted: '#667799',
  mutedLight: '#9AA8C4',
  disabled: '#A9C3F7',
  danger: '#E5484D',
  dangerBg: '#FEF0F0',
  warningBg: '#FFF8E6',
  warningBorder: '#F6E0A4',
  warningText: '#8A6100',
  like: '#E1306C',
  bubbleOther: '#EAF0FB',
  success: '#12A36B',
  successBg: '#E6F7F0',
  overlay: 'rgba(20, 43, 89, 0.45)',
  white: '#FFFFFF',
} as const;

export const radii = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

// Animation timings (ms) so every transition in the app feels the same.
export const motion = { fast: 160, base: 240, slow: 360 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

// Horizontal screen padding used everywhere
export const SCREEN_PADDING = 20;

export const shadows: Record<'card' | 'floating' | 'bar', ViewStyle> = {
  card: {
    shadowColor: '#1B3A8C',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  floating: {
    shadowColor: '#1769F5',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  bar: {
    shadowColor: '#1B3A8C',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
};

export const type: Record<'title' | 'heading' | 'subtitle' | 'body' | 'caption' | 'label', TextStyle> = {
  title: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  heading: { fontSize: 18, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 14, color: colors.muted },
  body: { fontSize: 15, lineHeight: 22, color: colors.text },
  caption: { fontSize: 12, color: colors.muted },
  label: { fontSize: 13, fontWeight: '600', color: colors.text },
};

// Colors for letter avatars (deterministic by name)
export const avatarPalette = ['#1769F5', '#8B3FD9', '#12A36B', '#F0872B', '#0E9EC5', '#D6457A'];

export function colorForName(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return avatarPalette[h % avatarPalette.length];
}
