import './jev.css';
import './jev-assist.css';
import { call } from './bridge';
import { escape, icon } from './dom';
import { errorText } from './error-text';

export type AssistKind = 'review' | 'rules' | 'context' | 'route';
export interface AssistEvidence { id: string; label: string; text: string; truncated: boolean; path?: string; changeId?: string; }
export interface AssistPreview {
  kind: AssistKind; title: string; query: string; rules: string[]; evidence: AssistEvidence[];
  candidateCount: number; inputBytes: number; truncated: boolean; enabled: boolean; keySaved: boolean;
  fingerprint: string;
}
export interface AssistReport {
  id: string; sessionId: string; kind: AssistKind; title: string; createdAt: number; model: string;
  durationMs: number; inputTokens?: number; status: 'complete' | 'uncertain'; summary: string;
  findings: { id: string; label: string; result: 'supported' | 'not_supported' | 'uncertain'; probability?: number; confidence?: number }[];
  matches: AssistEvidence[]; recommendation?: { id: string; label: string; detail: string };
  evidence: AssistEvidence[]; changeId?: string; truncated: boolean;
}
type AssistContext = {
  sessionId: string; kind?: AssistKind; changeId?: string; query?: string;
  attach?(text: string): void; openDiff?(changeId: string, path: string): void; settings?(): void;
};
type Request = { kind: AssistKind; changeId?: string; query?: string; rules?: string[]; fingerprint?: string };
const kinds: Record<AssistKind, { label: string; description: string; action: string }> = {
  review: { label: '工作评审', description: '检查保存的工作与证据能否支持任务完成的结论。', action: '评审工作' },
  rules: { label: '项目规则', description: '按你填写的规则检查已保存的更改。', action: '检查规则' },
  context: { label: '查找上下文', description: '在此任务中查找相关摘录，保留原消息。', action: '查找上下文' },
  route: { label: '选择成员', description: '从你配置的团队中为指定工作推荐成员。', action: '推荐成员' },
};
const labels: Record<string, string> = { supported: 'Supported', not_supported: '不支持', uncertain: 'Uncertain' };
const views = new WeakMap<HTMLDialogElement, () => void>();
const bytes = (size: number) => size < 1024 ? `${size} bytes` : `${(size / 1024).toFixed(1)} KB`;

export function assistReportText(report: AssistReport): string {
  const lines = [`Jev 决策协助：${report.title}`, '建议供你判断。证据来自任务数据，请核对原文，也请独立判断操作权限。', report.summary];
  for (const finding of report.findings) lines.push(`${labels[finding.result] ?? 'Uncertain'}: ${finding.label}`);
  if (report.recommendation) lines.push(`推荐成员：${report.recommendation.label}。${report.recommendation.detail}`);
  for (const match of report.matches) lines.push(`\nOriginal excerpt — ${match.label}\n${match.text}${match.truncated ? '\n[Excerpt truncated]' : ''}`);
  if (report.truncated) lines.push('部分证据已省略或截短，请查看原任务后再决定。');
  return lines.join('\n');
}

/** Local preparation is separate from paid evaluation; edits never get overwritten by async results. */
export async function showJevAssist(dialog: HTMLDialogElement, context: AssistContext): Promise<void> {
  views.get(dialog)?.();
  let disposed = false, pending = false, revision = 0, kind = context.kind ?? 'review';
  let prepared: { preview: AssistPreview; request: Request; fingerprint: string } | undefined;
  let reports: AssistReport[] = [], selected: AssistReport | undefined, rulesLoaded = false, rulesDirty = false;
  const queries: Partial<Record<AssistKind, string>> = { [kind]: context.query ?? '' };
  const host = document.createElement('div');
  host.className = 'jev-view jev-assist-view';
  host.innerHTML = `<header class="dialog-heading"><div class="jev-heading"><span class="jev-mark">${icon('spark')}</span><h2>Jev 决策协助</h2><span class="jev-preview-badge">预览</span></div><button type="button" class="icon-button" data-assist-close aria-label="关闭 Jev 决策协助">${icon('close')}</button></header>
    <div class="jev-assist-tabs" role="tablist" aria-label="Jev 决策协助工具">${Object.entries(kinds).map(([id, tab]) => `<button type="button" role="tab" id="jev-assist-tab-${id}" data-assist-tab="${id}" aria-controls="jev-assist-panel">${tab.label}</button>`).join('')}</div>
    <section id="jev-assist-panel" role="tabpanel"><p class="jev-assist-description"></p>
      <form class="jev-assist-form"><div class="jev-assist-query-field"><label for="jev-assist-query"></label><textarea id="jev-assist-query" rows="2" maxlength="4000"></textarea></div>
        <div class="jev-assist-rules-field" hidden><label for="jev-assist-rules">此项目的规则</label><textarea id="jev-assist-rules" rows="4" maxlength="4008" placeholder="No hardcoded service URLs.
New behavior has meaningful validation."></textarea><div class="jev-assist-rules-footer"><small>每行一条，最多 8 条</small><button type="button" class="jev-text-button" data-assist-save-rules>保存规则</button></div></div>
        <div class="jev-assist-setup" role="status" hidden><span></span><button type="button" class="jev-text-button" data-assist-settings>Set up Jev ${icon('forward')}</button></div>
        <div class="jev-assist-preview"></div><p class="jev-feedback" role="status" aria-live="polite"></p>
        <div class="jev-assist-run-row"><button type="button" class="secondary-button" data-assist-prepare>${icon('file')}Preview evidence</button><button type="submit" class="primary-button" data-assist-run disabled>${icon('spark')}<span></span></button></div>
        <p class="jev-assist-disclosure">Optional · selected task evidence is sent to TypeSafe when you run. Provider usage charges apply. PandaCode works without Jev. Advice does not change files, models, or permissions.</p>
      </form>
    </section><section class="jev-assist-results" aria-label="已保存的 Jev 报告"><div class="jev-assist-history-heading"><h3>报告</h3><select aria-label="已保存的 Jev 报告" hidden></select></div><div class="jev-assist-report"><p class="jev-empty">报告会在此显示并保存在本机。</p></div></section>`;
  dialog.className = 'settings-dialog jev-dialog jev-assist-dialog';
  dialog.replaceChildren(host);
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  const query = el<HTMLTextAreaElement>('#jev-assist-query'), rules = el<HTMLTextAreaElement>('#jev-assist-rules');
  const alive = () => !disposed && host.isConnected && dialog.contains(host);
  const dispose = () => { if (disposed) return; disposed = true; revision++; observer.disconnect(); dialog.removeEventListener('close', dispose); if (views.get(dialog) === dispose) views.delete(dialog); };
  const observer = new MutationObserver(() => { if (!dialog.open || !host.isConnected || !dialog.contains(host)) dispose(); });
  observer.observe(dialog, { childList: true, attributes: true, attributeFilter: ['open'] });
  dialog.addEventListener('close', dispose, { once: true });
  views.set(dialog, dispose);
  el('[data-assist-close]').addEventListener('click', () => { dispose(); dialog.close(); });
  if (!dialog.open) dialog.showModal();
  function tell(message: string, error = false) { if (alive()) { el('.jev-feedback').textContent = message; el('.jev-feedback').classList.toggle('error', error); } }
  function request(): Request {
    const result: Request = { kind };
    if (context.changeId && (kind === 'review' || kind === 'rules')) result.changeId = context.changeId;
    if (query.value.trim()) result.query = query.value.trim();
    if (kind === 'rules' && (rulesLoaded || rulesDirty)) result.rules = readRules();
    return result;
  }
  function readRules(): string[] {
    const lines = rules.value.split('\n').map(line => line.trim()).filter(Boolean);
    if (lines.length > 8 || lines.some(line => line.length > 500)) throw new Error('最多填写 8 条规则，每条不超过 500 个字符。');
    return lines;
  }
  function fingerprint(): string { try { return JSON.stringify(request()); } catch { return ''; } }
  function controls() {
    if (!alive()) return;
    el<HTMLButtonElement>('[data-assist-prepare]').disabled = pending;
    el<HTMLButtonElement>('[data-assist-save-rules]').disabled = pending || !rulesDirty;
    el<HTMLButtonElement>('[data-assist-run]').disabled = pending || !prepared?.preview.enabled || !prepared.preview.keySaved || prepared.fingerprint !== fingerprint() || !prepared.preview.candidateCount;
    host.setAttribute('aria-busy', String(pending));
  }
  function invalidate() { revision++; prepared = undefined; el('.jev-assist-preview').replaceChildren(); el('.jev-assist-setup').hidden = true; tell(''); controls(); }
  function tab(next: AssistKind) {
    queries[kind] = query.value; kind = next; query.value = queries[next] ?? '';
    host.querySelectorAll<HTMLButtonElement>('[data-assist-tab]').forEach(button => { const active = button.dataset.assistTab === kind; button.setAttribute('aria-selected', String(active)); button.tabIndex = active ? 0 : -1; });
    el('#jev-assist-panel').setAttribute('aria-labelledby', `jev-assist-tab-${kind}`);
    el('.jev-assist-description').textContent = kinds[kind].description;
    el('.jev-assist-query-field').hidden = kind === 'rules';
    el('.jev-assist-rules-field').hidden = kind !== 'rules';
    el('.jev-assist-query-field label').textContent = kind === 'context' ? '要查找什么？' : kind === 'route' ? '成员要做的工作' : '评审重点（选填）';
    query.placeholder = kind === 'context' ? '例如：曾经尝试修复登录问题但失败的方法' : kind === 'route' ? '例如：给设置面板加上键盘导航' : '例如：缺少测试或没有依据的完成声明';
    query.required = kind === 'context' || kind === 'route';
    el('[data-assist-run] span').textContent = kinds[kind].action;
    invalidate();
  }
  function evidenceHtml(items: AssistEvidence[]): string {
    return items.map((item, index) => `<details class="jev-assist-evidence"><summary>${icon('file')}<span>${escape(item.label)}</span>${item.truncated ? '<small>摘录</small>' : ''}${icon('down')}</summary><pre>${escape(item.text)}</pre>${context.openDiff && item.path && (item.changeId || context.changeId) ? `<button type="button" class="jev-text-button" data-assist-diff="${index}">Open saved diff ${icon('forward')}</button>` : ''}</details>`).join('');
  }
  function bindDiffs(target: HTMLElement, items: AssistEvidence[]) {
    target.querySelectorAll<HTMLButtonElement>('[data-assist-diff]').forEach(button => button.addEventListener('click', () => {
      const item = items[Number(button.dataset.assistDiff)];
      if (item?.path && (item.changeId || context.changeId)) context.openDiff?.(item.changeId || context.changeId!, item.path);
    }));
  }
  async function prepare() {
    if (pending || !alive()) return;
    let payload: Request;
    try { payload = request(); if ((kind === 'context' || kind === 'route') && !payload.query) throw new Error('请先描述希望 Jev 协助的内容。'); }
    catch (error) { tell(errorText(error), true); return; }
    const ticket = ++revision; pending = true; controls(); tell('正在准备已保存的证据…');
    try {
      const result = await call<AssistPreview>('jev_assist_prepare', { sessionId: context.sessionId, request: payload });
      if (!alive() || ticket !== revision) return;
      if (kind === 'rules' && !rulesLoaded && !rulesDirty) { rules.value = result.rules.join('\n'); rulesLoaded = true; payload.rules = [...result.rules]; }
      prepared = { preview: result, request: payload, fingerprint: JSON.stringify(payload) };
      const box = el('.jev-assist-preview');
      box.innerHTML = `<div class="jev-assist-evidence-heading"><strong>${result.evidence.length} evidence ${result.evidence.length === 1 ? 'item' : 'items'}</strong><span>${bytes(result.inputBytes)} · ${result.candidateCount} ${kind === 'route' ? 'workers' : 'checks'}</span></div>${result.truncated ? '<p class="jev-hint">Some evidence is omitted or shortened. Results only cover what is shown here.</p>' : ''}<div class="jev-assist-evidence-list">${evidenceHtml(result.evidence)}</div>`;
      bindDiffs(box, result.evidence);
      const setup = el('.jev-assist-setup'); setup.hidden = result.enabled && result.keySaved;
      setup.querySelector('span')!.textContent = !result.enabled ? '请先开启决策协助，再运行检查。' : '请先添加 TypeSafe 密钥，再运行检查。';
      el<HTMLButtonElement>('[data-assist-settings]').hidden = !context.settings;
      tell(result.candidateCount ? '已在本机准备证据，可开始运行。' : kind === 'route' ? '请先给此任务的团队添加成员配置。' : kind === 'rules' ? '请先添加项目规则，再检查更改。' : '此任务暂无已保存的证据。');
    } catch (error) { if (alive() && ticket === revision) { prepared = undefined; tell(errorText(error), true); } }
    finally { pending = false; controls(); }
  }
  function selectReport(report: AssistReport) {
    selected = report;
    const target = el('.jev-assist-report');
    target.innerHTML = `<div class="jev-assist-report-title"><h4>${escape(report.title)}</h4><span class="jev-assist-advisory" data-status="${report.status === 'complete' ? 'complete' : 'uncertain'}">${report.status === 'complete' ? 'Advisory' : '需要你判断'}</span></div><p class="jev-assist-report-meta">${escape(report.model)} · ${(report.durationMs / 1000).toFixed(1)}s${report.inputTokens != null ? ` · ${report.inputTokens.toLocaleString()} input tokens` : ''}</p><p class="jev-assist-summary">${escape(report.summary)}</p>${report.findings.length ? `<ul class="jev-assist-findings">${report.findings.map(finding => `<li><span>${escape(finding.label)}</span><span class="jev-assist-finding-state" data-result="${finding.result in labels ? finding.result : 'uncertain'}">${labels[finding.result] ?? 'Uncertain'}${Number.isFinite(finding.probability) && finding.probability! >= 0 && finding.probability! <= 1 ? `<small>${Math.round(finding.probability! * 100)}% probability</small>` : ''}</span></li>`).join('')}</ul>` : ''}${report.recommendation ? `<div class="jev-assist-recommendation">${icon('worktree')}<div><strong>${escape(report.recommendation.label)}</strong><p>${escape(report.recommendation.detail)}</p><small>Suggested only. Your configured models stay unchanged.</small></div></div>` : ''}${report.matches.length ? `<div class="jev-assist-matches"><h4>匹配的摘录</h4>${evidenceHtml(report.matches)}</div>` : ''}${report.truncated ? '<p class="jev-hint">Evidence was truncated. Review the original task before deciding.</p>' : ''}<details class="jev-assist-sources"><summary>Evidence used ${icon('down')}</summary>${evidenceHtml(report.evidence)}</details>${context.attach ? `<button type="button" class="secondary-button jev-assist-attach">${icon('attach')}Use report in prompt</button>` : ''}`;
    bindDiffs(target.querySelector<HTMLElement>('.jev-assist-matches') ?? document.createElement('div'), report.matches);
    bindDiffs(target.querySelector<HTMLElement>('.jev-assist-sources')!, report.evidence);
    target.querySelector('.jev-assist-attach')?.addEventListener('click', () => { if (alive()) context.attach?.(assistReportText(report)); });
    el<HTMLSelectElement>('.jev-assist-history-heading select').value = report.id;
  }
  function history() {
    reports.sort((a, b) => b.createdAt - a.createdAt);
    const select = el<HTMLSelectElement>('.jev-assist-history-heading select');
    select.hidden = !reports.length;
    select.innerHTML = reports.map(report => `<option value="${escape(report.id)}">${escape(report.title)} · ${new Date(report.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</option>`).join('');
    if (selected) select.value = selected.id; else if (reports[0]) selectReport(reports[0]);
  }
  query.addEventListener('input', invalidate);
  rules.addEventListener('input', () => { rulesDirty = true; invalidate(); });
  host.querySelectorAll<HTMLButtonElement>('[data-assist-tab]').forEach(button => button.addEventListener('click', () => { tab(button.dataset.assistTab as AssistKind); if (!pending && (kind === 'review' || kind === 'rules')) void prepare(); }));
  el('.jev-assist-tabs').addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const ids = Object.keys(kinds) as AssistKind[], next = event.key === 'Home' ? 0 : event.key === 'End' ? ids.length - 1 : (ids.indexOf(kind) + (event.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length;
    el<HTMLButtonElement>(`[data-assist-tab="${ids[next]}"]`).click(); el(`[data-assist-tab="${ids[next]}"]`).focus();
  });
  el('[data-assist-settings]').addEventListener('click', () => { context.settings?.(); });
  el('[data-assist-prepare]').addEventListener('click', () => { void prepare(); });
  el<HTMLSelectElement>('.jev-assist-history-heading select').addEventListener('change', event => { const found = reports.find(report => report.id === (event.target as HTMLSelectElement).value); if (found) selectReport(found); });
  el('[data-assist-save-rules]').addEventListener('click', () => { void (async () => {
    if (pending || !alive()) return;
    let values: string[]; try { values = readRules(); } catch (error) { tell(errorText(error), true); return; }
    const draft = rules.value; pending = true; controls(); tell('正在保存项目规则…');
    try {
      await call<string[]>('jev_assist_save_rules', { sessionId: context.sessionId, rules: values });
      if (!alive()) return;
      if (rules.value === draft) { rulesDirty = false; rulesLoaded = true; }
      tell('已保存当前项目的规则。本次未调用模型。');
    } catch (error) { tell(errorText(error), true); }
    finally { pending = false; controls(); }
  })(); });
  el<HTMLFormElement>('form').addEventListener('submit', event => {
    event.preventDefault(); event.stopPropagation();
    if (pending || !prepared || prepared.fingerprint !== fingerprint() || !prepared.preview.enabled || !prepared.preview.keySaved || !prepared.preview.candidateCount) return;
    const payload = { ...structuredClone(prepared.request), fingerprint: prepared.preview.fingerprint }; pending = true; controls(); tell('Jev 正在审查准备好的证据…');
    void call<AssistReport>('jev_assist_run', { sessionId: context.sessionId, request: payload }).then(report => {
      if (!alive() || report.sessionId !== context.sessionId) return;
      reports = [report, ...reports.filter(item => item.id !== report.id)]; selectReport(report); history(); tell('已保存报告。请先复核建议，再决定如何操作。');
    }).catch(error => { tell(`Jev 暂不可用。${errorText(error)} 当前任务未更改。`, true); })
      .finally(() => { pending = false; controls(); });
  });
  tab(kind);
  await Promise.allSettled([
    call<AssistReport[]>('jev_assist_list', { sessionId: context.sessionId }).then(saved => { if (!alive()) return; const ids = new Set(reports.map(report => report.id)); reports.push(...saved.filter(report => report.sessionId === context.sessionId && !ids.has(report.id))); history(); }).catch(() => { if (alive() && !reports.length) el('.jev-empty').textContent = '无法加载已保存的报告，仍可准备新的检查。'; }),
    kind === 'review' || kind === 'rules' ? prepare() : Promise.resolve(),
  ]);
}
