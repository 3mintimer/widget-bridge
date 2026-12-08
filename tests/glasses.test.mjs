import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OsEventTypeList } from '@evenrealities/even_hub_sdk';
import { attachGlasses } from '../plugin/glasses.js';
import { messages } from '../plugin/i18n.js';

test('glasses setup shows at startup and language or pairing updates reuse the same page', async () => {
  const starts = [];
  const upgrades = [];
  const exits = [];
  let dispatch;
  const show = attachGlasses({
    onEvenHubEvent(handler) { dispatch = handler; },
    async createStartUpPageContainer(page) { starts.push(page); return 0; },
    async textContainerUpgrade(update) { upgrades.push(update); return true; },
    async shutDownPageContainer(mode) { exits.push(mode); return true; },
  });
  const initial = messages('en').glassesSetup;
  await Promise.all([show(initial), show(initial), show(messages('ja').glassesSetup), show(messages('ja').glassesPaired)]);
  assert.equal(starts.length, 1);
  assert.equal(starts[0].containerTotalNum, 2);
  const status = starts[0].textObject.find(container => container.isEventCapture === 1);
  assert.equal(status.content, initial);
  assert.equal(upgrades.length, 2);
  assert.deepEqual(upgrades.map(update => update.content), [messages('ja').glassesSetup, messages('ja').glassesPaired]);
  assert.ok(upgrades.every(update => update.containerID === status.containerID && update.containerName === status.containerName));
  dispatch({ sysEvent: { eventType: OsEventTypeList.CLICK_EVENT } });
  dispatch({ sysEvent: { eventType: OsEventTypeList.DOUBLE_CLICK_EVENT } });
  assert.deepEqual(exits, [1]);
});
