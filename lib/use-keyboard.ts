import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

// Live keyboard height. Needed because on edge-to-edge Android the window does not resize
// and KeyboardAvoidingView does nothing, so fixed bars (like a chat composer) must lift themselves.
export function useKeyboard() {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setHeight(e.endCoordinates.height)
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return { height, open: height > 0 };
}
