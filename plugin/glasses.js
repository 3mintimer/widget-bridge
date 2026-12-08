import { OsEventTypeList, StartUpPageCreateResult } from '@evenrealities/even_hub_sdk';

const header = {
  containerID: 1,
  containerName: 'bridge-title',
  xPosition: 40,
  yPosition: 60,
  width: 496,
  height: 32,
  content: 'Widget Bridge',
  textColor: 3,
  isEventCapture: 0,
};
const body = {
  containerID: 2,
  containerName: 'bridge-status',
  xPosition: 40,
  yPosition: 112,
  width: 496,
  height: 112,
  isEventCapture: 1,
};

export function attachGlasses(bridge) {
  let previous;
  let pending = Promise.resolve();

  bridge.onEvenHubEvent(event => {
    if (event.sysEvent?.eventType === OsEventTypeList.DOUBLE_CLICK_EVENT) {
      void bridge.shutDownPageContainer(1).catch(error => console.warn('Could not close the glasses page', error));
    }
  });

  return function show(content) {
    pending = pending.catch(() => {}).then(async () => {
      if (content === previous) return;
      if (previous === undefined) {
        const result = await bridge.createStartUpPageContainer({
          containerTotalNum: 2,
          textObject: [header, { ...body, content }],
        });
        if (result !== StartUpPageCreateResult.success) throw new Error(`Glasses page creation failed: ${result}`);
      } else {
        const changed = await bridge.textContainerUpgrade({
          containerID: body.containerID,
          containerName: body.containerName,
          contentOffset: 0,
          contentLength: 0,
          content,
        });
        if (!changed) throw new Error('Glasses text update failed');
      }
      previous = content;
    });
    return pending;
  };
}
