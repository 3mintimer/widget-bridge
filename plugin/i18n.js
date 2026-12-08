import de from './locales/de.json' with { type: 'json' };
import en from './locales/en.json' with { type: 'json' };
import es from './locales/es.json' with { type: 'json' };
import fr from './locales/fr.json' with { type: 'json' };
import it from './locales/it.json' with { type: 'json' };
import ja from './locales/ja.json' with { type: 'json' };
import ko from './locales/ko.json' with { type: 'json' };
import zhHans from './locales/zh-Hans.json' with { type: 'json' };
import zhHant from './locales/zh-Hant.json' with { type: 'json' };

export const locales = [
  ['en', 'English'], ['zh-Hans', '简体中文'], ['zh-Hant', '繁體中文'], ['ja', '日本語'],
  ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['it', 'Italiano'], ['ko', '한국어'],
];
const dictionaries = { de, en, es, fr, it, ja, ko, 'zh-Hans': zhHans, 'zh-Hant': zhHant };

export function validLanguage(value) {
  return value === 'system' || locales.some(([code]) => code === value);
}

function matchLocale(tag) {
  const [base, ...subtags] = tag.toLowerCase().replaceAll('_', '-').split('-');
  if (base !== 'zh') return locales.find(([code]) => code === base)?.[0];
  if (subtags.includes('hans')) return 'zh-Hans';
  return subtags.some(tag => ['hant', 'tw', 'hk', 'mo'].includes(tag)) ? 'zh-Hant' : 'zh-Hans';
}

export function resolveLocale(language, preferences = []) {
  if (language !== 'system' && validLanguage(language)) return language;
  return preferences.map(matchLocale).find(Boolean) ?? 'en';
}

export function messages(locale) {
  return dictionaries[locale] ?? en;
}
