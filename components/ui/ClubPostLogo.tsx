import { useTheme } from '../../lib/theme-context';
import { Image } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { images } from '../../lib/images';


// Uses assets/images/branding/clubpost-logo.* when present, otherwise a vector logo.
export default function ClubPostLogo({ size = 96, color }: { size?: number; color?: string }) {
  const { colors } = useTheme();
  const resolvedColor = color ?? colors.primary;
  if (images.branding.logo) {
    return <Image source={images.branding.logo} style={{ width: size, height: size }} resizeMode="contain" />;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {/* graduation cap */}
      <Path d="M32 3 L60 14.5 L32 26 L4 14.5 Z" fill={colors.navy} />
      <Path d="M16 22 v8 c0 4.5 32 4.5 32 0 v-8 l-16 6.5 z" fill={colors.navy} />
      {/* three people */}
      <Circle cx="15" cy="38" r="5.2" fill={resolvedColor} />
      <Path d="M4 58 a11 11 0 0 1 22 0 z" fill={resolvedColor} />
      <Circle cx="49" cy="38" r="5.2" fill={resolvedColor} />
      <Path d="M38 58 a11 11 0 0 1 22 0 z" fill={resolvedColor} />
      <Circle cx="32" cy="36" r="6.4" fill={resolvedColor} stroke="#fff" strokeWidth="1.6" />
      <Path d="M18.5 60 a13.5 13.5 0 0 1 27 0 z" fill={resolvedColor} stroke="#fff" strokeWidth="1.6" />
    </Svg>
  );
}
