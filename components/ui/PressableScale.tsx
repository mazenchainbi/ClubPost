import { useRef, type ReactNode } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

type ContentStyle = StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  /** Outer animated wrapper: margins, background, border, shadow, position. */
  style?: StyleProp<ViewStyle>;
  /** Inner touch area: padding, row layout, pressed-state colours. */
  contentStyle?: ContentStyle;
  /** Scale while pressed (1 = no scale). */
  scaleTo?: number;
};

// Pressable that springs down slightly while pressed and back up on release.
export default function PressableScale({
  children,
  style,
  contentStyle,
  scaleTo = 0.97,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (value: number) =>
    Animated.spring(scale, { toValue: value, useNativeDriver: true, speed: 40, bounciness: 0 }).start();

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      <Pressable
        {...rest}
        disabled={disabled}
        onPressIn={(e) => {
          if (!disabled) animateTo(scaleTo);
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          animateTo(1);
          onPressOut?.(e);
        }}
        style={contentStyle as PressableProps['style']}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
