import type { ImageSourcePropType } from 'react-native';
import { manifest } from './asset-manifest';

// Typed, grouped access to the optional bundled images. Every value may be null.
export const images = {
  branding: {
    logo: manifest['branding/clubpost-logo'],
    icon: manifest['branding/clubpost-icon'],
  },
  backgrounds: {
    campus: manifest['backgrounds/university-campus'],
    hero: manifest['backgrounds/welcome-hero'],
  },
  clubs: {
    robotics: manifest['clubs/robotics-cover'],
    coding: manifest['clubs/coding-cover'],
    design: manifest['clubs/design-cover'],
    business: manifest['clubs/business-cover'],
    placeholder: manifest['clubs/club-placeholder'],
  },
  avatars: {
    user: manifest['avatars/default-user'],
    club: manifest['avatars/default-club'],
  },
} as const;

// Word-start matches only, so "Thai Club" or "Smart Cities" don't hit by accident.
const COVER_RULES: { test: RegExp; source: ImageSourcePropType | null }[] = [
  { test: /\b(robot|mecha|automat|artificial|ai\b)/i, source: images.clubs.robotics },
  { test: /\b(cod|dev|program|tech|software|mtc|comput|cyber|data)/i, source: images.clubs.coding },
  { test: /\b(design|art\b|arts\b|creativ|media|photo|graphic|film)/i, source: images.clubs.design },
  { test: /\b(business|entrepren|market|financ|econom|commerce)/i, source: images.clubs.business },
];

// Picks a bundled cover by club name; falls back to the generic placeholder, then null.
export function getClubCover(name?: string | null): ImageSourcePropType | null {
  if (name) {
    for (const rule of COVER_RULES) {
      if (rule.source && rule.test.test(name)) return rule.source;
    }
  }
  return images.clubs.placeholder;
}
