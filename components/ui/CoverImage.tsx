import { useTheme } from '../../lib/theme-context';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import AppImage, { type ImageSource } from './AppImage';
import GradientBox from './GradientBox';


// Cover / hero image with a built-in gradient fallback, so it always looks finished.
export default function CoverImage({
  source,
  height = 220,
  aspectRatio,
  radius = 0,
  children,
}: {
  source: ImageSource;
  height?: number;
  aspectRatio?: number;
  radius?: number;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <AppImage
      source={source}
      height={aspectRatio ? undefined : height}
      aspectRatio={aspectRatio}
      radius={radius}
      backgroundColor={colors.heroBg}
      fallback={
        <>
          <GradientBox
            direction="diagonal"
            stops={[
              { offset: 0, color: colors.primary },
              { offset: 1, color: colors.heroBg },
            ]}
          />
          {/* soft decorative circles */}
          <View style={{ position: 'absolute', right: -40, top: -50, width: 190, height: 190, borderRadius: 95, backgroundColor: 'rgba(255,255,255,0.08)' }} />
          <View style={{ position: 'absolute', left: -30, bottom: -60, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        </>
      }
    >
      {children}
    </AppImage>
  );
}
