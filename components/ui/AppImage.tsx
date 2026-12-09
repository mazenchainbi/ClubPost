import { useEffect, useState, type ReactNode } from 'react';
import {
  Image,
  StyleSheet,
  View,
  type DimensionValue,
  type ImageResizeMode,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../../lib/theme-context';

export type ImageSource = ImageSourcePropType | string | null | undefined;

type ImageDimensions = {
  width?: number;
  height?: number;
};

type CompatibleImageLoadEvent = {
  nativeEvent?: {
    // React Native iOS/Android shape.
    source?: ImageDimensions;
    // React Native Web forwards the browser image load event; its target is
    // the HTMLImageElement and exposes naturalWidth/naturalHeight instead.
    target?: {
      naturalWidth?: number;
      naturalHeight?: number;
    } | null;
    currentTarget?: {
      naturalWidth?: number;
      naturalHeight?: number;
    } | null;
  } | null;
};

function normalize(source: ImageSource): ImageSourcePropType | null {
  if (!source) return null;
  if (typeof source === 'string') return source.trim() ? { uri: source } : null;
  return source;
}

function getLoadedImageDimensions(event: unknown): { width: number; height: number } | null {
  const nativeEvent = (event as CompatibleImageLoadEvent | undefined)?.nativeEvent;
  if (!nativeEvent) return null;

  const width =
    nativeEvent.source?.width ??
    nativeEvent.target?.naturalWidth ??
    nativeEvent.currentTarget?.naturalWidth;
  const height =
    nativeEvent.source?.height ??
    nativeEvent.target?.naturalHeight ??
    nativeEvent.currentTarget?.naturalHeight;

  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }

  return { width, height };
}

/**
 * Optional image. Renders `fallback` (or nothing if hideWhenMissing) when the source
 * is missing, empty or fails to load – so screens never depend on an image existing.
 *
 * source              – require()'d asset, { uri }, or a URL string
 * aspectRatio         – e.g. 16 / 9 (use instead of height)
 * resizeMode          – 'cover' (default) | 'contain'
 * preserveAspectRatio – size the container using the loaded image dimensions
 * children            – rendered on top of the image or fallback (overlays, text, buttons)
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
  preserveAspectRatio = false,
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
  /** Use the source image dimensions to size the container without cropping. */
  preserveAspectRatio?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const resolvedBackgroundColor = backgroundColor ?? colors.tint;
  const resolved = normalize(source);
  const key =
    resolved && typeof resolved === 'object' && 'uri' in resolved
      ? resolved.uri
      : String(resolved);

  const [failed, setFailed] = useState(false);
  const [intrinsicAspectRatio, setIntrinsicAspectRatio] = useState<number | null>(null);

  useEffect(() => {
    setFailed(false);
    setIntrinsicAspectRatio(null);
  }, [key]);

  const showImage = !!resolved && !failed;
  if (!showImage && hideWhenMissing) return null;

  const effectiveAspectRatio = preserveAspectRatio
    ? intrinsicAspectRatio ?? aspectRatio ?? 16 / 9
    : aspectRatio;

  return (
    <View
      style={[
        {
          width: width ?? '100%',
          height: preserveAspectRatio ? undefined : height,
          aspectRatio: effectiveAspectRatio,
          maxHeight: preserveAspectRatio ? 640 : undefined,
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: resolvedBackgroundColor,
        },
        style,
      ]}
    >
      {showImage ? (
        <Image
          source={resolved!}
          resizeMode={resizeMode}
          onError={() => setFailed(true)}
          onLoad={(event) => {
            if (!preserveAspectRatio) return;

            // Native Image events expose nativeEvent.source.{width,height}.
            // React Native Web forwards a browser load event, whose dimensions
            // are available on nativeEvent.target.{naturalWidth,naturalHeight}.
            // Treat either shape as optional: a missing event field must never
            // crash image rendering.
            const dimensions = getLoadedImageDimensions(event);
            if (!dimensions) return;

            // Bound extreme panoramas/portraits to a comfortable feed frame.
            // `contain` still shows the complete image without cropping.
            const ratio = dimensions.width / dimensions.height;
            setIntrinsicAspectRatio(Math.max(0.8, Math.min(1.8, ratio)));
          }}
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
