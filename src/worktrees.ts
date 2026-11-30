import './worktrees.css';
import { escape, icon } from './dom';
import { toned } from './approval-modes';
import { githubEnabled } from './github';
import type { BranchList, GitStatus, Project, Session, WorktreeMerge, WorktreeStatus, WorktreeRemoval } from './types';
import { errorText } from './error-text';

/* One branch control for every task. The chip above the prompt names the checkout
 * and opens the only worktree menu; dialogs convert an unstarted task in place,
 * spawn a sibling task for a started one, and never remove work without consent. */

type ChoiceItem = { id: string; label: string; description?: string; icon?: string; disabled?: boolean; selected?: boolean };
export type WorktreeHost = {
  call<T>(command: string, args?: Record<string, unknown>): Promise<T>;
  modal(title: string, body: string, cls?: string): HTMLDialogElement;
  closeModal(): void;
  notify(text: string): void;
  notifyError?(text: string): void;
  showChoices(anchor: HTMLElement, options: { title: string; items: ChoiceItem[]; actions?: boolean; width?: number; onSelect: (id: string) => void | Promise<void> }): Promise<void>;
  session(): Session | undefined;
  project(): Project | undefined;
  git(): GitStatus | null;
  gitError(): string;
  draft(): string;
  /** The task has no history, so a worktree can be attached to it in place. */
  attachable(): boolean;
  running(): boolean;
  /** `live` is false when the dialog was dismissed before the request finished;
   *  `current` says whether the source task is still the selected one. */
  afterAttach(session: Session, live: boolean): Promise<void>;
  afterCreate(session: Session, live: boolean, current: boolean): Promise<void>;
  /** The checkout moved to another branch; reload its status. */
  branchChanged(): Promise<void>;
  /** Settle the task (stage completed) without asking about its checkout again. */
  settle(session: Session): Promise<void>;
  /** Extra menu rows from integrations, with their own handler. */
  extraItems(session: Session): ChoiceItem[];
  /** The computer control (PandaCode Connect) for the context bar; empty when there is none. */
  computer(session: Session, fresh: boolean): string;
  onExtra(id: string, session: Session, anchor: HTMLElement): Promise<void> | void;
};
export type CleanupIntent = 'complete' | 'remove';
export type CleanupDecision = { proceed: boolean; remove: boolean };

export function worktreeMissing(session: Session | undefined, gitError: string): boolean {
  return Boolean(session?.worktreePath) && /worktree/i.test(gitError);
}

/** A branch-safe suggestion from a title, draft, or linked issue. */
export function suggestBranch(session: Session | undefined, draft: string): string {
  const source = session?.issue ? `${session.issue.number} ${session.issue.title}` : session && session.title !== 'New conversation' ? session.title : draft;
  // Whole words only, up to 40 characters, so a suggestion never ends mid-word.
  const words = source.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  let slug = '';
  for (const word of words) { if (slug && slug.length + 1 + word.length > 40) break; slug = slug ? `${slug}-${word}` : word.slice(0, 40); }
  return slug;
}
export function finalBranchName(name: string): string {
  const trimmed = name.trim();
  return /^(pandacode|kingcode|codex)\//.test(trimmed) ? trimmed : trimmed ? `pandacode/${trimmed}` : '';
}
const BRANCH_PATTERN = /^(?!.*\.\.)[A-Za-z0-9_/-]+$/;

export function createWorktrees(host: WorktreeHost) {
  let cleanup: { resolve: (decision: CleanupDecision) => void; dialog: HTMLDialogElement } | undefined;

  function checkoutLabel(session: Session): string {
    return session.worktreePath ? 'Worktree' : 'Local';
  }

  /** The tray's checkout items: computer, checkout kind, branch chip, and linked work. */
  function contextBar(session: Session, fresh: boolean): string {
    const project = host.project(), git = host.git(), missing = worktreeMissing(session, host.gitError());
    const branch = session.worktreePath && (missing || !git?.branch) ? session.worktreeBranch || '' : git?.branch || '';
    const path = session.worktreePath ?? project?.path ?? '';
    // A task on another computer has its checkout there: name the branch, offer no local actions.
    const chip = session.remoteDevice
      ? `<span class="branch-chip branch-chip-fixed" data-tip="${escape(`Branch ${session.worktreeBranch || 'unknown'} · actions run on ${session.remoteDevice.name}, not here`)}">${icon(session.worktreePath ? 'worktree' : 'branch')}<span class="branch-chip-name">${escape(session.worktreeBranch || 'Remote checkout')}</span></span>`
      : git?.isRepo || session.worktreePath
      ? `<button type="button" id="branch-chip" class="branch-chip ${missing ? 'branch-chip-missing' : ''}" data-action="branch-menu" aria-label="${escape(missing ? 'Worktree missing' : `Branch ${branch || 'detached HEAD'}`)}" aria-description="分支和 Worktree 操作" aria-haspopup="dialog" aria-expanded="false" data-tip="${escape(missing ? `Worktree missing · was at ${path}` : `Branch ${branch || 'detached HEAD'} · ${session.worktreePath ? 'worktree' : 'checkout'} at ${path}`)}">${icon(missing ? 'alert' : 'branch')}<span class="branch-chip-name">${escape(missing ? 'Worktree missing' : branch || 'Detached HEAD')}</span>${icon('down')}</button>`
      : '';
    const links = [session.issue, session.pullRequest].filter(Boolean).map(link => linkChip(link!, session.id)).join('');
    return `<div class="composer-context ${fresh ? '' : 'composer-context-compact'}">${host.computer(session, fresh)}<span class="composer-local" data-checkout="${session.worktreePath ? 'worktree' : 'local'}" role="img" tabindex="0" aria-label="${escape(`${checkoutLabel(session)}: ${path}`)}" data-tip="${escape(`${checkoutLabel(session)}: ${path}`)}">${icon(session.worktreePath ? 'worktree' : 'folder')}<span class="sr-only">${checkoutLabel(session)}</span></span>${chip}${links}</div>`;
  }

  async function showMenu(anchor: HTMLElement): Promise<void> {
    const session = host.session(); if (!session || session.remoteDevice) return;
    const project = host.project(), git = host.git(), missing = worktreeMissing(session, host.gitError());
    const path = session.worktreePath ?? project?.path ?? '';
    const branch = missing ? session.worktreeBranch || 'unknown branch' : git?.branch || session.worktreeBranch || 'Detached HEAD';
    const items: ChoiceItem[] = [{ id: 'checkout', label: branch, description: `${checkoutLabel(session)} · ${path}`, ...session.worktreePath ? { leading: toned(icon('worktree'), 'worktree') } : { icon: 'branch' }, selected: true }];
    if (missing) {
      items.push({ id: 'worktree-recreate', label: '重建 Worktree', description: '在原路径重新检出该分支。', icon: 'refresh' });
      items.push({ id: 'settle-task', label: '完成任务', description: '保留任务历史，解除与工作目录的关联。', icon: 'check' });
    } else if (session.worktreePath) {
      const target = (await host.call<BranchList>('git_branches', { projectId: session.projectId, sessionId: session.id }).catch(() => null))?.defaultBranch || 'main';
      items.push({ id: 'worktree-merge', label: `合并到 ${target}`, description: host.running() ? '请等待 Agent 运行结束。' : '在本地项目工作目录中合并，请先提交更改。', icon: 'merge', disabled: host.running() });
      items.push(...host.extraItems(session));
      items.push({ id: 'worktree-remove', label: '移除 Worktree…', description: '将任务标为完成。有丢失更改的风险时会拒绝。', icon: 'close', disabled: host.running() });
      items.push({ id: 'copy-path', label: '复制 Worktree 路径', icon: 'copy' });
    } else {
      // The project's own checkout can move between branches; worktree tasks keep theirs.
      const list = await host.call<BranchList>('git_branches', { projectId: session.projectId, sessionId: session.id }).catch(() => null);
      if (list) {
        const busy = host.running(), others = list.branches.filter(name => name !== list.current);
        if (list.defaultBranch && list.defaultBranch !== list.current) items.push({ id: 'switch-default', label: `切换到 ${list.defaultBranch}`, description: busy ? '请等待 Agent 运行结束。' : '无冲突时会一并带上未提交的更改。', icon: 'branch', disabled: busy });
        if (others.length) items.push({ id: 'switch-other', label: '其他分支…', description: busy ? '请等待 Agent 运行结束。' : `${others.length} local ${others.length === 1 ? 'branch' : 'branches'}`, icon: 'branch', disabled: busy });
      }
      if (host.attachable()) items.push({ id: 'worktree-attach', label: '在新 Worktree 中工作…', description: '保留当前草稿和任务，隔离其更改。', icon: 'worktree' });
      else items.push({ id: 'worktree-new', label: '在 Worktree 中新建任务…', description: '在独立工作目录使用相同的 CLI 和模型。', icon: 'worktree' });
      items.push(...host.extraItems(session));
      items.push({ id: 'copy-path', label: '复制项目路径', icon: 'copy' });
    }
    await host.showChoices(anchor, { title: '分支和 Worktree', width: 320, actions: true, items, onSelect: async id => {
      const current = host.session(); if (!current || current.id !== session.id) return;
      switch (id) {
        case 'worktree-attach': openDialog('attach'); break;
        case 'worktree-new': openDialog('new'); break;
        case 'worktree-remove': await removeInteractive(current); break;
        case 'worktree-merge': await merge(current); break;
        case 'worktree-recreate': await recreate(current); break;
        case 'switch-default': await switchTo(current, ''); break;
        // The picker replaces this menu, so it opens once this one has closed.
        case 'switch-other': window.setTimeout(() => void pickBranch(current, anchor), 0); break;
        case 'settle-task': await host.settle(current); break;
        case 'copy-path': await navigator.clipboard.writeText(path); host.notify(current.worktreePath ? '已复制 Worktree 路径' : '已复制项目路径'); break;
        default: await host.onExtra(id, current, anchor);
      }
    } });
  }

  /** Check out `branch` (or the default branch when empty) in the task's own checkout. */
  async function switchTo(session: Session, branch: string): Promise<void> {
    try {
      const target = branch || (await host.call<BranchList>('git_branches', { projectId: session.projectId, sessionId: session.id })).defaultBranch;
      if (!target) { host.notify('此仓库没有 main 分支。'); return; }
      const list = await host.call<BranchList>('git_switch_branch', { projectId: session.projectId, sessionId: session.id, branch: target });
      host.notify(`已切换到 ${list.current}`);
      // Refresh once the menu has closed: an open menu keeps the context bar from redrawing its chip.
      window.setTimeout(() => void host.branchChanged(), 0);
    } catch (cause) {
      (host.notifyError ?? host.notify)(`Couldn’t switch branches: ${errorText(cause)}`);
    }
  }

  async function pickBranch(session: Session, anchor: HTMLElement): Promise<void> {
    const list = await host.call<BranchList>('git_branches', { projectId: session.projectId, sessionId: session.id }).catch(() => null);
    const others = list?.branches.filter(name => name !== list.current) ?? [];
    if (!others.length) { host.notify('没有其他本地分支。'); return; }
    // The context bar may have redrawn its chip meanwhile; anchor to the one on screen.
    const target = anchor.isConnected ? anchor : document.querySelector<HTMLElement>('#branch-chip');
    if (!target) return;
    await host.showChoices(target, { title: '切换分支', width: 320, ...(others.length > 8 ? { searchPlaceholder: 'Search branches…' } : {}), items: others.map(name => ({ id: name, label: name, icon: 'branch', ...(name === list?.defaultBranch ? { description: 'main branch' } : {}) })), onSelect: async name => {
      const current = host.session(); if (current?.id === session.id) await switchTo(current, name);
    } });
  }

  function openDialog(mode: 'attach' | 'new', initialBranch = ''): void {
    const session = host.session(); if (!session) { host.notify('请先启动任务，再创建 Worktree。'); return; }
    const project = host.project(), git = host.git();
    const suggested = initialBranch || suggestBranch(session, host.draft());
    const description = mode === 'attach'
      ? `This task keeps its draft, harness, and model, and its changes stay in an isolated checkout beside ${escape(project?.name)}.`
      : `Start a new task in an isolated checkout of ${escape(project?.name)}. It inherits this task's harness and model.`;
    const dialog = host.modal(mode === 'attach' ? 'Work in a new worktree' : 'New task in a worktree', `<form id="worktree-form" data-mode="${mode}" data-session-id="${escape(session.id)}"><p class="dialog-description">${description}</p><label class="field-label" for="branch-name">分支名称</label><input id="branch-name" name="branch" value="${escape(suggested)}" placeholder="my-feature" required pattern="[A-Za-z0-9_\\/\\-]+" maxlength="120" autocomplete="off" spellcheck="false"><p class="field-help worktree-preview" id="branch-preview" data-live></p><label class="field-label" for="branch-base">起始分支</label><select id="branch-base" name="base" aria-describedby="branch-base-help"><option value="">${escape(git?.branch ? `Current branch (${git.branch})` : 'Current HEAD')}</option></select><p class="field-help" id="branch-base-help">从 ${session.worktreePath ? 'worktree' : 'project'} 工作目录加载本地分支。</p><label class="worktree-existing" hidden><input type="checkbox" name="existing"><span>使用已有分支</span></label><p class="worktree-error field-help" role="alert" hidden></p><div class="dialog-footer"><button type="button" class="secondary-button" data-action="close-dialog">取消</button><button class="primary-button">${mode === 'attach' ? 'Use a worktree' : 'Create worktree task'}</button></div></form>`, 'compact-dialog worktree-dialog');
    const input = dialog.querySelector<HTMLInputElement>('#branch-name')!, preview = dialog.querySelector<HTMLElement>('#branch-preview')!;
    const update = () => {
      const final = finalBranchName(input.value);
      preview.innerHTML = final ? `Creates <code>${escape(final)}</code> 位于 <code>${escape((project?.path ?? '').replace(/\/[^/]*$/, ''))}/${escape(project?.name)}-worktrees/${escape(final.replaceAll('/', '-'))}</code>` : 'Names may use letters, numbers, hyphens, underscores, and slashes.';
      preview.classList.toggle('worktree-preview-invalid', Boolean(input.value) && !BRANCH_PATTERN.test(input.value.trim()));
    };
    input.addEventListener('input', update); update();
    input.focus(); input.select();
    const select = dialog.querySelector<HTMLSelectElement>('#branch-base')!;
    void host.call<BranchList>('git_branches', { projectId: session.projectId, sessionId: session.id }).then(list => {
      if (!select.isConnected) return;
      for (const name of list.branches) if (name !== list.current) { const option = document.createElement('option'); option.value = name; option.textContent = name; select.append(option); }
    }).catch(() => { /* The current branch remains the start point. */ });
  }

  async function submit(form: HTMLFormElement, data: FormData): Promise<boolean> {
    if (form.id === 'worktree-cleanup-form') {
      const pending = cleanup; cleanup = undefined;
      if (pending) { pending.resolve({ proceed: true, remove: data.get('remove') === 'on' }); host.closeModal(); }
      return true;
    }
    if (form.id !== 'worktree-form') return false;
    const session = host.session();
    const mode = form.dataset.mode as 'attach' | 'new';
    if (!session || session.id !== form.dataset.sessionId) { host.closeModal(); return true; }
    const branch = String(data.get('branch') ?? '').trim(), base = String(data.get('base') ?? '').trim(), existing = data.get('existing') === 'on';
    const error = form.querySelector<HTMLElement>('.worktree-error')!, existingRow = form.querySelector<HTMLElement>('.worktree-existing')!;
    if (!BRANCH_PATTERN.test(branch)) { error.textContent = '只能使用字母、数字、连字符、下划线和斜杠。'; error.hidden = false; return true; }
    try {
      const saved = await host.call<Session>(mode === 'attach' ? 'attach_worktree' : 'create_worktree', { sessionId: session.id, branch, ...(base ? { base } : {}), existing });
      // A dialog dismissed meanwhile must not steal navigation or close whatever replaced it.
      const live = form.isConnected && Boolean(form.closest('dialog[open]'));
      if (mode === 'attach') await host.afterAttach(saved, live); else await host.afterCreate(saved, live, host.session()?.id === session.id);
      host.notify(mode === 'attach' ? `正在 ${saved.worktreeBranch ?? finalBranchName(branch)} 中工作` : '已创建 Worktree 任务');
    } catch (cause) {
      if (!form.isConnected) return true;
      const message = cause instanceof Error ? cause.message : String(cause);
      error.textContent = message; error.hidden = false;
      if (/already exists/.test(message) && !existing) { existingRow.hidden = false; existingRow.querySelector('input')!.focus(); }
    }
    return true;
  }

  /** Ask before settling a worktree task or removing its checkout; nothing is removed here. */
  function cleanupOffer(session: Session, intent: CleanupIntent): Promise<CleanupDecision> {
    if (!session.worktreePath) return Promise.resolve({ proceed: true, remove: false });
    return host.call<WorktreeStatus>('worktree_status', { sessionId: session.id }).catch(() => undefined).then(status => new Promise<CleanupDecision>(resolve => {
      if (!status) { resolve({ proceed: true, remove: false }); return; }
      if (!status.exists && intent !== 'remove') { resolve({ proceed: true, remove: false }); return; }
      const verb = intent === 'complete' ? 'Settle task' : 'Remove worktree';
      const branch = status.branch || session.worktreeBranch || 'its branch';
      const unpublished = !status.merged && (!status.hasUpstream || status.ahead > 0);
      let summary: string, control = '';
      if (!status.exists) summary = `The worktree folder is already gone. ${verb === 'Remove worktree' ? 'Its registration is pruned and the task is settled.' : ''}`;
      else if (!status.clean) summary = `Its worktree has ${status.changes} uncommitted change${status.changes === 1 ? '' : 's'}, so the checkout stays at <code>${escape(session.worktreePath)}</code>.${intent === 'remove' ? ' Commit or discard them first.' : ''}`;
      else {
        summary = `Its worktree is clean${status.merged ? ' and its branch is merged' : unpublished ? `, but <strong>${escape(branch)}</strong> 含有尚未推送或合并的提交` : ''}.`;
        control = `<label class="worktree-cleanup-option"><input type="checkbox" name="remove" ${intent === 'remove' || !unpublished ? 'checked' : ''}><span>移除 Worktree 文件夹${status.merged ? ` and delete <code>${escape(branch)}</code>` : `; <code>${escape(branch)}</code> 会保留到合并为止`}</span></label>`;
      }
      const canProceed = intent !== 'remove' || (status.exists ? status.clean : true);
      const dialog = host.modal(verb, `<form id="worktree-cleanup-form" data-session-id="${escape(session.id)}"><p class="dialog-description">${summary}</p>${control}<div class="dialog-footer"><button type="button" class="secondary-button" data-action="close-dialog">取消</button><button class="primary-button" ${canProceed ? '' : 'disabled'}>${intent === 'remove' ? 'Remove and settle' : verb}</button></div></form>`, 'compact-dialog worktree-dialog');
      cleanup?.resolve({ proceed: false, remove: false });
      cleanup = { resolve, dialog };
      dialog.addEventListener('close', () => { if (cleanup?.dialog === dialog) { cleanup = undefined; resolve({ proceed: false, remove: false }); } }, { once: true });
    }));
  }

  async function remove(session: Session): Promise<WorktreeRemoval> {
    const removal = await host.call<WorktreeRemoval>('remove_worktree', { sessionId: session.id, deleteBranch: true });
    host.notify(removal.note || (removal.branchDeleted ? `已移除 Worktree 并删除 ${removal.branch}` : removal.removed ? `已移除 Worktree，并保留 ${removal.branch}` : '已清理 Worktree 登记'));
    return removal;
  }

  async function removeInteractive(session: Session): Promise<void> {
    const decision = await cleanupOffer(session, 'remove');
    if (!decision.proceed) return;
    if (decision.remove || !(await host.call<WorktreeStatus>('worktree_status', { sessionId: session.id })).exists) await remove(session);
    await host.settle(session);
  }

  /** Merge the worktree's committed branch into main locally, then offer to clean it up. */
  async function merge(session: Session): Promise<void> {
    let merged: WorktreeMerge;
    try {
      merged = await host.call<WorktreeMerge>('merge_worktree', { sessionId: session.id });
    } catch (cause) {
      (host.notifyError ?? host.notify)(`Couldn’t merge: ${errorText(cause)}`);
      return;
    }
    const moved = merged.switchedFrom ? ` (the project checkout moved from ${merged.switchedFrom})` : '';
    host.notify(merged.commits ? `Merged ${merged.commits} commit${merged.commits === 1 ? '' : 's'} from ${merged.branch} into ${merged.target}${moved}` : `${merged.target} already has everything from ${merged.branch}`);
    window.setTimeout(() => void host.branchChanged(), 0);
    // The merged branch can go now; the offer explains and asks first.
    await removeInteractive(session);
  }

  async function recreate(session: Session): Promise<void> {
    const restored = await host.call<Session>('recreate_worktree', { sessionId: session.id });
    await host.afterAttach(restored, false);
    host.notify(`已在 ${restored.worktreeBranch ?? 'its branch'} 恢复 Worktree`);
  }

  return { contextBar, showMenu, openDialog, submit, cleanupOffer, remove, removeInteractive, recreate };
}

/** A linked issue or pull request. With a task, a pull request opens in the inspector; otherwise on GitHub. Hidden while the integration is off. */
export function linkChip(link: NonNullable<Session['issue']>, sessionId?: string): string {
  if (!githubEnabled()) return '';
  const label = link.kind === 'pull' ? `PR #${link.number}` : `#${link.number}`;
  const action = link.kind === 'pull' && sessionId ? `data-action="open-pull" data-session-id="${escape(sessionId)}"` : `data-action="open-url" data-url="${escape(link.url)}"`;
  return `<button type="button" class="link-chip link-chip-${escape(link.state || 'open')}" ${action} title="${escape(link.title)}" aria-label="${escape(`${link.kind === 'pull' ? 'Pull request' : 'Issue'} ${link.number}: ${link.title} (${link.state})`)}">${icon(link.kind === 'pull' ? 'pull' : 'issue')}<span>${label}</span><span class="link-chip-state">${escape(link.state || 'open')}</span></button>`;
}
