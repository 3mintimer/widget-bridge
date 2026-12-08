import { locales, messages } from '../plugin/i18n.js';
import { agentPrompt } from '../shared/publish-example.js';

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function agentGuideHtml(origin) {
  const sections = locales.map(([locale]) => {
    const t = messages(locale);
    const example = agentPrompt(origin, '<WRITE_TOKEN>', t.guideProtocol);
    return `<article id="${locale}" lang="${locale}"><h1>${escapeHtml(t.guide)}</h1>
<p>${escapeHtml(t.guideFlow)}</p><pre>${escapeHtml(example)}</pre><p>${escapeHtml(t.timing)}</p></article>`;
  }).join('\n');
  const links = locales.map(([code, name]) => `<a href="#${code}" lang="${code}">${name}</a>`).join(' ');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Widget Bridge</title>
<style>
:root { color-scheme: light dark; }
body { max-width: 640px; margin: auto; padding: 16px; font: 16px/1.5 system-ui, sans-serif; overflow-wrap: anywhere; }
article { display: none; } article:target { display: block; } body:not(:has(article:target)) #en { display: block; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; }
nav { display: flex; flex-wrap: wrap; gap: 8px 12px; }
a { color: inherit; }
</style><body><nav><a href="./index.html">‹ Widget Bridge</a>${links}</nav>${sections}</body></html>`;
}
