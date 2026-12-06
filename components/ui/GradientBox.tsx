import { useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export type GradientStop = { offset: number; color: string; opacity?: number };

let counter = 0;

// Absolute-fill linear gradient (react-native-svg, no extra dependency).
// direction: 'vertical' (top→bottom) or 'diagonal' (top-left→bottom-right) or 'horizontal'.
export default function GradientBox({
  stops,
  direction = 'vertical',
  style,
}: {
  stops: GradientStop[];
  direction?: 'vertical' | 'diagonal' | 'horizontal';
  style?: StyleProp<ViewStyle>;
}) {
  const id = useRef(`grad${counter++}`).current;
  const [x2, y2] = direction === 'vertical' ? ['0', '1'] : direction === 'horizontal' ? ['1', '0'] : ['1', '1'];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2={x2} y2={y2}>
            {stops.map((s, i) => (
              <Stop key={i} offset={s.offset} stopColor={s.color} stopOpacity={s.opacity ?? 1} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
