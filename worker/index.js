import { sitePages } from './site.generated.js';
import { commuteSample, displaySample } from '../shared/sample.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PUBLISH_INTERVAL = 60_000;
const encoder = new TextEncoder();
const emptyNotification = { notification: { available: false } };
const emptyWidget = { title: 'Widget Bridge', items: [] };
const accountColumns = 'binding_version, recipient_hash, writer_version, last_widget_fetch_at';
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'Authorization, Content-Type',
  'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
  'access-control-max-age': '86400',
};

class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function json(body, status = 200, headers = {}) {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });
}

async function hash(scope, value) {
  const result = await crypto.subtle.digest('SHA-256', encoder.encode(`widget-bridge:${scope}:${value}`));
  return Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, '0')).join('');
}

function bearer(request, prefix) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token || !new RegExp(`^${prefix}[a-f0-9]{64}$`).test(token)) throw new ApiError(401, 'unauthorized');
  return token;
}

async function readObject(request, maxBytes) {
  if (!request.body) throw new ApiError(400, 'invalid_json');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  let parsed;
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      size += part.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new ApiError(413, 'body_too_large');
      }
      text += decoder.decode(part.value, { stream: true });
    }
    parsed = JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'invalid_json');
  } finally {
    reader.releaseLock();
  }
  if (!object(parsed)) throw new ApiError(400, 'invalid_json');
  return parsed;
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function fields(value, allowed) {
  if (!object(value) || Object.keys(value).some(key => !allowed.includes(key))) {
    throw new ApiError(400, 'invalid_fields');
  }
}

function textField(value, max, measure, multiline = false) {
  if (typeof value !== 'string') throw new ApiError(400, 'invalid_text');
  const text = value.replace(/\r\n?/g, '\n').trim();
  if (!text || !text.isWellFormed() || measure(text) > max || /\p{Cc}/u.test(multiline ? text.replaceAll('\n', '') : text)) {
    throw new ApiError(400, 'invalid_text');
  }
  return text;
}

const bytes = text => encoder.encode(text).byteLength;
const characters = text => [...text].length;

function thumbnail(value) {
  if (typeof value !== 'string' || value.length > 6166) throw new ApiError(400, 'invalid_thumbnail');
  const base64 = value.replace(/^data:image\/png;base64,/, '');
  if (base64.length > 6144 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 !== 0) {
    throw new ApiError(400, 'invalid_thumbnail');
  }
  const png = atob(base64);
  const dimension = offset => png.charCodeAt(offset) * 16_777_216 + png.charCodeAt(offset + 1) * 65536
    + png.charCodeAt(offset + 2) * 256 + png.charCodeAt(offset + 3);
  if (png.length < 45 || !png.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR')
      || !png.endsWith('IEND\xaeB\x60\x82') || [16, 20].some(offset => dimension(offset) < 1 || dimension(offset) > 100)) {
    throw new ApiError(400, 'invalid_thumbnail');
  }
  return base64;
}

function widgetView(value, maxItems) {
  const { layout, items } = value;
  if (!Array.isArray(items) || items.length > maxItems) throw new ApiError(400, 'invalid_items');
  if (layout === undefined || layout === 'text') return { items: items.map(item => textField(item, 512, bytes, true)) };
  if (layout !== 'thumbnails') throw new ApiError(400, 'invalid_layout');
  return {
    layout,
    items: items.map((item, index) => {
      fields(item, ['text', 'image']);
      const text = textField(item.text, 512, bytes, true);
      if (item.image === undefined) return { text };
      if (index >= 4) throw new ApiError(400, 'invalid_thumbnail_slot');
      return { text, image: thumbnail(item.image) };
    }),
  };
}

function widgetInput(value) {
  fields(value, ['title', 'layout', 'items', 'card', 'expanded']);
  const title = value.title === undefined ? emptyWidget.title : textField(value.title, 64, bytes);
  if (value.card === undefined && value.expanded === undefined) return JSON.stringify({ title, ...widgetView(value, 4) });
  if (value.items !== undefined || value.layout !== undefined) throw new ApiError(400, 'invalid_fields');
  fields(value.card, ['title', 'layout', 'items']);
  fields(value.expanded, ['title', 'layout', 'items']);
  const card = widgetView(value.card, 4);
  const expanded = widgetView(value.expanded, 7);
  if (value.card.title !== undefined) card.title = textField(value.card.title, 64, bytes);
  if (value.expanded.title !== undefined) expanded.title = textField(value.expanded.title, 64, bytes);
  return JSON.stringify({ title, card, expanded });
}

function eventInput(value) {
  fields(value, ['id', 'title', 'description']);
  if (typeof value.id !== 'string' || !/^[A-Za-z0-9_.:-]{1,80}$/.test(value.id)) {
    throw new ApiError(400, 'invalid_event_id');
  }
  return {
    id: value.id,
    title: value.title === undefined ? null : textField(value.title, 100, characters),
    description: textField(value.description, 1000, characters, true),
  };
}

async function recipient(request) {
  const id = request.headers.get('x-evenhub-recipient-id');
  if (!id) return null;
  if (!/^[\x21-\x7e]{1,256}$/.test(id)) throw new ApiError(400, 'invalid_recipient');
  return hash('recipient', id);
}

const bindingCode = async (owner, version) => `wbb_${(await hash('binding-code', `${owner}:${version}`)).slice(0, 40)}`;
const writerToken = async (owner, version) => `wbw_${await hash('writer-token', `${owner}:${version}`)}`;

async function limit(binding, key) {
  if (!(await binding.limit({ key })).success) throw new ApiError(429, 'rate_limited');
}

async function setup(request, env, now, action) {
  const owner = bearer(request, 'wbo_');
  const ownerHash = await hash('owner', owner);
  const db = env.DB;
  let account = await db.prepare(`SELECT ${accountColumns} FROM accounts WHERE owner_hash = ?`).bind(ownerHash).first();

  if (!account && action === 'register') {
    await limit(env.SETUP_LIMIT, request.headers.get('cf-connecting-ip') ?? 'local');
    const bindingHash = await hash('binding', await bindingCode(owner, 0));
    const writerHash = await hash('writer', await writerToken(owner, 0));
    account = await db.prepare(`INSERT INTO accounts(owner_hash, binding_hash, writer_hash, created_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(owner_hash) DO NOTHING RETURNING ${accountColumns}`)
      .bind(ownerHash, bindingHash, writerHash, now).first()
      ?? await db.prepare(`SELECT ${accountColumns} FROM accounts WHERE owner_hash = ?`).bind(ownerHash).first();
  }

  if (!account) throw new ApiError(404, 'setup_required');
  if (action === 'rotate') {
    if (!account.recipient_hash) throw new ApiError(409, 'pairing_required');
    const nextWriter = await hash('writer', await writerToken(owner, account.writer_version + 1));
    account = await db.prepare(`UPDATE accounts SET writer_hash = ?, writer_version = writer_version + 1, last_publish_at = NULL
      WHERE owner_hash = ? AND writer_version = ? AND recipient_hash IS NOT NULL RETURNING ${accountColumns}`)
      .bind(nextWriter, ownerHash, account.writer_version).first();
  } else if (action === 'rebind') {
    const nextBinding = await hash('binding', await bindingCode(owner, account.binding_version + 1));
    account = await db.prepare(`UPDATE accounts SET binding_hash = ?, binding_version = binding_version + 1, recipient_hash = NULL
      WHERE owner_hash = ? AND binding_version = ? RETURNING ${accountColumns}`)
      .bind(nextBinding, ownerHash, account.binding_version).first();
  }
  if (!account) throw new ApiError(409, 'settings_changed');

  return {
    bindingCode: await bindingCode(owner, account.binding_version),
    paired: account.recipient_hash !== null,
    writeToken: account.recipient_hash ? await writerToken(owner, account.writer_version) : null,
    lastWidgetFetchedAt: account.last_widget_fetch_at,
  };
}

async function widget(request, db, url, now) {
  const binding = url.searchParams.get('binding');
  if (!binding || !/^wbb_[a-f0-9]{40}$/.test(binding)) throw new ApiError(404, 'pairing_required');
  const bindingHash = await hash('binding', binding);
  const id = await recipient(request);
  const row = await db.prepare('SELECT id, recipient_hash FROM accounts WHERE binding_hash = ?').bind(bindingHash).first();
  if (!row) throw new ApiError(404, 'pairing_required');
  if (id && row.recipient_hash !== id) {
    if (row.recipient_hash) throw new ApiError(409, 'binding_conflict');
    // Claim an unused code once. A retry with the same code and recipient is safe.
    const paired = await db.prepare(`UPDATE OR IGNORE accounts SET recipient_hash = ?
      WHERE id = ? AND binding_hash = ? AND (recipient_hash IS NULL OR recipient_hash = ?) RETURNING id`)
      .bind(id, row.id, bindingHash, id).first();
    if (!paired) throw new ApiError(409, 'binding_conflict');
  }
  const accountMatch = 'id = ? AND binding_hash = ? AND (? IS NULL OR recipient_hash = ?)';
  const matchParams = [row.id, bindingHash, id, id];
  // Read the widget, record the fetch and consume the current notification atomically.
  // Keep the event record so retries cannot recreate a consumed notification.
  const [widgetData] = await db.batch([
    db.prepare(`UPDATE accounts SET last_widget_fetch_at = MAX(COALESCE(last_widget_fetch_at, 0), ?)
      WHERE ${accountMatch} RETURNING widget`).bind(now, ...matchParams),
    db.prepare(`UPDATE notifications SET title = NULL, description = NULL
      WHERE account_id = (SELECT id FROM accounts WHERE ${accountMatch})
      AND description IS NOT NULL`).bind(...matchParams),
  ]);
  const current = widgetData.results[0];
  if (!current) throw new ApiError(409, 'binding_conflict');
  return widgetResponse(current);
}

function widgetResponse(row) {
  const content = row.widget ? JSON.parse(row.widget) : emptyWidget;
  const card = content.card ?? content;
  const expanded = content.expanded ?? card;
  const response = { ...content, title: card.title ?? content.title, detailTitle: expanded.title ?? content.title };
  for (const [i, field] of ['first', 'second', 'third', 'fourth'].entries()) {
    const item = card.items[i];
    response[field] = typeof item === 'string' ? item : (item?.text ?? '');
    if (item?.image) response[`thumb${i + 1}`] = item.image;
  }
  for (let i = 0; i < 7; i++) {
    const item = expanded.items[i];
    response[`detail${i + 1}`] = typeof item === 'string' ? item : (item?.text ?? '');
    if (item?.image) response[`detailThumb${i + 1}`] = item.image;
  }
  return response;
}

async function publish(env, now, writerHash, input, agent = false) {
  const db = env.DB;
  const account = await db.prepare('SELECT id FROM accounts WHERE writer_hash = ?').bind(writerHash).first();
  if (!account) throw new ApiError(401, 'unauthorized');
  fields(input, ['widget', 'notification']);
  if (!Object.keys(input).length) throw new ApiError(400, 'empty_publish');

  const content = input.widget === undefined ? null : widgetInput(input.widget);
  const event = input.notification === undefined ? null : eventInput(input.notification);
  if (agent) {
    await limit(env.WRITE_LIMIT, writerHash);
    // The edge limiter is local to a Cloudflare location. This check enforces one window across locations.
    const allowed = await db.prepare(`UPDATE accounts SET last_publish_at = ?
      WHERE writer_hash = ? AND (last_publish_at IS NULL OR last_publish_at <= ?) RETURNING id`)
      .bind(now, writerHash, now - PUBLISH_INTERVAL).first();
    if (!allowed) throw new ApiError(429, 'rate_limited');
  }
  const updateWidget = db.prepare('UPDATE accounts SET widget = ? WHERE writer_hash = ? AND widget IS NOT ?');
  if (!event) {
    const result = await db.batch([
      updateWidget.bind(content, writerHash, content),
      db.prepare('SELECT recipient_hash FROM accounts WHERE writer_hash = ?').bind(writerHash),
    ]);
    if (!result[1].results.length) throw new ApiError(401, 'unauthorized');
    return { widgetUpdated: result[0].meta.changes === 1, notification: null };
  }

  const payloadHash = await hash('event', JSON.stringify([content, event.title, event.description]));
  const deliveryId = crypto.randomUUID();
  const result = await db.batch([
    db.prepare(`INSERT INTO notifications(account_id, event_key, payload_hash, delivery_id, title, description, deliver_until, delete_after)
      SELECT id, ?, ?, ?, ?, ?, ?, ? FROM accounts WHERE writer_hash = ? AND recipient_hash IS NOT NULL
      ON CONFLICT(account_id, event_key) DO NOTHING`)
      .bind(event.id, payloadHash, deliveryId, event.title, event.description, now + DAY, now + 2 * DAY, writerHash),
    // Only the newly inserted delivery can replace the widget. A replay must not restore older content.
    db.prepare(`UPDATE accounts SET widget = ? WHERE ? IS NOT NULL AND writer_hash = ? AND widget IS NOT ?
      AND EXISTS (SELECT 1 FROM notifications WHERE account_id = accounts.id AND event_key = ? AND delivery_id = ?)`)
      .bind(content, content, writerHash, content, event.id, deliveryId),
    db.prepare(`SELECT n.payload_hash, n.delivery_id FROM accounts a LEFT JOIN notifications n
      ON n.account_id = a.id AND n.event_key = ? WHERE a.writer_hash = ?`).bind(event.id, writerHash),
  ]);

  const saved = result[2].results[0];
  if (!saved) throw new ApiError(401, 'unauthorized');
  if (saved.payload_hash && saved.payload_hash !== payloadHash) throw new ApiError(409, 'event_id_conflict');
  if (!saved.payload_hash) throw new ApiError(409, 'pairing_required');
  return {
    widgetUpdated: result[1].meta.changes === 1,
    notification: saved.delivery_id === deliveryId ? 'queued' : 'duplicate',
  };
}

async function sendSample(request, env, now) {
  const owner = bearer(request, 'wbo_');
  const account = await env.DB.prepare('SELECT writer_hash, recipient_hash FROM accounts WHERE owner_hash = ?')
    .bind(await hash('owner', owner)).first();
  if (!account) throw new ApiError(401, 'unauthorized');
  if (!account.recipient_hash) throw new ApiError(409, 'pairing_required');
  const input = await readObject(request, 512);
  fields(input, ['id', 'language', 'example']);
  if (typeof input.id !== 'string' || !/^[a-f0-9]{32}$/.test(input.id)) {
    throw new ApiError(400, 'invalid_sample');
  }
  await limit(env.SETUP_LIMIT, `sample:${account.writer_hash}`);
  const selected = typeof input.language === 'string' && displaySample(input.language, input.example);
  if (selected) {
    return publish(env, now, account.writer_hash, {
      ...selected,
      ...(selected.notification ? { notification: { id: `sample:${input.example}:${input.id}`, ...selected.notification } } : {}),
    });
  }
  if (input.example === 'commute') {
    const sample = typeof input.language === 'string' && commuteSample(input.language);
    if (!sample) throw new ApiError(400, 'invalid_sample');
    return publish(env, now, account.writer_hash, {
      widget: sample.widget,
      notification: { id: `sample:commute:${input.id}`, ...sample.notification },
    });
  }
  if (input.example !== undefined || !['ja', 'en'].includes(input.language)) {
    throw new ApiError(400, 'invalid_sample');
  }
  // Keep the original payload stable for 0.1.0 clients retrying a queued sample.
  const ja = input.language === 'ja';
  const title = ja ? '表示サンプル' : 'Display sample';
  return publish(env, now, account.writer_hash, {
    widget: { title, items: ja ? ['今日の予定', '15:00 打ち合わせ'] : ['Today', '15:00 Team meeting'] },
    notification: {
      id: `sample:${input.id}`,
      title,
      description: ja ? 'Widget Bridge の通知サンプルです。' : 'This is a sample notification from Widget Bridge.',
    },
  });
}

async function notificationStatus(request, db, now) {
  const owner = bearer(request, 'wbo_');
  const row = await db.prepare(`SELECT a.recipient_hash, a.last_notification_at, n.seq, n.title
    FROM accounts a LEFT JOIN notifications n ON n.account_id = a.id AND n.description IS NOT NULL
      AND n.deliver_until > ? WHERE a.owner_hash = ?`).bind(now, await hash('owner', owner)).first();
  if (!row) throw new ApiError(401, 'unauthorized');
  if (!row.recipient_hash) throw new ApiError(409, 'pairing_required');
  return { pending: row.seq == null ? null : { title: row.title }, lastFetchedAt: row.last_notification_at };
}

async function notifications(request, db, now) {
  const id = await recipient(request);
  if (!id) return emptyNotification;
  const input = await readObject(request, 100_000);
  fields(input, ['receivedIds']);
  const ids = input.receivedIds;
  if (!Array.isArray(ids) || ids.length > 64 || ids.some(value => typeof value !== 'string' || value.length > 256)) {
    throw new ApiError(400, 'invalid_acknowledgments');
  }

  const head = db.prepare(`SELECT delivery_id AS id, title, description FROM notifications
    WHERE account_id = (SELECT id FROM accounts WHERE recipient_hash = ?)
    AND description IS NOT NULL AND deliver_until > ? ORDER BY seq LIMIT 1`).bind(id, now);
  let event;
  if (ids.length) {
    const result = await db.batch([
      db.prepare(`UPDATE notifications SET title = NULL, description = NULL
        WHERE account_id = (SELECT id FROM accounts WHERE recipient_hash = ?) AND description IS NOT NULL
        AND delivery_id IN (${ids.map(() => '?').join(',')})`).bind(id, ...ids),
      head,
    ]);
    event = result[1].results[0];
  } else {
    event = await head.first();
  }
  if (event) {
    // A Widget fetch may have consumed the event since the poll read it.
    const available = await db.prepare(`UPDATE accounts
      SET last_notification_at = MAX(COALESCE(last_notification_at, 0), ?)
      WHERE recipient_hash = ? AND EXISTS (
        SELECT 1 FROM notifications WHERE account_id = accounts.id AND delivery_id = ?
          AND description IS NOT NULL AND deliver_until > ?
      ) RETURNING id`).bind(now, id, event.id, now).first();
    if (!available) return emptyNotification;
  }
  return event ? { notification: { available: true, ...event } } : emptyNotification;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const settings = path.startsWith('/v1/setup');
    const writer = path === '/v1/publish';
    const headers = settings || writer ? cors : {};
    if (request.method === 'OPTIONS' && (settings || writer)) return new Response(null, { status: 204, headers });

    try {
      const now = Date.now();
      switch (`${request.method} ${path}`) {
        case 'GET /health':
          return json({ ok: true });
        case 'PUT /v1/setup':
          return json(await setup(request, env, now, 'register'), 200, headers);
        case 'GET /v1/setup':
          return json(await setup(request, env, now, 'status'), 200, headers);
        case 'POST /v1/setup/rotate':
          return json(await setup(request, env, now, 'rotate'), 200, headers);
        case 'POST /v1/setup/rebind':
          return json(await setup(request, env, now, 'rebind'), 200, headers);
        case 'POST /v1/setup/sample':
          return json(await sendSample(request, env, now), 200, headers);
        case 'GET /v1/setup/notifications':
          return json(await notificationStatus(request, env.DB, now), 200, headers);
        case 'POST /v1/publish':
          return json(await publish(env, now, await hash('writer', bearer(request, 'wbw_')), await readObject(request, 65_536), true), 200, headers);
        case 'GET /v1/widget':
          return json(await widget(request, env.DB, url, now));
        case 'POST /v1/notifications':
          return json(await notifications(request, env.DB, now));
        default:
          if (request.method === 'GET' && Object.hasOwn(sitePages, path)) {
            return new Response(sitePages[path], { headers: { 'content-type': 'text/html; charset=utf-8' } });
          }
          return json({ error: 'not_found' }, 404, headers);
      }
    } catch (error) {
      return error instanceof ApiError
        ? json({ error: error.message }, error.status, headers)
        : json({ error: 'unavailable' }, 503, headers);
    }
  },

  async scheduled(_event, env) {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM notifications WHERE seq IN (SELECT seq FROM notifications WHERE delete_after <= ? LIMIT 2000)').bind(now),
      env.DB.prepare(`UPDATE notifications SET title = NULL, description = NULL WHERE seq IN
        (SELECT seq FROM notifications WHERE description IS NOT NULL AND deliver_until <= ? LIMIT 2000)`).bind(now),
      env.DB.prepare(`DELETE FROM accounts WHERE id IN
        (SELECT id FROM accounts WHERE recipient_hash IS NULL AND binding_version = 0 AND created_at <= ? LIMIT 2000)`).bind(now - 7 * DAY),
    ]);
  },
};
