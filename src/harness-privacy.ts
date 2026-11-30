import { call } from './bridge';
import { escape } from './dom';
import { providerLogo } from './provider-logos';
import { infoMark } from './tooltip';
import type { ProviderId } from './types';

type Status = 'off' | 'partial' | 'manual' | 'unknown';
interface Harness { provider: ProviderId; name: string; status: Status; detail: string }
interface Privacy { off: boolean; harnesses: Harness[] }

const TITLE = '关闭 Agent 遥测';
const ABOUT = 'PandaCode 启动 Agent 时，会使用各服务商提供的选项关闭使用统计、错误上报和反馈上传，并传入 DO_NOT_TRACK=1。Agent 使用的工具也可能遵循该变量。应用不修改 Agent 配置文件，部分 Agent 可能将此选择保存到账号。正在运行的 Agent 重启后才会应用新设置。';

/** What the switch does for one harness right now. */
function stateLabel(h: Harness, off: boolean): string {
  if (h.status === 'off') return off ? '已关闭' : '服务商默认';
  // `partial`: the opt-out reaches only some of what PandaCode launches; the detail says which.
  // The label doesn't wrap, so it stays short enough for a 460 px window at 160% text.
  if (h.status === 'partial') return off ? '任务会话中已关闭' : '服务商默认';
  return h.status === 'manual' ? `请在 ${h.name} 中关闭` : '暂无已确认的开关';
}

/** Settings → Agents → Privacy: one switch for every harness's own telemetry opt-outs (`providers/privacy.rs`). */
export function mountHarnessPrivacy(host: HTMLElement): () => void {
  let disposed = false, saving = false, loaded = false;
  let retry: (() => void) | undefined;
  host.innerHTML = `<div class="settings-group">
      <div class="setting-row"><div><strong>${TITLE}</strong><small>遵循各 Agent 的遥测退出设置。</small><span class="sr-only" id="harness-telemetry-about" aria-hidden="true">${escape(ABOUT)}</span></div><input type="checkbox" class="settings-switch" id="harness-telemetry-off" aria-label="${TITLE}" aria-describedby="harness-telemetry-about harness-telemetry-status" disabled>${infoMark(ABOUT, '关于 Agent 遥测')}</div>
    </div>
    <div class="harness-privacy-feedback"><p class="harness-privacy-status" id="harness-telemetry-status" role="status"></p><button type="button" class="secondary-button" data-privacy-retry hidden>重试</button></div>
    <ul class="settings-group harness-privacy-list" aria-label="各 Agent 的遥测设置"></ul>`;
  const toggle = host.querySelector<HTMLInputElement>('#harness-telemetry-off')!;
  const status = host.querySelector<HTMLElement>('.harness-privacy-status')!;
  const list = host.querySelector<HTMLElement>('.harness-privacy-list')!;
  const retryButton = host.querySelector<HTMLButtonElement>('[data-privacy-retry]')!;
  /** Shows `text` (empty clears it); with `again`, the Try again button beside it runs that. */
  const say = (text: string, again?: () => void) => {
    retry = again;
    status.textContent = text;
    retryButton.hidden = !again;
  };
  const render = (privacy: Privacy) => {
    loaded = true;
    toggle.checked = privacy.off;
    toggle.disabled = false;
    list.innerHTML = privacy.harnesses.map(h => `<li class="setting-row" data-provider="${escape(h.provider)}" data-status="${h.status}" data-active="${h.status === 'off' && privacy.off}"><div>${providerLogo(h.provider)}<span><strong>${escape(h.name)}</strong><small>${escape(h.detail)}</small></span></div><em>${escape(stateLabel(h, privacy.off))}</em></li>`).join('');
  };
  const load = () => {
    say('');
    call<Privacy>('harness_privacy').then(p => { if (!disposed) render(p); })
      .catch(() => { if (!disposed) say('无法加载 Agent 遥测设置。', load); });
  };
  retryButton.addEventListener('click', () => retry?.());
  const save = (wanted: boolean) => {
    saving = true; toggle.setAttribute('aria-busy', 'true'); say('');
    call<Privacy>('harness_privacy_set', { off: wanted })
      .then(p => { if (disposed) return; render(p); say(wanted ? '接下来启动的 Agent 将关闭遥测。' : '接下来启动的 Agent 将使用各自的遥测设置。'); })
      .catch(() => { if (disposed) return; toggle.checked = !wanted; say('无法保存此设置。', () => { toggle.checked = wanted; save(wanted); }); })
      .finally(() => { saving = false; toggle.removeAttribute('aria-busy'); });
  };
  // The switch stays enabled while saving so keyboard focus stays on it; extra changes wait.
  toggle.addEventListener('change', () => {
    if (saving || !loaded) { toggle.checked = !toggle.checked; return; }
    save(toggle.checked);
  });
  load();
  return () => { disposed = true; };
}
