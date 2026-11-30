import './settings.css';
import { mountSkillManager } from './skill-manager';
import type { SkillManagerHost } from './skill-manager-model';
import { mountProviderReadiness } from './provider-readiness';
import { escape, icon } from './dom';
import { infoMark } from './tooltip';
import { providerLogo } from './provider-logos';
import { uiSizeControls } from './ui-size';
import { mountReadingWidthControl, readingWidthControl } from './reading-width';
import { setSolidSurfacesEnabled, solidSurfacesEnabled } from './solid-surfaces';
import type { Project, Provider, ProviderId } from './types';
import { mountOverlaySettings } from './overlay-settings';
import { mountVoiceSettings } from './voice-settings';
import { mountSupportDetails } from './support-settings';
import { aboutSettingsHtml, mountAboutSettings } from './about-settings';
import { mountResourceUsage, resourceUsageHtml } from './resource-usage-settings';
import { mountModelRouting } from './model-routing';
import { mountAgentTeams, type AgentTeamsOptions } from './agent-teams';
import { mountCloudSettings, type CloudSettingsHost } from './cloud-settings';
import { mountSkillsLibrary, type SkillsLibraryHost } from './skills-library';
import { call, subscribe, webMode } from './bridge';
import { settleIn, trackSegment } from './motion';
import { mount as mountCapabilities } from './capabilities-panel';
import { mountRemoteSettings } from './remote-settings';
import { mountWebServerSettings, type WebServerHost } from './web-server-settings';
import { mountSchedulesSettings } from './schedules-settings';
import { appUpdates } from './app-updates';
import type { RemoteHost } from './remote-types';
import type { AgentsDockPreferences } from './agents-dock';
import { SECTIONS, type SettingsPage, type SettingsSection } from './settings-sections';
import { mountRecommended } from './recommended-settings';
import { enabled as turnChecksEnabled } from './turn-checks';
import { crashRestartSettingsHtml, mountCrashRestartSettings, type KeepDrafts } from './crash-restart-settings';
import { setStillSkyEnabled, stillSkyEnabled } from './sky-window';
import { mountNotificationsSettings, notificationsSettingsHtml } from './notifications-settings';

/** Panels that live elsewhere and are embedded here: each mounts into a host and returns its cleanup. */
type Embed = (host: HTMLElement) => Promise<() => void>;

export type { SettingsSection };

interface SettingsOptions {
  providers: Provider[];
  defaultProvider: ProviderId;
  defaultModel: string;
  activityExpanded: boolean;
  compact: boolean;
  wallpapers: boolean;
  theme: 'light' | 'dark';
  preview: boolean;
  /** Runs the checkout's fast check after a clean turn and queues one repair on failure. */
  turnChecks: boolean;
  section?: SettingsSection;
  discover(): Promise<Provider[]>;
  /** True while this harness's version is still being probed: installed with no version, it says "Checking…". */
  versionPending?(id: Provider['id']): boolean;
  /** True until the real harness list has answered: rows are the last launch's, so none is called missing yet. */
  listPending?(): boolean;
  /** Mounts the optional GitHub row; returns its cleanup. */
  github?(host: HTMLElement): () => void;
  /** Projects listed under General; remove() rejects with the native refusal text. */
  projects?: { list(): Project[]; remove(id: string): Promise<void> };
  /** Named agent teams and the classic Team setup switch. */
  teams?: Omit<AgentTeamsOptions, 'providers'>;
  /** Settings → Schedules: an optional editor intent, and how a row opens its thread. */
  schedules?: { intent?: { newForSession?: string; editScheduleId?: string }; openThread(sessionId: string): void };
  /** Cloud sandbox connections (Daytona, Cloudflare, AWS). */
  cloud?: CloudSettingsHost;
  /** Skills library and rules registry. */
  skills?: SkillsLibraryHost & Pick<SkillManagerHost, 'activeProject'>;
  /** PandaCode Connect: sign-in, remote control and devices. */
  remote?: RemoteHost;
  embed: { colors: Embed; wallpapers: Embed; providerConnections: Embed; openCodeModels: Embed; harnessPrivacy: Embed };
  /** Settings › General › Crash recovery: removes the saved composer drafts. */
  clearDrafts?(): void;
  /** Settings › General › Crash recovery: Keep unsent drafts. */
  keepDrafts?: KeepDrafts;
  /** Leaves Settings for the workspace. */
  close(): void;
}
export interface SettingsView {
  show(section: SettingsSection): void;
  /** Agents rows follow a changed harness list (versions reported later) in place: open rows stay open. */
  providersChanged(providers: Provider[]): void;
  dispose(): void;
}

const sectionOf = (page: SettingsPage) => SECTIONS.find(section => section.pages.some(item => item.id === page))!;

/** Key-based plans that run through Claude Code; they are set up under Providers, not listed as agents. */
const PLANS = new Set<ProviderId>(['glm', 'mimo', 'alibaba']);

/** A row: title, its control, then the info mark named after it (after the control in Tab order); the help's
 * text stays in the DOM for screen readers. */
const settingRow = (title: string, control: string, detail = '') =>
  `<div class="setting-row"><div><strong>${title}</strong>${detail ? `<span class="sr-only">${detail}</span>` : ''}</div>${control}${detail ? infoMark(detail, `${title}的说明`) : ''}</div>`;
const switchRow = (id: string, title: string, detail: string, checked: boolean) =>
  settingRow(title, `<input type="checkbox" class="settings-switch" id="${id}" aria-label="${title}" ${checked ? 'checked' : ''}>`, detail);
/** A closed fold; what it holds mounts the first time it opens. */
const fold = (title: string, body: string) => `<details class="settings-fold"><summary><h3>${title}</h3>${icon('chevron')}</summary>${body}</details>`;

function mountAgentsDockSettings(host: HTMLElement): () => void {
  let disposed = false;
  let preferences: AgentsDockPreferences = { enabled: false, keepOnScreen: true, pinned: false };
  let error = '';
  let unsubscribe: (() => void) | undefined;
  // Disabling a focused switch while saving blurs it, so the change handler remembers it.
  let refocus = '';
  // The rows last drawn: a preferences load that changes nothing keeps them, so they are never
  // swapped out from under a reader (or a test measuring them) right after the tab opens.
  let drawn = '';
  const draw = () => {
    if (disposed) return;
    const active = document.activeElement;
    const focused = refocus || (active instanceof HTMLElement && host.contains(active) ? active.id : '');
    refocus = '';
    const markup = `<div class="settings-group">${switchRow('agents-dock-enabled', '运行中 Agent 小组件', '从窗口右上角查看运行中的 Agent。关闭此项也会关闭已置顶的小组件。', preferences.enabled)}${preferences.enabled ? switchRow('agents-dock-keep-on-screen', '将置顶小组件留在屏幕内', '展开浮动小组件时保持在当前屏幕内。', preferences.keepOnScreen) : ''}${error ? `<small class="settings-embed-error" role="alert">${escape(error)}</small>` : ''}</div>`;
    if (markup === drawn) return;
    drawn = markup;
    host.innerHTML = markup;
    if (focused) host.querySelector<HTMLElement>(`#${focused}`)?.focus({ preventScroll: true });
  };
  const change = async (event: Event) => {
    const target = event.target instanceof HTMLInputElement ? event.target : null;
    if (!target || !['agents-dock-enabled', 'agents-dock-keep-on-screen'].includes(target.id)) return;
    const next = {
      enabled: target.id === 'agents-dock-enabled' ? target.checked : preferences.enabled,
      keepOnScreen: target.id === 'agents-dock-keep-on-screen' ? target.checked : preferences.keepOnScreen,
    };
    refocus = target.id;
    // The switches are disabled in place while saving, so the next draw must replace them.
    drawn = '';
    host.querySelectorAll<HTMLInputElement>('.settings-switch').forEach(input => { input.disabled = true; });
    try {
      preferences = { ...preferences, ...await call<AgentsDockPreferences>('agents_dock_save_preferences', next) };
      error = '';
    } catch (failure) {
      error = failure instanceof Error ? failure.message : String(failure);
    }
    draw();
  };
  host.addEventListener('change', change);
  void call<AgentsDockPreferences>('agents_dock_preferences').then(value => {
    if (!disposed) { preferences = { ...preferences, ...value }; draw(); }
  }).catch(() => undefined);
  const subscribeDockEvent = subscribe as unknown as <T>(name: string, callback: (event: T) => void) => Promise<() => void>;
  void subscribeDockEvent<Partial<AgentsDockPreferences>>('agents-dock-preferences-changed', value => {
    if (!disposed) { preferences = { ...preferences, ...value }; draw(); }
  }).then(cleanup => { if (disposed) cleanup(); else unsubscribe = cleanup; }).catch(() => undefined);
  draw();
  return () => {
    disposed = true;
    unsubscribe?.();
    host.removeEventListener('change', change);
    host.replaceChildren();
  };
}

function sectionHtml(id: SettingsPage, options: SettingsOptions): string {
  const defaultName = options.providers.find(provider => provider.id === options.defaultProvider)?.name ?? options.defaultProvider;
  switch (id) {
    case 'recommended': return '<div id="recommended-settings"></div>';
    case 'voice': return '<div id="voice-settings"></div>';
    case 'general': return `<div class="settings-group">${uiSizeControls()}${switchRow('compact-mode', '紧凑对话', '', options.compact)}${switchRow('expand-tool-activity', '展开工具活动', '', options.activityExpanded)}</div>
      <h3 class="settings-heading">快速启动器</h3><div id="launcher-settings"></div><h3 class="settings-heading">运行中 Agent 小组件</h3><div id="agents-dock-settings"></div><h3 class="settings-heading">崩溃恢复</h3>${crashRestartSettingsHtml()}${options.projects ? '<h3 class="settings-heading">项目</h3><div id="projects-settings" class="settings-group"></div>' : ''}`;
    case 'notifications': return notificationsSettingsHtml();
    case 'appearance': return `<div class="settings-group">
        ${settingRow('主题', `<button type="button" class="secondary-button" data-action="toggle-theme">${icon(options.theme === 'dark' ? 'sun' : 'moon')}切到${options.theme === 'dark' ? '浅色' : '深色'}</button>`, '导入的 VS Code 主题使用自己的配色。')}
        ${switchRow('solid-surfaces', '不透明界面', '隐藏动态天空和壁纸，使用不透明的菜单和面板。', solidSurfacesEnabled())}
        ${switchRow('daily-wallpapers', '壁纸', '关闭后，对话背景显示随时间变化的天空。', options.wallpapers)}
        ${switchRow('still-sky', '静态天空', '将天空固定为静态画面，停用云朵和指针动画。', stillSkyEnabled())}
        ${settingRow('阅读宽度', readingWidthControl(), '舒适宽度使对话每行约为 100 个字符。宽版适合显示更多代码和表格。')}
      </div>
      <h3 class="settings-heading">颜色</h3><div class="settings-embed settings-colors" data-embed="colors"></div>
      <div class="settings-wallpapers" ${options.wallpapers ? '' : 'hidden'}><h3 class="settings-heading">壁纸</h3><div class="settings-embed" data-embed="wallpapers"></div></div>`;
    case 'agents': return `<div class="settings-group">
        <div class="setting-row settings-default-row"><div><strong>默认 Agent</strong></div><button type="button" id="default-provider" class="settings-select" data-action="default-provider" aria-label="新建任务的默认 Agent" aria-haspopup="dialog" aria-expanded="false">${providerLogo(options.defaultProvider)}<span>${escape(defaultName)}</span>${icon('down')}</button></div>
        <div class="setting-row settings-default-row"><div><strong>默认模型</strong></div><button type="button" id="default-model" class="settings-select" data-action="default-model" aria-label="新建任务的默认模型" aria-haspopup="dialog" aria-expanded="false"><span>${escape(options.defaultModel)}</span>${icon('down')}</button></div>
        <div class="setting-row"><div><strong>Agent 更新</strong></div><button type="button" class="secondary-button" data-action="agent-updates" aria-haspopup="dialog">检查更新</button></div>
        ${switchRow('turn-checks', '每轮结束后检查项目', '每轮结束后，在你的命令行环境中运行项目自己的测试或检查。失败时排队尝试修复一次。', options.turnChecks)}
      </div>
      <div class="settings-heading settings-agents-heading"><h3>已安装 Agent</h3><button type="button" class="settings-refresh" aria-label="刷新 Agent" title="刷新 Agent">${icon('refresh')}</button></div>
      <div class="settings-provider-status" role="status" hidden></div>
      <div class="provider-diagnostics settings-group"></div>
      ${options.preview ? '<p class="settings-preview-note">浏览器预览 · Agent 可用性为示例数据。</p>' : ''}
      ${fold('高级', '<h3 class="settings-heading">隐私</h3><div class="settings-embed" data-embed="harnessPrivacy"></div><h3 class="settings-heading">OpenCode 模型</h3><div class="settings-embed" data-embed="openCodeModels"></div>')}`;
    case 'providers': return '<div class="settings-embed" data-embed="providerConnections"></div>';
    case 'teams': return '<div id="agent-teams-settings"></div>';
    case 'routing': return '<div id="model-routing-settings"></div>';
    case 'tools': return `<div class="settings-group">
        <div class="setting-row"><div><strong>工具与集成</strong></div><button type="button" class="secondary-button" data-action="agent-integrations">管理</button></div>
        ${settingRow('Jev', '<button type="button" class="secondary-button" data-action="jev-settings">设置 Jev</button>', '用于浏览器测试和决策协助的可选扩展。')}
      </div>
      ${fold('功能与缓存', '<div id="capabilities-settings"></div>')}`;
    case 'schedules': return '<div id="schedules-settings"></div>';
    case 'skills': return '<div id="skill-manager"></div>';
    case 'rules': return '<div id="skills-library"></div>';
    case 'cloud': return '<div id="cloud-settings"></div>';
    case 'remote': return '<div id="remote-settings"></div><h3 class="settings-heading">Web 访问</h3><div id="web-server-settings"></div><p class="web-server-notice" role="status" aria-live="polite"></p><p class="web-server-notice web-server-notice-error" role="alert"></p>';
    case 'github': return '<div id="github-settings"></div>';
    case 'about': return `${aboutSettingsHtml()}${resourceUsageHtml()}
      <div class="settings-group settings-support"><div class="setting-row"><div><strong>帮助与支持</strong></div><button type="button" class="secondary-button" data-action="support">打开问题列表${icon('forward')}</button></div><details class="support-details"><summary>支持所需的应用信息${icon('chevron')}</summary><p>这里仅显示应用版本、平台和架构，不会自动发送。</p><textarea aria-label="支持所需的应用信息" rows="3" readonly spellcheck="false"></textarea><div class="support-details-actions"><button type="button" class="secondary-button support-copy" disabled>${icon('copy')}复制应用信息</button><button type="button" class="secondary-button support-retry" hidden>重试</button></div><p role="status" aria-live="polite"></p></details></div>`;
  }
}

/** Settings as a full page: groups on the left, the chosen group's settings on the right. */
export function mountSettings(host: HTMLElement, options: SettingsOptions): SettingsView {
  host.classList.add('settings-page-root');
  host.innerHTML = `<nav class="settings-nav" aria-label="设置分类">
      <div class="settings-nav-head" data-tauri-drag-region><button type="button" class="settings-back" data-settings-close aria-label="返回工作区" title="返回 (Esc)">${icon('back')}<span>返回</span></button></div>
      <h1 class="settings-nav-title" data-tauri-drag-region>设置</h1>
      <div class="settings-nav-list" role="tablist" aria-orientation="vertical" aria-label="设置">${SECTIONS.map(section => `<button type="button" role="tab" id="settings-tab-${section.id}" data-section="${section.id}" title="${section.label}" aria-controls="settings-panel-${section.id}" aria-selected="false" tabindex="-1">${icon(section.icon)}<span>${section.label}</span></button>`).join('')}</div>
    </nav>
    <div class="settings-content">${SECTIONS.filter(section => section.pages.length > 1).map(section => `<div class="settings-subnav" data-section-pages="${section.id}" data-tauri-drag-region hidden><div class="ds-seg" role="tablist" aria-label="${section.label}">${section.pages.map(page => `<button type="button" role="tab" id="settings-subtab-${page.id}" data-section="${page.id}" aria-controls="settings-panel-${page.id}" aria-selected="false" tabindex="-1">${page.label}</button>`).join('')}</div></div>`).join('')}${SECTIONS.flatMap(section => section.pages.map(page => {
      const paged = section.pages.length > 1;
      return `<section class="settings-panel${paged ? ' settings-panel-paged' : ''}" id="settings-panel-${page.id}" role="tabpanel" aria-labelledby="${paged ? `settings-subtab-${page.id}` : `settings-tab-${section.id}`}" hidden><header class="settings-panel-head" data-tauri-drag-region><h2${paged ? ' class="sr-only"' : ''}>${page.label}</h2></header><div class="settings-panel-body">${sectionHtml(page.id, options)}</div></section>`;
    })).join('')}</div>`;
  const tabs = [...host.querySelectorAll<HTMLButtonElement>('.settings-nav-list>[role="tab"]')];
  const subnavs = [...host.querySelectorAll<HTMLElement>('.settings-subnav')];
  const pageTabs = subnavs.flatMap(subnav => [...subnav.querySelectorAll<HTMLButtonElement>('[role="tab"]')]);
  const panels = new Map(SECTIONS.flatMap(section => section.pages).map(page => [page.id, host.querySelector<HTMLElement>(`#settings-panel-${page.id}`)!]));
  const cleanups: (() => void)[] = [];
  const mounted = new Set<SettingsPage>();
  let disposed = false;

  const list = host.querySelector<HTMLElement>('.provider-diagnostics')!;
  const refreshButton = host.querySelector<HTMLButtonElement>('.settings-refresh')!;
  const status = host.querySelector<HTMLElement>('.settings-provider-status')!;
  let pending = false, discovered = false;
  const readinessCleanup: (() => void)[] = [];
  const live = () => !disposed && host.isConnected && !host.hidden;

  let providersNow = options.providers;
  function updateProviders(all: Provider[]): void {
    providersNow = all;
    const providers = all.filter(provider => !PLANS.has(provider.id));
    const rows = new Map(Array.from(list.querySelectorAll<HTMLDetailsElement>('details')).map(row => [row.dataset.provider!, row]));
    for (const [index, provider] of providers.entries()) {
      let row = rows.get(provider.id);
      if (!row) {
        row = document.createElement('details');
        row.className = 'provider-diagnostic'; row.dataset.provider = provider.id;
        row.innerHTML = `<summary aria-label="${escape(provider.name)} 详情"><span class="provider-avatar ${provider.id}">${providerLogo(provider.id)}</span><strong></strong><span class="provider-availability"><span class="status-dot"></span><span class="settings-installed"></span></span>${icon('chevron')}</summary><div class="settings-provider-details"><span>版本</span><span class="settings-provider-version"></span><span>位置</span><code></code></div>`;
      }
      if (provider.id === 'antigravity' && !row.querySelector('.provider-readiness')) {
        const check = document.createElement('div');
        row.append(check); readinessCleanup.push(mountProviderReadiness(check));
      }
      row.querySelector('strong')!.textContent = provider.name;
      row.querySelector('summary')!.setAttribute('aria-label', `${provider.name} 详情，${provider.installed ? 'Installed' : 'Not installed'}`);
      row.querySelector('.provider-availability')!.classList.toggle('available', provider.installed);
      // `providers.rs` reports "ACP" only for the standalone server binary; an `agy` CLI that
      // answers no version reports "", so it reads as any other installed agent.
      const antigravityAcpOnly = provider.id === 'antigravity' && provider.version.trim() === 'ACP';
      row.querySelector('.settings-installed')!.textContent = provider.installed ? (antigravityAcpOnly ? '已安装 ACP' : '已安装') : '未安装';
      // The last launch's installed harness, before the real list answers: pending, never "Install the agent".
      const listing = provider.installed && !provider.path && Boolean(options.listPending?.());
      const version = row.querySelector('.settings-provider-version')!;
      const versionText = provider.version || (provider.installed && (listing || options.versionPending?.(provider.id)) ? 'Checking…' : 'Not reported');
      if (version.textContent !== versionText) version.textContent = versionText;
      const location = row.querySelector('code')!, locationText = provider.path || (listing ? 'Checking…' : 'Install the agent, then refresh.');
      if (location.textContent !== locationText) location.textContent = locationText;
      if (list.children[index] !== row) list.insertBefore(row, list.children[index] ?? null);
      rows.delete(provider.id);
    }
    rows.forEach(row => row.remove());
  }
  async function refresh(): Promise<void> {
    if (!live() || pending) return;
    pending = true; refreshButton.disabled = true;
    status.hidden = false; status.textContent = '正在检查 Agent…';
    try {
      const providers = await options.discover();
      if (!live()) return;
      updateProviders(providers);
      mountRouting();
      discovered = true;
      status.textContent = ''; status.hidden = true;
    } catch {
      if (!live()) return;
      status.textContent = '无法检查 Agent，请刷新重试。';
    } finally { pending = false; if (live()) refreshButton.disabled = false; }
  }

  /** Projects: each row removes its project after an inline confirmation; the folder stays on disk. */
  function mountProjects(slot: HTMLElement, projects: NonNullable<SettingsOptions['projects']>): () => void {
    let confirming = '', error = '';
    const draw = () => {
      const rows = projects.list();
      slot.innerHTML = rows.length ? rows.map(project => confirming === project.id
        ? `<div class="setting-row project-row" data-project="${escape(project.id)}"><div><strong>移除 ${escape(project.name)}？</strong><small>这会从 PandaCode 中移除相关任务。磁盘上的文件夹会保留。</small>${error ? `<small class="settings-embed-error" role="alert">${escape(error)}</small>` : ''}</div><div class="project-row-actions"><button type="button" class="secondary-button" data-project-cancel>取消</button><button type="button" class="secondary-button" data-project-confirm>移除项目</button></div></div>`
        : `<div class="setting-row project-row" data-project="${escape(project.id)}"><div><strong>${escape(project.name)}</strong><small class="project-path">${escape(project.path)}</small></div><button type="button" class="secondary-button" data-project-remove aria-label="移除 ${escape(project.name)}">移除</button></div>`).join('')
        : '<div class="setting-row"><div><small>暂无项目。</small></div></div>';
    };
    const onClick = async (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const id = target?.closest<HTMLElement>('[data-project]')?.dataset.project;
      if (!target || !id) return;
      if (target.closest('[data-project-remove]')) { confirming = id; error = ''; draw(); }
      else if (target.closest('[data-project-cancel]')) { confirming = ''; error = ''; draw(); }
      else if (target.closest('[data-project-confirm]')) {
        const button = target.closest<HTMLButtonElement>('button')!;
        button.disabled = true;
        try { await projects.remove(id); confirming = ''; error = ''; }
        catch (failure) { error = failure instanceof Error ? failure.message : String(failure); }
        if (live()) draw();
      }
    };
    slot.addEventListener('click', onClick); draw();
    return () => slot.removeEventListener('click', onClick);
  }

  /** Each answer is local, and one that fails leaves its row without a status. */
  const askRecommended = async () => {
    const read = <T>(command: string, pick: (value: T) => boolean | undefined): Promise<boolean | null> => call<T>(command).then(value => pick(value) ?? null, () => null);
    const [telemetryOff, routingOn, connectSignedIn] = await Promise.all([
      read<{ off: boolean }>('harness_privacy', value => value.off),
      read<{ enabled: boolean }>('model_routing_status', value => value.enabled),
      read<{ signedIn: boolean }>('remote_status', value => value.signedIn),
    ]);
    return { telemetryOff, routingOn, connectSignedIn };
  };
  const knownRecommended = () => {
    const updates = appUpdates();
    return {
      agentInstalled: providersNow.some(provider => provider.installed && !PLANS.has(provider.id)),
      updateMode: updates?.supported ? updates.mode : null,
      telemetryOff: null, routingOn: null, connectSignedIn: null,
      turnChecks: turnChecksEnabled(),
    };
  };
  let recommended: ReturnType<typeof mountRecommended> | undefined;
  let routing: ReturnType<typeof mountModelRouting> | undefined;
  let teamsCleanup: (() => void) | undefined;
  let teamsKey = '';
  const providerRosterKey = (all: Provider[]) => options.listPending?.()
    ? 'pending'
    : `ready:${all.map(p => `${p.id}:${p.installed ? 1 : 0}:${p.name}`).join('\n')}`;

  function mountRouting(): void {
    if (!options.teams || !mounted.has('routing')) return;
    const slot = panels.get('routing')!.querySelector<HTMLElement>('#model-routing-settings')!;
    if (options.listPending?.()) {
      if (!routing) slot.innerHTML = '<p class="dialog-loading">加载中…</p>';
      return;
    }
    if (routing) routing.refresh(providersNow);
    else routing = mountModelRouting(slot, { ...options.teams, providers: providersNow });
  }

  function mountTeams(): void {
    if (!options.teams || !mounted.has('teams')) return;
    const slot = panels.get('teams')!.querySelector<HTMLElement>('#agent-teams-settings')!;
    const key = providerRosterKey(providersNow);
    if (key === 'pending') {
      if (!teamsCleanup) slot.innerHTML = '<p class="dialog-loading">加载中…</p>';
      return;
    }
    if (teamsCleanup && teamsKey === key) return;
    // Keep an open team edit form intact until the editor closes or the tab is revisited.
    if (teamsCleanup && slot.querySelector('.agent-team-editor:not([hidden])')) return;
    teamsCleanup?.();
    teamsCleanup = mountAgentTeams(slot, { ...options.teams, providers: providersNow });
    teamsKey = key;
  }

  /** A group's live parts mount the first time it opens, and stay mounted while Settings is open. */
  function mountSection(id: SettingsPage): void {
    if (mounted.has(id)) return;
    mounted.add(id);
    const panel = panels.get(id)!;
    if (id === 'recommended') {
      recommended = mountRecommended(panel.querySelector<HTMLElement>('#recommended-settings')!, knownRecommended, askRecommended);
      cleanups.push(() => recommended?.dispose());
    }
    // In a browser tab the microphone would be this device's, not the PandaCode machine's: say so instead of failing voice_* calls.
    if (id === 'voice' && webMode) panel.querySelector<HTMLElement>('#voice-settings')!.innerHTML = '<div class="settings-group"><div class="setting-row"><div><strong>语音输入</strong><small>语音听写使用运行 PandaCode 的电脑麦克风，仅在桌面应用中可用。</small></div></div></div>';
    else if (id === 'voice') cleanups.push(mountVoiceSettings(panel.querySelector<HTMLElement>('#voice-settings')!));
    if (id === 'appearance') {
      const stillSky = panel.querySelector<HTMLInputElement>('#still-sky')!;
      const row = stillSky.closest<HTMLElement>('.setting-row')!;
      const wallpapers = panel.querySelector<HTMLElement>('.settings-wallpapers')!;
      const syncVisibility = () => { row.hidden = !wallpapers.hidden; };
      const observer = new MutationObserver(syncVisibility);
      observer.observe(wallpapers, { attributes: true, attributeFilter: ['hidden'] });
      syncVisibility();
      cleanups.push(() => observer.disconnect());
      stillSky.addEventListener('change', () => setStillSkyEnabled(stillSky.checked));
      const solidSurfaces = panel.querySelector<HTMLInputElement>('#solid-surfaces')!;
      solidSurfaces.addEventListener('change', () => setSolidSurfacesEnabled(solidSurfaces.checked));
      cleanups.push(mountReadingWidthControl(panel));
    }
    if (id === 'general') {
      // The global shortcut belongs to the desktop app; a browser tab would only show preview data.
      if (webMode) panel.querySelector<HTMLElement>('#launcher-settings')!.innerHTML = '<div class="settings-group"><div class="setting-row"><div><strong>快速启动器</strong><small>全局快速启动快捷键仅在桌面应用中可用。</small></div></div></div>';
      else cleanups.push(mountOverlaySettings(panel.querySelector<HTMLElement>('#launcher-settings')!));
      cleanups.push(mountAgentsDockSettings(panel.querySelector<HTMLElement>('#agents-dock-settings')!));
      cleanups.push(mountCrashRestartSettings(panel.querySelector<HTMLElement>('#crash-restart-settings')!, options.clearDrafts, options.keepDrafts));
    }
    if (id === 'notifications') cleanups.push(mountNotificationsSettings(panel.querySelector<HTMLElement>('#notifications-settings')!));
    if (id === 'remote' && options.remote) cleanups.push(mountRemoteSettings(panel.querySelector<HTMLElement>('#remote-settings')!, options.remote));
    if (id === 'remote') {
      // Without the app's notifier: confirmations go to a polite status that clears itself; errors to an
      // alert that stays until the next notice or until Settings closes.
      const notice = panel.querySelector<HTMLElement>('.web-server-notice[role="status"]');
      const alertNotice = panel.querySelector<HTMLElement>('.web-server-notice[role="alert"]');
      let noticeTimer: number | undefined;
      const clearNotices = () => { window.clearTimeout(noticeTimer); if (notice) notice.textContent = ''; if (alertNotice) alertNotice.textContent = ''; };
      const inlineNotify = (text: string) => { clearNotices(); if (!notice) return; notice.textContent = text; noticeTimer = window.setTimeout(() => { notice.textContent = ''; }, 4000); };
      // The danger tone goes on a leading icon; the message stays a text node in normal ink (never parsed as HTML).
      const inlineError = (text: string) => {
        clearNotices();
        if (!alertNotice) return;
        const mark = document.createElement('span');
        mark.className = 'web-server-notice-icon'; mark.dataset.stateTone = 'danger'; mark.setAttribute('aria-hidden', 'true');
        mark.innerHTML = icon('alert');
        alertNotice.replaceChildren(mark, document.createTextNode(text));
      };
      cleanups.push(clearNotices);
      const webHost: WebServerHost = options.remote ?? { call, listen: (_name, cb) => subscribe('web-server-changed', cb), notify: inlineNotify, notifyError: inlineError, openUrl: url => call('open_external_url', { url }) };
      cleanups.push(mountWebServerSettings(panel.querySelector<HTMLElement>('#web-server-settings')!, webHost));
    }
    if (id === 'general' && options.projects) cleanups.push(mountProjects(panel.querySelector<HTMLElement>('#projects-settings')!, options.projects));
    if (id === 'github' && options.github) cleanups.push(options.github(panel.querySelector<HTMLElement>('#github-settings')!));
    if (id === 'routing' && options.teams) mountRouting();
    if (id === 'teams' && options.teams) mountTeams();
    if (id === 'schedules') cleanups.push(mountSchedulesSettings(panel.querySelector<HTMLElement>('#schedules-settings')!, options.schedules ?? { openThread: () => {} }));
    if (id === 'tools') {
      const slot = panel.querySelector<HTMLElement>('#capabilities-settings')!;
      slot.closest('details')!.addEventListener('toggle', () => cleanups.push(mountCapabilities(slot, call)), { once: true });
    }
    if (id === 'skills' && options.skills) cleanups.push(mountSkillManager(panel.querySelector<HTMLElement>('#skill-manager')!, options.skills));
    if (id === 'rules' && options.skills) cleanups.push(mountSkillsLibrary(panel.querySelector<HTMLElement>('#skills-library')!, options.skills));
    if (id === 'cloud' && options.cloud) cleanups.push(mountCloudSettings(panel.querySelector<HTMLElement>('#cloud-settings')!, options.cloud));
    if (id === 'about') {
      cleanups.push(mountSupportDetails(panel.querySelector<HTMLDetailsElement>('.support-details')!));
      cleanups.push(mountAboutSettings(panel.querySelector<HTMLElement>('.settings-about')!));
      cleanups.push(mountResourceUsage(panel.querySelector<HTMLElement>('.settings-resources')!));
    }
    if (id === 'agents' && !discovered) void refresh();
    for (const slot of panel.querySelectorAll<HTMLElement>('[data-embed]')) {
      const mount = () => {
        const embed = options.embed[slot.dataset.embed as keyof SettingsOptions['embed']];
        slot.innerHTML = '<p class="dialog-loading">加载中…</p>';
        embed(slot).then(cleanup => { if (disposed) cleanup(); else cleanups.push(cleanup); })
          .catch(() => { if (!disposed) slot.innerHTML = '<p class="settings-embed-error" role="alert">无法加载此设置页。请关闭设置后重试。</p>'; });
      };
      const closed = slot.closest<HTMLDetailsElement>('details.settings-fold');
      if (closed) closed.addEventListener('toggle', mount, { once: true }); else mount();
    }
  }

  let shown: SettingsPage | undefined;
  function show(id: SettingsSection, focus = false): void {
    if (disposed) return;
    const page = id === 'connections' ? 'cloud' : id, section = sectionOf(page);
    tabs.forEach(tab => {
      const on = tab.dataset.section === section.id;
      tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1;
      if (on) tab.setAttribute('aria-controls', `settings-panel-${page}`);
    });
    pageTabs.forEach(tab => { const on = tab.dataset.section === page; tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1; });
    subnavs.forEach(subnav => { subnav.hidden = subnav.dataset.sectionPages !== section.id; });
    panels.forEach((panel, key) => { panel.hidden = key !== page; });
    if (page === 'recommended' && mounted.has(page)) recommended?.refresh();
    if (page === 'teams' && mounted.has(page)) mountTeams();
    mountSection(page);
    const selected = pageTabs.find(tab => tab.dataset.section === page);
    if (selected) trackSegment(selected.parentElement!, selected);
    const content = host.querySelector<HTMLElement>('.settings-content')!;
    content.scrollTop = 0;
    // The first section settles with the page (main.ts); a change settles here, opacity only.
    if (shown && shown !== page) settleIn(content, 0);
    shown = page;
    if (focus) (selected && section.pages[0].id !== page ? selected : tabs.find(tab => tab.dataset.section === section.id))?.focus({ preventScroll: true });
  }

  const click = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-section], [data-settings-close]') : null;
    if (!target || !host.contains(target)) return;
    if ('settingsClose' in target.dataset) { options.close(); return; }
    // A recommendation's button goes away with its page, so focus moves to the page it opened.
    show(target.dataset.section as SettingsSection, Boolean(target.closest('#recommended-settings')));
    if (target.dataset.fold) {
      const fold = [...panels.get(target.dataset.section as SettingsPage)!.querySelectorAll<HTMLDetailsElement>('details.settings-fold')].find(item => item.querySelector('summary')?.textContent?.trim() === target.dataset.fold);
      if (fold) { fold.open = true; fold.scrollIntoView({ block: 'nearest' }); }
    }
  };
  /** The section list moves like a native sidebar and a section's pages like a segmented control: arrows, Home and End. */
  const keydown = (event: KeyboardEvent) => {
    const target = event.target as HTMLButtonElement;
    const vertical = tabs.includes(target), group = vertical ? tabs : pageTabs.includes(target) ? pageTabs.filter(tab => tab.parentElement === target.parentElement) : [];
    const [back, forward] = vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    if (!group.length || ![back, forward, 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const index = group.indexOf(target);
    const next = group[event.key === 'Home' ? 0 : event.key === 'End' ? group.length - 1 : (index + (event.key === forward ? 1 : -1) + group.length) % group.length];
    show(next.dataset.section as SettingsSection);
    next.focus({ preventScroll: true });
  };
  /** An update waiting shows on the About row and its status line. */
  const updates = appUpdates();
  if (updates?.supported) {
    const about = tabs.find(tab => tab.dataset.section === 'about')!;
    const paint = () => {
      const kind = updates.state.kind;
      const tone = kind === 'available' || kind === 'ready' ? 'info' : kind === 'error' ? 'danger' : '';
      if (tone) host.dataset.updateTone = tone; else delete host.dataset.updateTone;
      about.title = tone === 'info' ? '关于 · 有可用更新' : '关于';
    };
    cleanups.push(updates.subscribe(paint)); paint();
  }
  updateProviders(options.providers);
  host.addEventListener('click', click);
  host.addEventListener('keydown', keydown);
  refreshButton.addEventListener('click', refresh);
  show(options.section ?? 'recommended', true);
  return {
    show: id => show(id, true),
    providersChanged: providers => {
      if (disposed) return;
      updateProviders(providers);
      recommended?.refresh();
      mountRouting();
      mountTeams();
    },
    dispose: () => {
      if (disposed) return;
      disposed = true; readinessCleanup.forEach(cleanup => cleanup());
      routing?.dispose(); routing = undefined;
      teamsCleanup?.(); teamsCleanup = undefined;
      cleanups.forEach(cleanup => cleanup());
      host.removeEventListener('click', click); host.removeEventListener('keydown', keydown);
      refreshButton.removeEventListener('click', refresh);
      host.replaceChildren(); host.classList.remove('settings-page-root'); delete host.dataset.updateTone;
    },
  };
}
