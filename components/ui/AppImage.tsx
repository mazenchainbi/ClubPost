import { useTheme } from '../../lib/theme-context';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, StyleSheet, View, type DimensionValue, type ImageResizeMode, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';


export type ImageSource = ImageSourcePropType | string | null | undefined;

function normalize(source: ImageSource): ImageSourcePropType | null {
  if (!source) return null;
  if (typeof source === 'string') return source.trim() ? { uri: source } : null;
  return source;
}

/**
 * Optional image. Renders `fallback` (or nothing if hideWhenMissing) when the source
 * is missing, empty or fails to load – so screens never depend on an image existing.
 *
 * source        – require()'d asset, { uri }, or a URL string
 * aspectRatio   – e.g. 16 / 9 (use instead of height)
 * resizeMode    – 'cover' (default) | 'contain'
 * children      – rendered on top of the image or fallback (overlays, text, buttons)
 */
export default function AppImage({
  source,
  aspectRatio,
  width,
  height,
  radius = 0,
  resizeMode = 'cover',
  fallback,
  hideWhenMissing = false,
  backgroundColor,
  style,
  children,
}: {
  source: ImageSource;
  aspectRatio?: number;
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  resizeMode?: ImageResizeMode;
  fallback?: ReactNode;
  hideWhenMissing?: boolean;
  backgroundColor?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const resolvedBackgroundColor = backgroundColor ?? colors.tint;
  const resolved = normalize(source);
  const key = resolved && typeof resolved === 'object' && 'uri' in resolved ? resolved.uri : String(resolved);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [key]);

  const showImage = !!resolved && !failed;
  if (!showImage && hideWhenMissing) return null;

  return (
    <View
      style={[
        { width: width ?? '100%', height, aspectRatio, borderRadius: radius, overflow: 'hidden', backgroundColor: resolvedBackgroundColor },
        style,
      ]}
    >
      {showImage ? (
        <Image
          source={resolved!}
          resizeMode={resizeMode}
          onError={() => setFailed(true)}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        fallback ?? null
      )}
      {children ? (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          {children}
        </View>
      ) : null}
    </View>
  );
}
