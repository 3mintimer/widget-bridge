import { waitForEvenAppBridge } from '@evenrealities/even_hub_sdk';

import { locales, messages, resolveLocale, validLanguage } from './i18n.js';
import { attachGlasses } from './glasses.js';
import { displaySample, expandedPreviewItems } from '../shared/sample.js';
import { agentPrompt } from '../shared/publish-example.js';
import widgetManifest from './widget/manifest.json' with { type: 'json' };

const bindingKey = 'widget-bridge-binding';
const ownerKey = 'widget-bridge-owner';
const languageKey = 'widget-bridge-language';
const guideBaseUrl = 'https://widget-bridge.56pkggbfhh.workers.dev/guide';
const fullGuideUrl = language => language === 'en' ? guideBaseUrl : guideBaseUrl + '/' + language;

const get = id => document.getElementById(id);
const connect = get('connect');
const state = get('connection-state');
const connectionHelp = get('connection-help');
const feedback = get('feedback');
const token = get('token');
const reveal = get('reveal');
const handoff = get('handoff');
const rebind = get('rebind');
const rotate = get('rotate');
const copy = get('copy');
const sample = get('sample');
const sampleFeedback = get('sample-feedback');
const sampleFormat = get('sample-format');
const selectedSampleFormat = () => sampleFormat.querySelector(':checked').value;
const refreshStatus = get('refresh-status');

const languageSelect = get('language');
const systemOption = new Option('', 'system');
languageSelect.append(systemOption, ...locales.map(([code, label]) => {
  const option = new Option(label, code);
  option.lang = code;
  return option;
}));

let bridge;
let showOnGlasses;
let owner;
let savedBinding;
let setup;
let busy = false;
let loaded = false;
let language = 'system';
let locale;
let t;
let sampleAttempt;
let sampleStatus;
let noticeStatus;
let noticeUnavailable = false;
let feedbackKey;
let feedbackError = false;

function renderLocale() {
  const next = resolveLocale(language, [...(navigator.languages ?? []), navigator.language].filter(Boolean));
  languageSelect.value = language;
  if (locale === next) return;
  locale = next;
  t = messages(locale);
  document.documentElement.lang = locale;
  systemOption.textContent = t.followPhone;
  document.querySelectorAll('[data-text]').forEach(element => { element.textContent = t[element.dataset.text]; });
  handoff.setAttribute('aria-label', t.handoff);

  get('guide-link').href = `./agent-guide.html#${locale}`;
}

function renderItems(target, items) {
  target.classList.toggle('has-images', items.some(item => item.image));
  target.replaceChildren(...items.map(entry => {
    const item = document.createElement('li');
    item.append(typeof entry === 'string' ? entry : entry.text);
    if (entry.image) {
      const image = document.createElement('img');
      image.alt = '';
      image.src = `data:image/png;base64,${entry.image}`;
      item.append(image);
    }
    return item;
  }));
}

function renderSample() {
  const preview = displaySample(locale, selectedSampleFormat());
  get('widget-sample').hidden = !preview.widget;
  get('notification-sample').hidden = !preview.notification;
  get('sample-help').textContent = preview.widget ? t.sampleHelp : t.notifyHelp;
  if (preview.widget) {
    const { title, card, expanded } = preview.widget;
    get('preview-widget-title').textContent = card.title ?? title;
    get('preview-expanded-title').textContent = expanded.title ?? title;
    renderItems(get('preview-items'), card.items);
    renderItems(get('preview-detail-items'), expandedPreviewItems(preview.widget));
  } else {
    get('preview-notification-title').textContent = preview.notification.title;
    get('preview-description').textContent = preview.notification.description;
  }
}

function renderWidgetRefresh() {
  const last = setup?.lastWidgetFetchedAt;
  const hasFetched = Number.isFinite(last);
  get('widget-refresh').hidden = !loaded;
  get('widget-never-fetched').hidden = hasFetched;
  get('widget-refresh-times').hidden = !hasFetched;
  if (!hasFetched) return;
  const format = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const next = last + widgetManifest.data.interval * 1000;
  get('widget-last-refresh').textContent = t.widgetLastRefresh.replace('{time}', format.format(last));
  get('widget-next-refresh').textContent = t.widgetNextRefresh.replace('{time}', format.format(next));
}

function renderNoticeStatus() {
  const status = get('notification-status');
  status.textContent = noticeUnavailable ? t.unavailable : !noticeStatus ? t.loading : t.none;
  if (noticeStatus?.pending && !noticeUnavailable) {
    status.textContent = `${t.pending} · ${noticeStatus.pending.title ?? t.untitled}`;
  }
  const fetched = get('notification-fetched');
  fetched.hidden = noticeUnavailable || !noticeStatus?.lastFetchedAt;
  if (!fetched.hidden) {
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(noticeStatus.lastFetchedAt);
    fetched.textContent = `${t.fetched} · ${date}`;
  }
}

async function loadNoticeStatus() {
  if (!setup?.paired) {
    noticeStatus = undefined;
    noticeUnavailable = false;
    return;
  }
  try {
    const response = await bridgeRequest('GET', '/notifications');
    if (!response.ok) throw new Error();
    noticeStatus = await response.json();
    noticeUnavailable = false;
  } catch {
    noticeUnavailable = true;
  }
}

function randomHex(length) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function message(key, error = false) {
  feedbackKey = key;
  feedbackError = error;
  renderFeedback();
}

function renderFeedback() {
  feedback.textContent = feedbackKey ? t[feedbackKey] : '';
  feedback.toggleAttribute('data-error', feedbackError);
  sampleFeedback.hidden = !sampleStatus;
  sampleFeedback.textContent = sampleStatus ? t[sampleStatus] : '';
}

function render() {
  renderLocale();
  renderSample();
  const paired = Boolean(setup?.paired);
  get('connection-section').hidden = paired || (!loaded && busy);
  state.textContent = !loaded ? t.loading : setup ? t.waiting : t.unpaired;
  connectionHelp.textContent = !loaded ? '' : setup ? t.waitingHelp : t.intro;
  connect.textContent = !loaded ? t.retry : setup ? t.check : t.start;
  connect.hidden = paired;
  for (const button of [connect, rebind, rotate, copy, reveal, sample, refreshStatus]) button.disabled = busy;
  sampleFormat.disabled = busy;
  languageSelect.disabled = busy || !bridge;
  get('details').hidden = paired || !setup;
  get('binding').textContent = paired ? '' : setup?.bindingCode ?? '';
  get('advanced').hidden = !paired;
  if (!paired) get('advanced').open = false;
  get('sample-section').hidden = !paired;
  renderWidgetRefresh();
  get('notification-status-section').hidden = !paired;
  renderNoticeStatus();
  get('credentials').hidden = !paired;
  const nextToken = setup?.writeToken ?? '';
  if (token.value !== nextToken) {
    token.value = nextToken;
    token.type = 'password';
    reveal.setAttribute('aria-pressed', 'false');
    handoff.hidden = true;
    handoff.value = '';
  }
  reveal.textContent = token.type === 'password' ? t.show : t.hide;
  renderFeedback();
  if (showOnGlasses) {
    const text = loaded ? (paired ? t.glassesPaired : t.glassesSetup) : (busy ? t.loading : t.glassesCheck);
    void showOnGlasses(text).catch(error => console.warn('Could not update the glasses display', error));
  }
}

async function save(key, value) {
  if (!await bridge.setLocalStorage(key, value)) throw new Error('saveError');
}

function bridgeRequest(method, suffix, body) {
  const headers = { Authorization: `Bearer ${owner}` };
  if (body) headers['Content-Type'] = 'application/json';
  return fetch(`${BRIDGE_ORIGIN}/v1/setup${suffix}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
}

async function request(method, suffix = '') {
  const response = await bridgeRequest(method, suffix);
  if (method === 'GET' && response.status === 404) return null;
  if (!response.ok) throw new Error('apiError');
  const result = await response.json();
  if (savedBinding !== result.bindingCode) {
    await save(bindingKey, result.bindingCode);
    savedBinding = result.bindingCode;
  }
  return result;
}

async function operation(action) {
  if (busy) return;
  busy = true;
  message(null);
  render();
  try {
    await action();
  } catch (error) {
    message(['saveError', 'noBridge'].includes(error.message) ? error.message : 'apiError', true);
  } finally {
    busy = false;
    render();
  }
}

async function initialize() {
  let timer;
  try {
    bridge = await Promise.race([
      waitForEvenAppBridge(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('noBridge')), 4000); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  showOnGlasses ??= attachGlasses(bridge);
  const [storedOwner, storedBinding, storedLanguage] = await Promise.all([
    bridge.getLocalStorage(ownerKey), bridge.getLocalStorage(bindingKey), bridge.getLocalStorage(languageKey),
  ]);
  owner = storedOwner;
  savedBinding = storedBinding;
  if (validLanguage(storedLanguage)) language = storedLanguage;
  if (owner) render();
  setup = owner ? await request('GET') : null;
  loaded = true;
  render();
  await loadNoticeStatus();
}

connect.addEventListener('click', () => operation(async () => {
  if (!loaded) return initialize();
  if (setup) {
    setup = await request('GET');
    await loadNoticeStatus();
    return;
  }
  if (!owner) {
    const candidate = `wbo_${randomHex(32)}`;
    await save(ownerKey, candidate);
    owner = candidate;
  }
  setup = await request('PUT');
}));
languageSelect.addEventListener('change', () => {
  const selected = languageSelect.value;
  if (!validLanguage(selected)) return;
  void operation(async () => {
    await save(languageKey, selected);
    language = selected;
  });
});
window.addEventListener('languagechange', render);
sampleFormat.addEventListener('change', () => {
  sampleStatus = undefined;
  renderSample();
  renderFeedback();
});
refreshStatus.addEventListener('click', () => operation(async () => {
  setup = await request('GET');
  await loadNoticeStatus();
}));
sample.addEventListener('click', () => operation(async () => {
  if (!setup?.paired) return;
  sampleStatus = undefined;
  renderFeedback();
  const example = selectedSampleFormat();
  if (sampleAttempt?.language !== locale || sampleAttempt?.example !== example) {
    sampleAttempt = { id: randomHex(16), language: locale, example };
  }
  try {
    const response = await bridgeRequest('POST', '/sample', sampleAttempt);
    if (!response.ok) throw new Error();
    sampleAttempt = undefined;
    sampleStatus = 'sampleSent';
    await loadNoticeStatus();
  } catch {
    sampleStatus = 'sampleError';
  }
}));
rebind.addEventListener('click', () => {
  if (confirm(t.rebindConfirm)) void operation(async () => {
    setup = await request('POST', '/rebind');
    sampleAttempt = undefined;
    sampleStatus = undefined;
    await loadNoticeStatus();
  });
});
rotate.addEventListener('click', () => {
  if (confirm(t.rotateConfirm)) void operation(async () => {
    setup = await request('POST', '/rotate');
    message('rotated');
  });
});
reveal.addEventListener('click', () => {
  const visible = token.type === 'password';
  token.type = visible ? 'text' : 'password';
  reveal.textContent = visible ? t.hide : t.show;
  reveal.setAttribute('aria-pressed', String(visible));
});
copy.addEventListener('click', async () => {
  const instructions = [t.promptIntro, t.guideProtocol, t.timing, `${t.guideFull}: ${fullGuideUrl(locale)}`].join('\n\n');
  const details = agentPrompt(BRIDGE_ORIGIN, token.value, instructions);
  try {
    await navigator.clipboard.writeText(details);
    message('copied');
  } catch {
    handoff.value = details;
    handoff.hidden = false;
    handoff.focus();
    handoff.select();
    message('clipboard');
  }
});

render();
void operation(initialize);
