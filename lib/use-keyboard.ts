import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

// Tracks keyboard visibility/height for message-list scroll behavior and small safe-area adjustments.
// KeyboardAvoidingView is responsible for moving the screen layout above the keyboard.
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
