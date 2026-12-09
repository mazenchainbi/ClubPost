/**
 * Date/time helpers used by posts, discussions, messages and chat.
 *
 * Keep relative-time formatting independent of Intl.RelativeTimeFormat:
 * some Hermes builds do not ship that constructor, which causes
 * `undefined cannot be used as a constructor` while rendering PostCard.
 */

type RelativeUnit = 'minute' | 'hour' | 'day';
type SupportedLocale = 'en' | 'fr' | 'ar';

function normalizeLocale(locale?: string): SupportedLocale {
  const language = (locale ?? 'en').toLowerCase().split(/[-_]/)[0];
  if (language === 'fr' || language === 'ar') return language;
  return 'en';
}

function formatNow(locale: SupportedLocale): string {
  switch (locale) {
    case 'fr':
      return 'À l’instant';
    case 'ar':
      return 'الآن';
    default:
      return 'now';
  }
}

function formatRelativeAmount(
  amount: number,
  unit: RelativeUnit,
  withSuffix: boolean,
  locale: SupportedLocale,
): string {
  const unitLabels: Record<SupportedLocale, Record<RelativeUnit, string>> = {
    en: { minute: 'min', hour: 'hr', day: 'd' },
    fr: { minute: 'min', hour: 'h', day: 'j' },
    ar: { minute: 'د', hour: 'س', day: 'ي' },
  };

  const value = `${amount} ${unitLabels[locale][unit]}`;
  if (!withSuffix) return value;

  if (locale === 'fr') return `il y a ${value}`;
  if (locale === 'ar') return `منذ ${value}`;
  return `${value} ago`;
}

function safeLocaleDate(
  timestamp: number,
  locale: SupportedLocale,
  options: Intl.DateTimeFormatOptions,
): string {
  const date = new Date(timestamp);
  try {
    return date.toLocaleDateString(locale, options);
  } catch {
    // Fall back to the device default locale if a Hermes/Android ICU build
    // does not support the requested locale data.
    return date.toLocaleDateString(undefined, options);
  }
}

export function timeAgo(iso: string, withSuffix = false, locale = 'en'): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '';

  const language = normalizeLocale(locale);
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));

  if (elapsedSeconds < 60) return formatNow(language);

  const minutes = Math.floor(elapsedSeconds / 60);
  if (minutes < 60) return formatRelativeAmount(minutes, 'minute', withSuffix, language);

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return formatRelativeAmount(hours, 'hour', withSuffix, language);

  const days = Math.floor(hours / 24);
  if (days < 7) return formatRelativeAmount(days, 'day', withSuffix, language);

  return safeLocaleDate(timestamp, language, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function clockTime(iso: string, locale = 'en'): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '';

  const date = new Date(timestamp);
  try {
    return date.toLocaleTimeString(normalizeLocale(locale), {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return date.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}

export function dayLabel(iso: string, locale = 'en'): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '';

  return safeLocaleDate(timestamp, normalizeLocale(locale), {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function dayKey(iso: string): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '';

  const date = new Date(timestamp);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
