import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { agentPrompt, examplePayload } from '../shared/publish-example.js';
import { displaySample, expandedPreviewItems } from '../shared/sample.js';

const readPluginFile = (path) => readFile(new URL(`../plugin/${path}`, import.meta.url), 'utf8');

test('widget item positions and widths match the Card and Expanded layouts', async () => {
  const { card, expanded } = JSON.parse(await readPluginFile('widget/layout.json'));
  const cardText = new Map(card.textObject.map(({ containerName, xPosition, width }) => [containerName, [xPosition, width]]));
  const expandedText = new Map(expanded.textObject.map(({ containerName, xPosition, width }) => [containerName, [xPosition, width]]));
  const cardImages = new Map(card.imageObject.map(({ containerName, xPosition }) => [containerName, xPosition]));
  const expandedImages = new Map(expanded.imageObject.map(({ containerName, xPosition }) => [containerName, xPosition]));

  assert.deepEqual(cardText.get('title'), [16, 320], 'title');
  assert.deepEqual(expandedText.get('detailTitle'), [24, 528], 'detailTitle');
  for (const name of ['first', 'second', 'third', 'fourth']) {
    assert.deepEqual(cardText.get(name), [64, 264], name);
  }
  for (let index = 1; index <= 7; index++) {
    const name = `detail${index}`;
    assert.deepEqual(expandedText.get(name), [64, 472], name);
  }
  for (let index = 1; index <= 4; index++) {
    assert.equal(cardImages.get(`thumb${index}`), 16, `thumb${index}`);
    assert.equal(expandedImages.get(`detailThumb${index}`), 24, `detailThumb${index}`);
  }
});

test('the Expanded preview reuses the Card thumbnails without changing the sample items', () => {
  const { widget } = displaySample('en', 'thumbnails');
  const { items } = widget.expanded;
  assert.equal(items.length, 7);
  assert.ok(items.every(item => typeof item === 'string'));
  assert.deepEqual(expandedPreviewItems(widget), [
    ...widget.card.items.map(({ image }, index) => ({ text: items[index], image })),
    ...items.slice(4),
  ]);
  assert.ok(items.every(item => typeof item === 'string'));

  const textWidget = displaySample('en', 'text').widget;
  assert.ok(textWidget.expanded.items.every(item => typeof item === 'string'));
  assert.deepEqual(expandedPreviewItems(textWidget), textWidget.expanded.items);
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
