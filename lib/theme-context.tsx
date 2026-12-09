import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useColorScheme as useNativeWindColorScheme } from 'nativewind';
import { Appearance, useColorScheme } from 'react-native';
import { useUser } from '@clerk/expo';
import {
  getThemeColors,
  getThemeShadows,
  getThemeTypography,
  type ColorScheme,
  type ThemeColors,
  type ThemeShadows,
  type ThemeTypography,
} from './theme';

export type ThemeMode = 'system' | 'light' | 'dark';

type ThemeContextValue = {
  mode: ThemeMode;
  resolvedMode: ColorScheme;
  colors: ThemeColors;
  shadows: ThemeShadows;
  type: ThemeTypography;
  setMode: (mode: ThemeMode) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function normalizeMode(value: unknown): ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { setColorScheme } = useNativeWindColorScheme();
  const { user, isLoaded } = useUser();
  const deviceScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const [mode, setModeState] = useState<ThemeMode>(() => normalizeMode(user?.unsafeMetadata?.themePreference));
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const hydratedUserId = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!isLoaded) return;
    const userId = user?.id ?? null;
    if (hydratedUserId.current === userId) return;
    hydratedUserId.current = userId;
    const savedMode = normalizeMode(user?.unsafeMetadata?.themePreference);
    modeRef.current = savedMode;
    setModeState(savedMode);
  }, [isLoaded, user?.id]);

  // Clerk's native UserProfileView/AuthView reads the app-level native appearance.
  // Keep that native appearance in sync with ClubPost's in-app preference.
  // 'auto' restores the user's device setting when the preference is System.
  useEffect(() => {
  if (!isLoaded) return;

  setColorScheme(mode);
}, [isLoaded, mode, setColorScheme]);

  const resolvedMode: ColorScheme = mode === 'system' ? deviceScheme : mode;
  const palette = useMemo(() => getThemeColors(resolvedMode), [resolvedMode]);
  const themeShadows = useMemo(() => getThemeShadows(resolvedMode), [resolvedMode]);
  const typography = useMemo(() => getThemeTypography(palette), [palette]);

  // Keep the latest Clerk user available without making the callback depend on
  // every user-object update emitted after a metadata save.
  const userRef = useRef(user);
  userRef.current = user;

  // Serialize preference writes. The visual change is synchronous/local; Clerk
  // persistence runs afterwards and stale queued selections are skipped.
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveVersion = useRef(0);

  const setMode = useCallback((nextMode: ThemeMode): Promise<void> => {
    if (nextMode === modeRef.current) return Promise.resolve();
    modeRef.current = nextMode;
    setModeState(nextMode);

    const targetUser = userRef.current;
    if (!targetUser) return Promise.resolve();

    const version = ++saveVersion.current;
    const save = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        if (version !== saveVersion.current) return;
        // updateMetadata performs a partial/deep-merge update and is the current
        // Clerk API. This avoids replacing unrelated unsafe metadata.
        await targetUser.updateMetadata({
          unsafeMetadata: { themePreference: nextMode },
        });
      });

    saveQueue.current = save;
    return save;
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, resolvedMode, colors: palette, shadows: themeShadows, type: typography, setMode }),
    [mode, resolvedMode, palette, themeShadows, typography, setMode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside <ThemeProvider>');
  return context;
}
