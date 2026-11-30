/* The updater's decisions, kept free of app imports so they can be tested on their own:
 * how often to check, when a downloaded update may restart PandaCode, and how Settings
 * describes each state. */
export type UpdateState =
  | { kind: 'off' }
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'current'; checkedAt: number }
  | { kind: 'available'; version: string }
  | { kind: 'downloading'; version: string; percent: number | null }
  | { kind: 'ready'; version: string }
  | { kind: 'installing'; version: string }
  | { kind: 'error'; message: string };

/** Automatic installs when idle; Notify checks and asks first; Off checks only on request. */
export type UpdateMode = 'automatic' | 'notify' | 'off';

export const CHECK_EVERY = 6 * 60 * 60 * 1000;
/** A downloaded update installs after this long without input, when no agent is working. */
export const IDLE_BEFORE_RESTART = 2 * 60 * 1000;

/** The saved preference; the old boolean saved 'on'/'off', and unset meant automatic. */
export function parseUpdateMode(saved: string | null): UpdateMode {
  return saved === 'off' || saved === 'notify' ? saved : 'automatic';
}

/** Whether a found update downloads by itself. A copy that can't install in place (a
 * Linux run outside an AppImage) only ever reports it. */
export function downloadsOnItsOwn(mode: UpdateMode, installable: boolean): boolean {
  return mode === 'automatic' && installable;
}

/** Whether a downloaded update may install now: nothing running, and the user stepped away. */
export function readyToRestart(busy: boolean, lastInput: number, now = Date.now()): boolean {
  return !busy && now - lastInput >= IDLE_BEFORE_RESTART;
}

/** Whether a downloaded update restarts PandaCode now: on its own only in Automatic, or once
 * the user clicked Install and restart; never while an agent is working. */
export function restartNow(mode: UpdateMode, approved: boolean, busy: boolean, lastInput: number, now = Date.now()): boolean {
  if (busy) return false;
  return approved || (mode === 'automatic' && readyToRestart(busy, lastInput, now));
}

/** The status-bar prompt for a state: Install and restart for a found update (unless
 * dismissed with Later), Restart to update once downloaded. Null hides it. */
export function updatePrompt(state: UpdateState, installable: boolean, dismissed: string | null): { label: string; title: string; later: boolean } | null {
  switch (state.kind) {
    case 'available':
      if (state.version === dismissed) return null;
      return installable
        ? { label: '安装并重启', title: `PandaCode ${state.version} 已发布。Agent 运行结束后将安装。`, later: true }
        : { label: `${state.version} 可用`, title: `PandaCode ${state.version} 已发布。可前往 GitHub Releases 更新。`, later: true };
    case 'ready': return { label: '重启并更新', title: `PandaCode ${state.version} 已下载。可立即重启，也可等待 Agent 运行结束后自动重启。`, later: false };
    case 'installing': return { label: '重启并更新', title: `正在安装 ${state.version}…`, later: false };
    default: return null;
  }
}

/** The sidebar banner for a state: a title and one detail line, dismissible only while a
 * found update waits (Later). Null hides it. */
export function bannerPrompt(state: UpdateState, installable: boolean, dismissed: string | null): { title: string; detail: string; dismissible: boolean } | null {
  switch (state.kind) {
    case 'available':
      if (state.version === dismissed) return null;
      return { title: '有可用更新', detail: installable ? `PandaCode ${state.version}` : `PandaCode ${state.version} · 查看 GitHub Releases`, dismissible: true };
    case 'downloading': return { title: '正在下载更新', detail: `PandaCode ${state.version}${state.percent === null ? '' : ` · ${state.percent}%`}`, dismissible: false };
    case 'ready': return { title: '重启并更新', detail: `PandaCode ${state.version} 已就绪`, dismissible: false };
    case 'installing': return { title: '正在更新 PandaCode', detail: `正在安装 ${state.version}`, dismissible: false };
    default: return null;
  }
}

/** One line for Settings → About. */
export function describeUpdate(state: UpdateState, mode: UpdateMode, now = Date.now(), installable = true): string {
  switch (state.kind) {
    case 'off': return '请在桌面应用中安装更新。';
    case 'checking': return '正在检查 GitHub Releases…';
    case 'current': { const minutes = Math.round((now - state.checkedAt) / 60_000); return `已是最新版 · ${minutes < 1 ? '刚刚' : minutes < 60 ? `${minutes} 分钟前` : `${Math.round(minutes / 60)} 小时前`}检查`; }
    case 'available': return installable ? `PandaCode ${state.version} 已发布。` : `PandaCode ${state.version} 已发布。请使用对应的安装包或新版 AppImage 更新。`;
    case 'downloading': return `正在下载 ${state.version}${state.percent === null ? '…' : ` · ${state.percent}%`}`;
    case 'ready': return `${state.version} 已就绪。${mode === 'automatic' ? 'Agent 结束运行且应用空闲后，PandaCode 会重启。' : '重启后完成更新。'}`;
    case 'installing': return `正在安装 ${state.version}…`;
    case 'error': return `无法检查更新：${state.message}`;
    default: return mode === 'off' ? '自动更新已关闭。' : '自动检查 GitHub Releases。';
  }
}
