import type { ImageSourcePropType } from 'react-native';

const clubCovers = {
  business: require('../assets/images/clubs/business-cover.jpg'),
  coding: require('../assets/images/clubs/coding-cover.jpg'),
  design: require('../assets/images/clubs/design-cover.jpg'),
  robotics: require('../assets/images/clubs/robotics-cover.jpg'),
  placeholder: require('../assets/images/clubs/club-placeholder.png'),
} satisfies Record<string, ImageSourcePropType>;

export const images = {
  avatars: {
    user: require('../assets/images/avatars/default-user.png') as ImageSourcePropType,
    club: clubCovers.placeholder,
  },
  backgrounds: {
    campus: require('../assets/images/backgrounds/university-campus.jpg') as ImageSourcePropType,
    hero: require('../assets/images/backgrounds/welcome-hero.jpg') as ImageSourcePropType,
  },
  branding: {
    icon: require('../assets/images/branding/clubpost-icon.png') as ImageSourcePropType,
    logo: require('../assets/images/branding/clubpost-logo.png') as ImageSourcePropType,
  },
  clubs: clubCovers,
};

export function getClubCover(clubName?: string | null): ImageSourcePropType {
  const n = (clubName ?? '').toLowerCase();
  if (n.includes('robot') || n.includes('mech') || n.includes('ai') || n.includes('iot')) {
    return clubCovers.robotics;
  }
  if (n.includes('code') || n.includes('cod') || n.includes('dev') || n.includes('tech') || n.includes('cyber') || n.includes('ieee')) {
    return clubCovers.coding;
  }
  if (n.includes('design') || n.includes('art') || n.includes('ui') || n.includes('media') || n.includes('photo')) {
    return clubCovers.design;
  }
  if (n.includes('business') || n.includes('entrepr') || n.includes('finance') || n.includes('market') || n.includes('enactus')) {
    return clubCovers.business;
  }
  return clubCovers.placeholder;
}