export const siteOrigin = 'https://widget-bridge.56pkggbfhh.workers.dev';

export function guidePath(locale) {
  return locale === 'en' ? '/guide' : `/guide/${locale}`;
}
