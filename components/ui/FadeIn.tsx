import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

// Small mount transition: content fades in while sliding a few pixels into place.
// Used for tab content, banners, lists and other pieces that appear after a load.
export default function FadeIn({
  children,
  delay = 0,
  duration = 260,
  offset = 8,
  style,
}: {
  children: ReactNode;
  delay?: number;
  duration?: number;
  /** Vertical distance (px) the content travels while fading in. */
  offset?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, delay, duration]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [offset, 0] });

  return (
    <Animated.View style={[{ opacity: progress, transform: [{ translateY }] }, style]}>
      {children}
    </Animated.View>
  );
}
