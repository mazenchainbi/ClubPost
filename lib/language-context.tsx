import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Alert, I18nManager } from 'react-native';
import { useUser } from '@clerk/expo';
import { getLocales } from 'expo-localization';
import {
  LANGUAGE_NAMES,
  translate,
  type AppLanguage,
  type LanguagePreference,
  type TranslationKey,
  type TranslationParams,
} from './translations';

export type { AppLanguage, LanguagePreference } from './translations';

type LanguageContextValue = {
  preference: LanguagePreference;
  language: AppLanguage;
  isRTL: boolean;
  setPreference: (preference: LanguagePreference) => Promise<void>;
  t: (key: TranslationKey, params?: TranslationParams) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function normalizePreference(value: unknown): LanguagePreference {
  return value === 'en' || value === 'fr' || value === 'ar' ? value : 'system';
}

function detectDeviceLanguage(): AppLanguage {
  const locales = getLocales();
  for (const locale of locales) {
    const code = (locale.languageCode || locale.languageTag?.split('-')[0] || '').toLowerCase();
    if (code === 'en' || code === 'fr' || code === 'ar') return code;
  }
  return 'en';
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { user, isLoaded } = useUser();
  const [preference, setPreferenceState] = useState<LanguagePreference>('system');
  const [deviceLanguage, setDeviceLanguage] = useState<AppLanguage>(detectDeviceLanguage);
  const preferenceRef = useRef(preference);
  preferenceRef.current = preference;
  const userRef = useRef(user);
  userRef.current = user;
  const hydratedUserId = useRef<string | null | undefined>(undefined);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveVersion = useRef(0);

  const language = preference === 'system' ? deviceLanguage : preference;
  const isRTL = language === 'ar';

  useEffect(() => {
    if (!isLoaded) return;
    const userId = user?.id ?? null;
    if (hydratedUserId.current === userId) return;
    hydratedUserId.current = userId;
    const saved = normalizePreference(user?.unsafeMetadata?.languagePreference);
    preferenceRef.current = saved;
    setPreferenceState(saved);
  }, [isLoaded, user?.id]);

  const updateDeviceLanguage = useCallback(() => {
    const nextLanguage = detectDeviceLanguage();
    setDeviceLanguage((current) => (current === nextLanguage ? current : nextLanguage));
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && preferenceRef.current === 'system') {
        updateDeviceLanguage();
      }
    });
    return () => subscription.remove();
  }, [updateDeviceLanguage]);

  const setPreference = useCallback(async (nextPreference: LanguagePreference) => {
    const previousLanguage = preferenceRef.current === 'system' ? detectDeviceLanguage() : preferenceRef.current;
    const nextLanguage = nextPreference === 'system' ? detectDeviceLanguage() : nextPreference;
    const previousRTL = previousLanguage === 'ar';
    const nextRTL = nextLanguage === 'ar';

    preferenceRef.current = nextPreference;
    setPreferenceState(nextPreference);

    // React Native applies a changed global layout direction on the next app launch.
    // Text translations update immediately; this persists the correct direction for restart.
    if (I18nManager.isRTL !== nextRTL) {
      I18nManager.allowRTL(true);
      I18nManager.forceRTL(nextRTL);
      if (previousRTL !== nextRTL) {
        Alert.alert(
          translate(nextLanguage, 'profile.restartTitle'),
          translate(nextLanguage, 'profile.restartMessage'),
        );
      }
    }

    const targetUser = userRef.current;
    if (!targetUser) return;

    const version = ++saveVersion.current;
    const save = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        if (version !== saveVersion.current) return;
        await targetUser.updateMetadata({
          unsafeMetadata: { languagePreference: nextPreference },
        });
      });
    saveQueue.current = save;
    await save;
  }, []);

  // If the phone language changes while ClubPost is backgrounded and the user is in
  // System mode, the state is refreshed when the app returns to the foreground.
  useEffect(() => {
    if (preference !== 'system') return;
    const desiredRTL = deviceLanguage === 'ar';
    if (I18nManager.isRTL !== desiredRTL) {
      I18nManager.allowRTL(true);
      I18nManager.forceRTL(desiredRTL);
    }
  }, [deviceLanguage, preference]);

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) => translate(language, key, params),
    [language],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({ preference, language, isRTL, setPreference, t }),
    [preference, language, isRTL, setPreference, t],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used inside <LanguageProvider>');
  return context;
}

export function getLanguageDisplayName(language: AppLanguage): string {
  return LANGUAGE_NAMES[language];
}
