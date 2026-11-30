/* Settings → Notifications: when PandaCode may show a system notification (only while another app
 * is in front, unless the focused chime is on), which events count, the macOS sound, and how much
 * of the task a notice may name. Choices are plain localStorage (notifications-model.ts); the
 * banner itself is drawn natively (notifications_show in src-tauri/src/notifications.rs). */
import { readSettings, saveSetting, SOUNDS, SOUND_NONE } from './notifications-model';

export const MASTER_TITLE = 'PandaCode 在后台时显示通知';
export const MASTER_DETAIL = '使用其他应用时，任务请求批准、等待回复、完成或失败会发出系统通知。';
export const FOCUSED_SOUND_TITLE = 'PandaCode 在前台时播放提示音';
export const FOCUSED_SOUND_DETAIL = '仅在请求批准或提问时播放。在 PandaCode 中工作时不会显示横幅。';
export const HIDE_DETAILS_TITLE = '隐藏任务详情';
export const HIDE_DETAILS_DETAIL = '通知只提示 PandaCode 需要你处理，隐藏任务名称。';

const row = (title: string, control: string, detail = '') =>
  `<div class="setting-row"><div><strong>${title}</strong>${detail ? `<small>${detail}</small>` : ''}</div>${control}</div>`;
const switchRow = (id: string, title: string, detail: string, checked: boolean) =>
  row(title, `<input type="checkbox" role="switch" class="settings-switch" id="${id}" aria-label="${title}" ${checked ? 'checked' : ''}>`, detail);

/** The rows and the sound picker, drawn before the stored choices arrive and corrected on mount. */
export function notificationsSettingsHtml(): string {
  const sounds = [SOUND_NONE, ...SOUNDS].map(sound => `<option value="${sound}">${sound === SOUND_NONE ? '无' : sound}</option>`).join('');
  return `<div class="settings-group" id="notifications-settings">
    ${switchRow('notifications-enabled', MASTER_TITLE, MASTER_DETAIL, true)}
    ${switchRow('notifications-approval', '请求批准', '', true)}
    ${switchRow('notifications-input', '等待输入', '', true)}
    ${switchRow('notifications-finished', '任务已完成', '', false)}
    ${switchRow('notifications-failed', '任务失败', '', false)}
    ${switchRow('notifications-sound-focused', FOCUSED_SOUND_TITLE, FOCUSED_SOUND_DETAIL, false)}
    ${row('声音', `<select id="notifications-sound" class="settings-select" aria-label="声音">${sounds}</select>`, '通知使用的 macOS 系统音效。')}
    ${switchRow('notifications-hide-details', HIDE_DETAILS_TITLE, HIDE_DETAILS_DETAIL, false)}
  </div>`;
}

/** Wires the rows to the stored settings; a flip saves at once and survives the reload of this page. */
export function mountNotificationsSettings(host: HTMLElement): () => void {
  const saved = readSettings(localStorage);
  const switches: { id: string; key: 'enabled' | 'approval' | 'input' | 'finished' | 'failed' | 'soundWhenFocused' | 'hideDetails' }[] = [
    { id: 'notifications-enabled', key: 'enabled' },
    { id: 'notifications-approval', key: 'approval' },
    { id: 'notifications-input', key: 'input' },
    { id: 'notifications-finished', key: 'finished' },
    { id: 'notifications-failed', key: 'failed' },
    { id: 'notifications-sound-focused', key: 'soundWhenFocused' },
    { id: 'notifications-hide-details', key: 'hideDetails' },
  ];
  for (const { id, key } of switches) {
    const input = host.querySelector<HTMLInputElement>(`#${id}`);
    if (input) input.checked = saved[key];
  }
  const sound = host.querySelector<HTMLSelectElement>('#notifications-sound');
  if (sound) sound.value = saved.sound;
  const change = (event: Event) => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      const match = switches.find(item => item.id === target.id);
      if (match) saveSetting(localStorage, match.key, target.checked);
    }
    if (target instanceof HTMLSelectElement && target.id === 'notifications-sound') saveSetting(localStorage, 'sound', target.value);
  };
  host.addEventListener('change', change);
  return () => host.removeEventListener('change', change);
}
