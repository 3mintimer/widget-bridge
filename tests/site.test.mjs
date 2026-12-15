import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../worker/index.js';
import { sitePages } from '../worker/site.generated.js';

const origin = 'https://widget-bridge.56pkggbfhh.workers.dev';
const guides = [
  ['en', '/guide', 'Install Widget Bridge.'],
  ['zh-Hans', '/guide/zh-Hans', '安装 Widget Bridge。'],
  ['zh-Hant', '/guide/zh-Hant', '安裝 Widget Bridge。'],
  ['ja', '/guide/ja', 'Widget Bridge を入れる。'],
  ['es', '/guide/es', 'Instala Widget Bridge.'],
  ['fr', '/guide/fr', 'Installez Widget Bridge.'],
  ['de', '/guide/de', 'Installiere Widget Bridge.'],
  ['it', '/guide/it', 'Installa Widget Bridge.'],
  ['ko', '/guide/ko', 'Widget Bridge를 설치합니다.'],
];

test('the generated homepage and guides are served as HTML without database bindings', async () => {
  const paths = ['/', ...guides.map(([, path]) => path)];
  assert.deepEqual(Object.keys(sitePages).sort(), paths.sort());
  assert.ok(sitePages['/'].includes('<h2>For AI agents</h2>'));
  assert.ok(sitePages['/'].includes('POST /v1/publish'));

  for (const [locale, path, firstStep] of guides) {
    const html = sitePages[path];
    assert.ok(html.includes(`<html lang="${locale}">`));
    assert.ok(html.includes(`<ol>\n<li>${firstStep}`));
    assert.equal(html.includes('<h2>Request example</h2>'), locale === 'en');
    assert.equal(html.includes('<pre><code>POST '), locale === 'en');
  }

  for (const path of paths) {
    const response = await worker.fetch(new Request(origin + path), {});
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8', path);
    const html = await response.text();
    assert.equal(html, sitePages[path]);
    const sourceLink = /<a href="https:\/\/github[.]com\/3mintimer\/widget-bridge">Source code<\/a>/g;
    assert.match(html, sourceLink);
    assert.doesNotMatch(html.replace(sourceLink, ''), /github[.]com/i);
    assert.match(html, /<header>/);
    assert.match(html, /<footer>/);
    for (const [, guide] of guides) assert.ok(html.includes(`href="${guide}"`), `${path} links to ${guide}`);
  }
});
