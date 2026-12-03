// Writing direction and number formatting of the UI languages. Arabic is written right to left:
// the page mirrors (html dir="rtl", Radix Direction.Provider in src/i18n.tsx, the legal pages),
// while numbers, times, dB, ms, percentages, versions and IP addresses stay left to right and in
// Western digits (0-9), as in the PC app.

/** Base codes of the right-to-left UI languages. */
export const RTL_LANGUAGES = ['ar'];

/**
 * Writing direction of a language tag, any region included (ar, ar-SA, ar-EG -> rtl).
 * @param {string | null | undefined} language
 * @returns {'rtl' | 'ltr'}
 */
export function textDirection(language) {
  const base = String(language || '').toLowerCase().split('-')[0];
  return RTL_LANGUAGES.includes(base) ? 'rtl' : 'ltr';
}

/**
 * Intl locale of a UI language with Western digits: Arabic would otherwise use ٠-٩ in ar-SA,
 * ar-EG and in browsers whose plain "ar" still defaults to Arabic-Indic digits.
 * @param {string | null | undefined} language
 * @returns {string}
 */
export function intlLocale(language) {
  const tag = String(language || 'en');
  return /-u-/i.test(tag) ? tag : tag + '-u-nu-latn';
}
