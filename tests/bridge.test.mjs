import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import worker from '../worker/index.js';

const schema = readFileSync(new URL('../worker/migrations/0001_bridge.sql', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../worker/migrations/0002_latest_notification.sql', import.meta.url), 'utf8');
const preferencesMigration = readFileSync(new URL('../worker/migrations/0003_widget_image_preference.sql', import.meta.url), 'utf8');
const widgetFetchMigration = readFileSync(new URL('../worker/migrations/0004_last_widget_fetch.sql', import.meta.url), 'utf8');
const owner = suffix => `wbo_${suffix.padStart(64, '0')}`;

function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(schema + migration + preferencesMigration + widgetFetchMigration);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          const run = () => {
            const results = sqlite.prepare(sql).all(...values);
            return { results, meta: { changes: sqlite.prepare('SELECT changes() AS n').get().n } };
          };
          return { run, first: async () => run().results[0] ?? null };
        },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const result = statements.map(statement => statement.run());
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const limiter = { limit: async () => ({ success: true }) };
  const env = { DB: db, SETUP_LIMIT: limiter, WRITE_LIMIT: limiter };
  const call = async (method, path, { token, recipient, body, expected = 200 } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (recipient) headers['X-EvenHub-Recipient-Id'] = recipient;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await worker.fetch(new Request(`https://widget-bridge.test${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    }), env);
    const result = await response.json();
    assert.equal(response.status, expected, JSON.stringify(result));
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    return result;
  };
  const register = token => call('PUT', '/v1/setup', { token });
  const getWidget = (binding, recipient, expected) => call('GET', `/v1/widget?binding=${binding}`, { recipient, expected });
  const poll = (recipient, receivedIds = [], expected) => call('POST', '/v1/notifications', {
    recipient, body: { receivedIds }, expected,
  });
  const publish = (token, body, expected) => {
    now += 60_001;
    return call('POST', '/v1/publish', { token, body, expected });
  };
  const paired = async (token, recipient) => {
    const setup = await register(token);
    await getWidget(setup.bindingCode, recipient);
    return call('GET', '/v1/setup', { token });
  };
  return { sqlite, env, call, register, getWidget, poll, publish, paired };
}

const event = id => ({ id, title: '運行情報', description: '次の電車は09:18です。' });

test('agent publishes → stored widget and native notification → recipient acknowledgment', async t => {
  const f = fixture(t);
  const secret = owner('1');
  const first = await f.register(secret);
  assert.equal(first.paired, false);
  assert.equal(first.writeToken, null);
  assert.deepEqual(await f.register(secret), first);
  assert.equal((await f.poll('glasses-a')).notification.available, false);
  const { bindingCode, writeToken } = await f.paired(secret, 'glasses-a');
  assert.equal(bindingCode, first.bindingCode);
  assert.match(writeToken, /^wbw_[a-f0-9]{64}$/);
  const update = { widget: { title: '今日の予定', items: ['次の電車 09:18', '17:00から雨'] }, notification: event('first') };
  assert.deepEqual(await f.publish(writeToken, update), { widgetUpdated: true, notification: 'queued' });
  const rendered = {
    ...update.widget, first: '次の電車 09:18', second: '17:00から雨', third: '', fourth: '',
    detailTitle: update.widget.title, detail1: '次の電車 09:18', detail2: '17:00から雨', detail3: '', detail4: '', detail5: '', detail6: '', detail7: '',
  };
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM notifications').get().n, 1);
  const delivery = (await f.poll('glasses-a')).notification;
  assert.equal(delivery.available, true);
  assert.equal(delivery.description, update.notification.description);
  assert.equal((await f.poll('glasses-a')).notification.id, delivery.id);
  assert.equal((await f.poll('glasses-a', [delivery.id])).notification.available, false);
  assert.deepEqual(await f.getWidget(bindingCode, 'glasses-a'), rendered);
  assert.deepEqual(await f.getWidget(bindingCode), rendered);
  assert.equal((await f.poll('glasses-a', [delivery.id])).notification.available, false);
  assert.deepEqual({ ...f.sqlite.prepare('SELECT title, description FROM notifications').get() }, { title: null, description: null });
  assert.deepEqual(await f.publish(writeToken, update), { widgetUpdated: false, notification: 'duplicate' });
});

test('pairing is scoped, token rotation rejects old writers, and rebind revokes old readers', async t => {
  const f = fixture(t);
  const a = await f.paired(owner('a'), 'recipient-a');
  const b = await f.paired(owner('b'), 'recipient-b');
  assert.notEqual(a.writeToken, b.writeToken);
  assert.deepEqual(await f.getWidget(a.bindingCode, 'recipient-b', 409), { error: 'binding_conflict' });
  const orphan = await f.register(owner('c'));
  await f.getWidget(orphan.bindingCode, 'recipient-a', 409);
  assert.deepEqual(await f.publish(owner('a'), { widget: { items: [] } }, 401), { error: 'unauthorized' });
  assert.deepEqual(await f.call('GET', '/v1/setup', { token: a.writeToken, expected: 401 }), { error: 'unauthorized' });
  await f.publish(a.writeToken, { notification: event('shared-event-key') });
  assert.equal((await f.poll('recipient-b')).notification.available, false);
  const delivery = (await f.poll('recipient-a')).notification;
  await f.poll('recipient-b', [delivery.id]);
  assert.equal((await f.poll('recipient-a')).notification.id, delivery.id);
  await f.publish(b.writeToken, { notification: event('shared-event-key') });
  assert.notEqual((await f.poll('recipient-b')).notification.id, delivery.id);

  const rotated = await f.call('POST', '/v1/setup/rotate', { token: owner('a') });
  assert.notEqual(rotated.writeToken, a.writeToken);
  await f.publish(a.writeToken, { widget: { items: [] } }, 401);
  await f.publish(rotated.writeToken, { widget: { items: ['new writer'] } });
  const newBinding = await f.call('POST', '/v1/setup/rebind', { token: owner('a') });
  assert.equal(newBinding.writeToken, null);
  await f.getWidget(a.bindingCode, 'recipient-a', 404);
  assert.equal((await f.poll('recipient-a')).notification.available, false);
  assert.deepEqual((await f.getWidget(newBinding.bindingCode, 'recipient-new')).items, ['new writer']);
  assert.equal((await f.poll('recipient-new')).notification.available, false);
});

test('new IDs replace pending notifications while retries never restore older content', async t => {
  const f = fixture(t);
  const secret = owner('a');
  const a = await f.paired(secret, 'recipient-a');
  const older = { widget: { items: ['old'] }, notification: event('e0') };
  await f.publish(a.writeToken, older);
  const prior = (await f.poll('recipient-a')).notification;
  assert.ok(prior.available);
  const newer = { widget: { items: ['latest'] }, notification: { ...event('e1'), title: 'New' } };
  await f.publish(a.writeToken, newer);
  assert.equal((await f.publish(a.writeToken, older)).notification, 'duplicate');
  const conflicting = { widget: { items: ['conflict'] }, notification: event('e0') };
  assert.deepEqual(await f.publish(a.writeToken, conflicting, 409), { error: 'event_id_conflict' });
  const status = () => f.call('GET', '/v1/setup/notifications', { token: secret });
  assert.deepEqual((await status()).pending, { title: 'New' });
  assert.ok((await status()).lastFetchedAt);
  const head = (await f.poll('recipient-a', [prior.id])).notification;
  assert.notEqual(head.id, prior.id);
  assert.equal(head.description, prior.description);
  assert.equal(head.title, 'New');
  assert.equal((await f.poll('recipient-a', [head.id])).notification.available, false);
  assert.equal((await status()).pending, null);
  assert.deepEqual((await f.getWidget(a.bindingCode, 'recipient-a')).items, ['latest']);
  await f.call('GET', '/v1/setup/notifications', { token: a.writeToken, expected: 401 });
});

test('rate limit applies to the current write token even when the edge limiter permits both requests', async t => {
  const f = fixture(t);
  const a = await f.paired(owner('a'), 'recipient-a');
  const body = {widget: {items: ['test']}};
  await f.publish(a.writeToken, body);
  assert.deepEqual(await f.call('POST', '/v1/publish', {token: a.writeToken, body, expected: 429}), {error: 'rate_limited'});
  await f.publish(a.writeToken, body);
});

test('split widget samples match the published Card thumbnails and seven Expanded details', async t => {
  const f = fixture(t);
  const secret = owner('a');
  const a = await f.paired(secret, 'recipient-a');
  const { displaySample } = await import('../shared/sample.js');
  const { widget } = displaySample('en', 'thumbnails');
  widget.expanded.title = 'Departure details';
  widget.card.items[0].image = 'data:image/png;base64,' + widget.card.items[0].image;
  assert.equal((await f.publish(a.writeToken, { widget })).widgetUpdated, true);
  const received = await f.getWidget(a.bindingCode, 'recipient-a');
  assert.equal(received.first, widget.card.items[0].text);
  assert.equal(received.thumb1, widget.card.items[0].image.split(',')[1]);
  assert.equal(received.detail7, widget.expanded.items[6]);
  assert.equal(received.detailTitle, 'Departure details');
  assert.equal(received.detailThumb1, undefined);
  await f.publish(a.writeToken, { widget: { ...widget, card: {layout: 'thumbnails', items: [{text:'bad', image:'https://example.com/p.png'}]} } }, 400);
  await f.publish(a.writeToken, { widget: { ...widget, expanded: {items: Array(8).fill('item')} } }, 400);
  const postSample = example => f.call('POST', '/v1/setup/sample', {
    token: secret, body: { id: 'a'.repeat(32), language: 'ja', example },
  });
  await postSample('text');
  assert.equal((await f.getWidget(a.bindingCode, 'recipient-a')).thumb1, undefined);
  await postSample('thumbnails');
  assert.ok((await f.getWidget(a.bindingCode, 'recipient-a')).thumb4);
  assert.equal((await postSample('notification')).notification, 'queued');
  assert.deepEqual(await postSample('notification'), {widgetUpdated:false, notification:'duplicate'});
  assert.ok((await f.getWidget(a.bindingCode, 'recipient-a')).thumb4);
});

test('expired content is hidden, erased and eventually removed', async t => {
  const f = fixture(t);
  const a = await f.paired(owner('a'), 'recipient-a');
  await f.register(owner('dead'));
  await f.publish(a.writeToken, { notification: event('expired') });
  f.sqlite.prepare('UPDATE notifications SET deliver_until = ?').run(Date.now() - 1000);
  f.sqlite.prepare('UPDATE accounts SET created_at = 1 WHERE recipient_hash IS NULL').run();
  assert.equal((await f.poll('recipient-a')).notification.available, false);
  await worker.scheduled({}, f.env);
  assert.equal(f.sqlite.prepare('SELECT description FROM notifications').get().description, null);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM accounts').get().n, 1);
  f.sqlite.prepare('UPDATE notifications SET delete_after = ?').run(Date.now() - 1000);
  await worker.scheduled({}, f.env);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM notifications').get().n, 0);
});

test('validates display bytes, notification limits, acknowledgments and preflight', async t => {
  const f = fixture(t);
  const a = await f.paired(owner('a'), 'recipient-a');
  await f.publish(a.writeToken, { widget: { items: ['あ'.repeat(170) + 'ab'] } });
  await f.publish(a.writeToken, { widget: { items: ['あ'.repeat(171)] } }, 400);
  await f.publish(a.writeToken, { notification: { ...event('b'), description: 'あ'.repeat(1001) } }, 400);
  await f.publish(a.writeToken, { notification: { ...event('b'), description: '😀'.repeat(1000) } });
  await f.publish(a.writeToken, { widget: { items: ['a'.repeat(65_600)] } }, 413);
  await f.poll('recipient-a', Array(65).fill('id'), 400);
  await f.poll('recipient-a', [4], 400);
  assert.equal((await f.poll('recipient-a', Array(64).fill('x'.repeat(256)))).notification.available, true);
  const preflight = await worker.fetch(new Request('https://widget-bridge.test/v1/setup', { method: 'OPTIONS' }), f.env);
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /Authorization/);
});

test('paired settings can send one localized sample without a write token', async t => {
  const f = fixture(t);
  const secret = owner('a');
  const input = { id: 'f'.repeat(32), language: 'ja' };
  const send = (token, expected) => f.call('POST', '/v1/setup/sample', { token, body: input, expected });
  await f.register(secret);
  await send(secret, 409);
  const { bindingCode, writeToken } = await f.paired(secret, 'sample-a');
  const other = await f.paired(owner('b'), 'sample-b');
  await send(writeToken, 401);
  assert.deepEqual(await send(secret), { widgetUpdated: true, notification: 'queued' });
  assert.deepEqual(await send(secret), { widgetUpdated: false, notification: 'duplicate' });
  assert.equal((await f.getWidget(other.bindingCode, 'sample-b')).title, 'Widget Bridge');
  assert.equal((await f.poll('sample-b')).notification.available, false);
  const { notification } = await f.poll('sample-a');
  assert.equal(notification.title, '表示サンプル');
  assert.equal((await f.poll('sample-a', [notification.id])).notification.available, false);
  assert.deepEqual(await f.getWidget(bindingCode, 'sample-a'), {
    title: '表示サンプル', items: ['今日の予定', '15:00 打ち合わせ'],
    first: '今日の予定', second: '15:00 打ち合わせ', third: '', fourth: '',
    detailTitle: '表示サンプル', detail1: '今日の予定', detail2: '15:00 打ち合わせ', detail3: '', detail4: '', detail5: '', detail6: '', detail7: '',
  });
});

test('every settings locale previews the same four commute items and notification the Worker sends', async t => {
  const f = fixture(t);
  const { locales, messages, resolveLocale } = await import('../plugin/i18n.js');
  const { commuteSample } = await import('../shared/sample.js');
  const { bindingCode } = await f.paired(owner('a'), 'commute');
  const expectedKeys = Object.keys(messages('en')).sort();
  assert.equal(resolveLocale('system', ['pt-BR', 'zh_HK', 'en-US']), 'zh-Hant');
  assert.equal(resolveLocale('system', ['zh-Hans-TW']), 'zh-Hans');
  assert.equal(resolveLocale('system', ['pt-BR']), 'en');
  assert.equal(resolveLocale('ko', ['ja-JP']), 'ko');
  for (const [index, [language]] of locales.entries()) {
    assert.deepEqual(Object.keys(messages(language)).sort(), expectedKeys);
    const preview = commuteSample(language);
    assert.equal(preview.widget.items.length, 4);
    assert.ok(preview.widget.items.every(item => item.length > 0));
    const payload = { id: String(index).padStart(32, '0'), language, example: 'commute' };
    const send = () => f.call('POST', '/v1/setup/sample', { token: owner('a'), body: payload });
    assert.equal((await send()).notification, 'queued');
    assert.equal((await send()).notification, 'duplicate');
    const { notification } = await f.poll('commute');
    assert.equal(notification.title, preview.notification.title);
    assert.equal(notification.description, preview.notification.description);
    assert.equal((await f.poll('commute', [notification.id])).notification.available, false);
    assert.deepEqual((await f.getWidget(bindingCode, 'commute')).items, preview.widget.items);
  }
});

test('widget fetch migration leaves existing timestamps unset and preserves old accounts', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(schema + migration + preferencesMigration);
    db.prepare('INSERT INTO accounts (owner_hash, binding_hash, writer_hash, created_at, show_images) VALUES (?, ?, ?, ?, 0)')
      .run('existing-owner', 'existing-binding', 'existing-writer', 1);
    db.exec(widgetFetchMigration);
    assert.deepEqual({ ...db.prepare('SELECT last_widget_fetch_at, show_images FROM accounts').get() }, {
      last_widget_fetch_at: null, show_images: 0,
    });
  } finally {
    db.close();
  }
});

test('only successful widget requests advance the authenticated account timestamp', async t => {
  const f = fixture(t);
  const secret = owner('a');
  const a = await f.register(secret);
  const status = token => f.call('GET', '/v1/setup', { token });
  assert.equal(a.lastWidgetFetchedAt, null);
  assert.equal((await status(secret)).lastWidgetFetchedAt, null);
  await f.getWidget(a.bindingCode, 'widget-a');
  const firstFetch = Date.now();
  const paired = await status(secret);
  assert.equal(paired.lastWidgetFetchedAt, firstFetch);
  const other = await f.paired(owner('b'), 'widget-b');
  await f.publish(paired.writeToken, { widget: { items: ['New'] } });
  await f.getWidget(a.bindingCode, 'widget-b', 409);
  assert.equal((await status(secret)).lastWidgetFetchedAt, firstFetch);
  assert.equal((await f.getWidget(a.bindingCode)).first, 'New');
  assert.equal((await status(secret)).lastWidgetFetchedAt, Date.now());
  assert.equal((await status(owner('b'))).lastWidgetFetchedAt, other.lastWidgetFetchedAt);
});

test('published images appear in both views even for an account with a legacy opt-out', async t => {
  const f = fixture(t);
  const secret = owner('a');
  const a = await f.paired(secret, 'images-a');
  f.sqlite.prepare('UPDATE accounts SET show_images = 0').run();
  const { displaySample } = await import('../shared/sample.js');
  const { widget } = displaySample('en', 'thumbnails');
  const image = widget.card.items[0].image;
  widget.expanded = { title: 'Details', layout: 'thumbnails', items: [{ text: 'Expanded text', image }] };
  await f.publish(a.writeToken, { widget });
  const rendered = await f.getWidget(a.bindingCode, 'images-a');
  assert.deepEqual(rendered.card, widget.card);
  assert.deepEqual(rendered.expanded, widget.expanded);
  assert.equal(rendered.thumb1, image);
  assert.equal(rendered.detailThumb1, image);
  assert.equal(rendered.detailTitle, 'Details');
  assert.equal((await f.call('GET', '/v1/setup', { token: secret })).showImages, undefined);

  await f.publish(a.writeToken, { widget: { title: 'Shared view', layout: 'thumbnails', items: [{ text: 'Shared', image }] } });
  const shared = await f.getWidget(a.bindingCode);
  assert.equal(shared.thumb1, image);
  assert.equal(shared.detailThumb1, image);
});

test('successful widget fetch consumes only its account’s notification and keeps retries idempotent', async t => {
  const f = fixture(t);
  const first = await f.paired(owner('a'), 'first-device');
  const second = await f.paired(owner('b'), 'second-device');
  const body = { widget: { items: ['Latest'] }, notification: event('pending') };
  await f.publish(first.writeToken, body);
  await f.publish(second.writeToken, body);
  await f.getWidget(first.bindingCode, 'second-device', 409);
  const status = () => f.call('GET', '/v1/setup/notifications', { token: owner('a') });
  assert.ok((await status()).pending);
  assert.equal((await f.getWidget(first.bindingCode)).first, 'Latest');
  assert.equal((await status()).pending, null);
  assert.equal((await status()).lastFetchedAt, null);
  assert.equal((await f.poll('first-device')).notification.available, false);
  assert.equal((await f.poll('second-device')).notification.available, true);
  assert.equal((await f.publish(first.writeToken, body)).notification, 'duplicate');
  assert.equal((await f.poll('first-device')).notification.available, false);
  await f.publish(first.writeToken, { notification: event('updated') });
  assert.equal((await f.poll('first-device')).notification.available, true);
});
