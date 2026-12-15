import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { agentPrompt, examplePayload } from '../shared/publish-example.js';

const readPluginFile = (path) => readFile(new URL(`../plugin/${path}`, import.meta.url), 'utf8');

test('widget item widths match the Card and Expanded layouts', async () => {
  const { card, expanded } = JSON.parse(await readPluginFile('widget/layout.json'));
  const cardWidths = new Map(card.textObject.map(({ containerName, width }) => [containerName, width]));
  const expandedWidths = new Map(expanded.textObject.map(({ containerName, width }) => [containerName, width]));

  for (const name of ['first', 'second', 'third', 'fourth']) {
    assert.equal(cardWidths.get(name), 264, name);
  }
  for (let index = 1; index <= 7; index++) {
    const name = `detail${index}`;
    assert.equal(expandedWidths.get(name), 472, name);
  }
});

test('the sample format group offers three radio options in order', async () => {
  const html = await readPluginFile('index.html');
  assert.doesNotMatch(html, /<select\b[^>]*\bid="sample-format"/);
  const group = html.match(/<fieldset\b[^>]*\bid="sample-format"[^>]*>([\s\S]*?)<\/fieldset>/);
  assert.ok(group);
  const radios = [...group[1].matchAll(/<input\b[^>]*\btype="radio"[^>]*>/g)].map(([input]) => input);
  assert.deepEqual(radios.map(input => input.match(/\bvalue="([^"]+)"/)?.[1]), [
    'thumbnails', 'text', 'notification',
  ]);
  for (const radio of radios) assert.match(radio, /\bname="sample-format"/);
});

test('all nine locales have settings text for previews, prompts, and source code', async () => {
  const locales = ['de', 'en', 'es', 'fr', 'it', 'ja', 'ko', 'zh-Hans', 'zh-Hant'];
  for (const locale of locales) {
    const messages = JSON.parse(await readPluginFile(`locales/${locale}.json`));
    for (const key of ['cardPreview', 'expandedPreview', 'copy', 'promptIntro', 'sourceCode']) {
      assert.ok(typeof messages[key] === 'string' && messages[key].trim(), `${locale}.${key}`);
    }
    if (locale === 'ja') {
      assert.equal(messages.copy, 'プロンプトをコピー');
      assert.equal(messages.cardPreview, 'Card 表示');
      assert.equal(messages.expandedPreview, 'Expanded 表示');
    }
    if (locale === 'en') assert.equal(messages.copy, 'Copy prompt');
  }
});

test('agent prompt includes the publish endpoint, bearer token, and example payload', () => {
  const prompt = agentPrompt('https://widget-bridge.example', 'test-token', 'Test instructions.');
  assert.ok(prompt.includes('POST https://widget-bridge.example/v1/publish'));
  assert.ok(prompt.includes('Authorization: Bearer test-token'));
  assert.ok(prompt.includes(JSON.stringify(examplePayload, null, 2)));
});

test('the copied prompt points to the site guide and never references GitHub', async () => {
  const settings = await readPluginFile('settings.js');
  assert.ok(settings.includes('https://widget-bridge.56pkggbfhh.workers.dev/guide'));
  assert.doesNotMatch(settings, /github\.com/);
  const example = await readFile(new URL('../shared/publish-example.js', import.meta.url), 'utf8');
  assert.doesNotMatch(example, /github\.com/);
});
