import { call, preview, webMode } from './bridge';
import { icon } from './dom';
import { appUpdates, describeUpdate, type UpdateMode } from './app-updates';

/** Public project links. Opening one is user-initiated; only the update check runs on its own. */
export const PROJECT_LINKS = {
  repository: 'https://github.com/aicodeking/pandacode',
  issues: 'https://github.com/aicodeking/pandacode/issues',
  releases: 'https://github.com/aicodeking/pandacode/releases',
  license: 'https://github.com/aicodeking/pandacode/blob/main/LICENSE',
  /** The browser preview's fallback; the app opens its bundled copy (tauri.conf.json resources). */
  notices: 'https://github.com/aicodeking/pandacode/blob/main/THIRD_PARTY_NOTICES.md',
} as const;

const link = (label: string, url: string) =>
  `<button type="button" class="secondary-button" data-action="open-url" data-url="${url}">${label}${icon('forward')}</button>`;

/** The About group: app version, license, updates from GitHub Releases, and links. */
export function aboutSettingsHtml(): string {
  return `<div class="settings-group settings-about" aria-labelledby="settings-about-heading">
    <div class="setting-row"><div><strong id="settings-about-heading">关于 PandaCode</strong><small class="settings-about-version">版本 …</small></div></div>
    <div class="setting-row"><div><strong>许可证</strong><small>基于 MIT 的开源项目，无需账号，不收集遥测数据。</small></div><div class="settings-row-actions">${link('PandaCode 许可证', PROJECT_LINKS.license)}<button type="button" class="secondary-button" data-about-notices>第三方声明${icon('forward')}</button></div></div>
    <div class="setting-row settings-updates"><div><strong>更新</strong><small class="settings-update-status" aria-live="polite">自动检查 GitHub Releases。</small></div><div class="settings-row-actions"><button type="button" class="secondary-button settings-update-action" hidden></button>${link('发布记录', PROJECT_LINKS.releases)}</div></div>
    <div class="setting-row settings-updates-auto"><div><strong>更新模式</strong><small>自动更新会在 Agent 空闲时重启。「通知我」会先征求确认。</small></div><select class="settings-select" data-update-mode aria-label="更新模式"><option value="automatic">自动</option><option value="notify">通知我</option><option value="off">关闭</option></select></div>
    <div class="setting-row"><div><strong>源代码</strong><small>报告问题并了解开发进展。</small></div><div class="settings-row-actions">${link('GitHub 仓库', PROJECT_LINKS.repository)}${link('问题反馈', PROJECT_LINKS.issues)}</div></div>
  </div>`;
}

/** Reads the bundle version from Tauri; the browser preview has no app bundle. */
async function appVersion(): Promise<string> {
  if (preview) return '预览';
  // A browser tab has no bundle of its own: ask the PandaCode it is connected to.
  if (webMode) return call<string>('app_version');
  return (await import('@tauri-apps/api/app')).getVersion();
}

export function mountAboutSettings(host: HTMLElement): () => void {
  const version = host.querySelector<HTMLElement>('.settings-about-version');
  let disposed = false;
  const cleanupUpdates = mountUpdates(host);
  const notices = host.querySelector<HTMLButtonElement>('[data-about-notices]');
  notices?.addEventListener('click', openNotices);
  if (version) {
    appVersion()
      .then(value => { if (!disposed) version.textContent = `版本 ${value}`; })
      .catch(() => { if (!disposed) version.textContent = '无法获取版本'; });
  }
  return () => { disposed = true; cleanupUpdates(); notices?.removeEventListener('click', openNotices); };
}

/** Opens the notices bundled with the app; the preview (no bundle) opens the GitHub copy. */
function openNotices(): void {
  const online = () => call('open_external_url', { url: PROJECT_LINKS.notices });
  void (preview || webMode ? online() : call('open_third_party_notices').catch(error => {
    console.error('Could not open the bundled third-party notices', error);
    return online();
  })).catch(error => console.error('Could not open the third-party notices', error));
}

/** The Updates rows follow the updater: status, Check now / Install / Restart now, and the mode. */
function mountUpdates(host: HTMLElement): () => void {
  const updates = appUpdates();
  const status = host.querySelector<HTMLElement>('.settings-update-status')!;
  const action = host.querySelector<HTMLButtonElement>('.settings-update-action')!;
  const modeSelect = host.querySelector<HTMLSelectElement>('[data-update-mode]')!;
  if (!updates?.supported) {
    status.textContent = describeUpdate({ kind: 'off' }, 'off');
    host.querySelector<HTMLElement>('.settings-updates-auto')?.remove();
    return () => {};
  }
  const paint = () => {
    const state = updates.state;
    status.textContent = describeUpdate(state, updates.mode, Date.now(), updates.installable);
    modeSelect.value = updates.mode;
    const restartable = updates.installable && (state.kind === 'ready' || state.kind === 'available');
    action.hidden = state.kind === 'downloading' || state.kind === 'installing';
    action.disabled = state.kind === 'checking';
    action.textContent = restartable ? (state.kind === 'ready' ? '立即重启' : '安装') : '立即检查';
  };
  const click = () => { void (updates.installable && (updates.state.kind === 'ready' || updates.state.kind === 'available') ? updates.restart() : updates.check()); };
  const change = () => updates.setMode(modeSelect.value as UpdateMode);
  action.addEventListener('click', click);
  modeSelect.addEventListener('change', change);
  const unsubscribe = updates.subscribe(paint);
  paint();
  return () => { unsubscribe(); action.removeEventListener('click', click); modeSelect.removeEventListener('change', change); };
}
