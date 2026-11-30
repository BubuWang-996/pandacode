import type { Mode, ProviderId } from './types';

export interface ApprovalMode { id: Mode; label: string; description: string; icon: string; disabled?: boolean; }

const CLAUDE_FAMILY: ProviderId[] = ['claude', 'glm', 'mimo', 'alibaba'];

/** A mode's state tone (`--ds-tone-*`); Standard stays neutral. Harness labels differ, the risk class does not. */
export const MODE_TONES: Record<Mode, string> = { ask: '', auto: 'edit', review: 'edit', plan: 'plan', full: 'full' };
/** An icon's markup carrying a state tone, for a menu row's `leading`. */
export const toned = (svg: string, tone: string): string => tone ? svg.replace('<svg ', `<svg data-state-tone="${tone}" `) : svg;

/** Labels describe the native policy for each harness, not a simulated approval layer. */
export function approvalModes(provider: ProviderId, current?: Mode): ApprovalMode[] {
  // omp is a Pi fork driven through the same bridge, so it shares Pi's policy.
  const pi = provider === 'pi' || provider === 'omp' ? (provider === 'omp' ? 'omp' : 'Pi') : '';
  const standard: ApprovalMode = { id: 'ask', label: '标准', icon: 'shield', description: provider === 'codex'
    ? '在此项目内工作。需要额外权限时询问你。'
    : provider === 'github-copilot'
    ? '使用 Copilot Agent 模式并关闭 Allow All。PandaCode 会在需要授权时询问。'
    : provider === 'grok'
    ? 'Grok 在编辑或运行命令前会询问。'
    : provider === 'devin'
    ? 'Devin Code 模式：允许编辑本项目。运行被判定有风险的命令前会询问。'
    : provider === 'cursor'
    ? 'Cursor Agent 模式：允许编辑。运行 Cursor 允许列表以外的命令前会询问。'
    : pi
    ? `${pi} 不自行请求批准。编辑、运行命令和使用其他非只读工具前由 PandaCode 询问。`
    : provider === 'deepseek'
    ? 'DeepSeek 可在本项目内编辑和运行命令。访问项目以外的位置前会询问。'
    : provider === 'cline'
    ? 'Cline 可以读取和搜索。编辑、运行命令或使用其他工具前由 PandaCode 询问。'
    : provider === 'kilo'
    ? 'Kilo 可以使用只读工具。编辑、运行命令或使用其他工具前由 PandaCode 询问。'
    : provider === 'muse'
    ? 'Muse 在规则未允许的操作前会询问。它的审查器可能自动批准低风险操作。'
    : provider === 'zcode'
    ? 'ZCode 构建模式：在此项目中工作。需要权限时会询问。'
    : provider === 'hermes'
    ? 'Hermes 在此项目中工作。运行终端命令或执行高风险操作前会询问。'
    : provider === 'antigravity'
    ? 'Antigravity 默认模式：在此项目中工作。编辑、运行命令或执行其他需授权的操作时会询问。'
    : '使用 CLI 的正常规则。需要批准时询问你。' };
  const full: ApprovalMode = { id: 'full', label: '完全访问', icon: 'unlock', description: provider === 'antigravity'
    ? '使用 Antigravity 的 Auto 模式（如可用），自动批准权限请求。服务端限制仍适用。'
    : provider === 'codex'
    ? '跳过审批提示和沙盒限制，允许访问文件和网络。'
    : provider === 'grok'
    ? '始终批准：Grok 使用 --always-approve 运行工具。'
    : pi
    ? `${pi} runs every tool without asking.`
    : provider === 'deepseek'
    ? '无沙盒：DeepSeek 运行工具前不询问。'
    : provider === 'cline'
    ? 'Cline 开启自动批准，运行工具前不询问。'
    : provider === 'muse'
    ? '无审批或沙盒：Muse 运行工具前不询问。'
    : provider === 'devin'
    ? 'Devin 跳过权限模式：自动批准工具调用，组织要求批准时除外。'
    : provider === 'hermes'
    ? '跳过审批：Hermes 运行工具前不询问，等同于 --yolo。'
    : provider === 'cursor'
    ? 'Cursor Agent 模式下自动批准权限请求，允许列表之外的命令也直接运行。'
    : provider === 'github-copilot'
    ? '使用 Copilot Agent 模式并开启 Allow All。Copilot 会自动批准工具、路径和网址请求。'
    : provider === 'zcode'
    ? '始终批准：ZCode 使用 yolo 模式直接运行工具。'
    : '运行工具时跳过批准，也可访问项目以外的位置。' };
  // Agent-reviewed approvals, as bots offer. Codex's own is its Approve for me (`auto`).
  const review: ApprovalMode[] = CLAUDE_FAMILY.includes(provider)
    ? [{ id: 'review', label: '代我批准', icon: 'spark', description: 'Claude Code 自动模式：审查器批准常规操作并拦截有风险的操作。需要较新的 Claude Code。' }]
    // A task switched here keeps its mode; show why it cannot run rather than another policy.
    : current !== 'review' ? []
    : [{ id: 'review', label: '代我批准', icon: 'spark', disabled: true, description: '此 CLI 不支持 Agent 代为批准。请选择其他模式，或使用 Claude Code / Codex 的代为批准功能。' }];
  if (provider === 'github-copilot') return [standard,
    { id: 'plan', label: '计划模式', icon: 'plan', description: '使用 Copilot 计划模式。允许读取、搜索、获取和推理，拒绝其他权限申请。' },
    ...review, full];
  // Devin's Code mode already accepts edits, so it has no separate Accept edits choice.
  if (provider === 'devin') return [standard,
    { id: 'plan', label: '计划模式', icon: 'plan', description: 'Devin 计划模式：调查并起草计划。运行命令时会询问，批准计划后才编辑。' },
    ...review, full];
  // Cursor's Agent mode applies edits without asking, so Accept edits would change nothing.
  if (provider === 'cursor') return [standard,
    { id: 'plan', label: '计划模式', icon: 'plan', description: 'Cursor 计划模式：读取、搜索并起草计划。拒绝编辑和更改状态的命令。' },
    ...review, full];
  return [standard, provider === 'muse'
    ? { id: 'auto', label: '自动批准编辑', icon: 'edit', description: '在沙盒中自由工作，Muse 仅在离开沙盒时询问。' }
    : provider === 'deepseek'
    ? { id: 'auto', label: '自动批准编辑', icon: 'edit', description: '类似标准模式，项目外的编辑也会自动批准。其他操作仍会询问。' }
    : ['claude', 'glm', 'mimo', 'alibaba', 'opencode', 'grok', 'pi', 'omp', 'commandcode', 'cline', 'kilo', 'zcode', 'hermes'].includes(provider)
    ? { id: 'auto', label: '自动批准编辑', icon: 'edit', description: '自动批准文件编辑。其他操作仍可能询问。' }
    : provider === 'kimi'
    ? { id: 'auto', label: '必要时询问', icon: 'spark', description: '自动允许常规工具，遇到敏感操作时询问。' }
    : provider === 'codex' ? { id: 'auto', label: '代我批准', icon: 'spark', description: '让 Codex 审查权限请求，并保持工作区沙盒。' }
    : provider === 'antigravity'
    ? { id: 'auto', label: '自动批准编辑', icon: 'edit', description: 'Antigravity 自动批准编辑模式：文件编辑会直接应用。运行命令和其他操作仍会询问。' }
    : { id: 'auto', label: '自动批准编辑', icon: 'edit', description: '自动批准服务端提供的编辑请求。' },
  ...review,
  provider === 'codex'
    ? { id: 'plan', label: '只读', icon: 'plan', description: '只查看项目，禁止写入和提升权限。' }
    : provider === 'grok'
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: '只读：Grok 调查并提出计划，禁止编辑和运行命令。' }
    : pi
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: `只读：${pi} 只能使用只读工具。` }
    : provider === 'deepseek'
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: '只读沙盒：DeepSeek 可提议计划，不能写入文件或申请提权。' }
    : provider === 'cline'
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: 'Cline 计划模式：调查、获取信息并提出计划。拒绝文件编辑，运行命令时仍会询问。' }
    : provider === 'kilo'
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: '只读：Kilo 调查并起草计划。拒绝编辑、运行命令和使用其他会改变状态的工具。' }
    : provider === 'muse'
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: '只读：Muse 可提出计划，无法写入文件或运行命令。' }
    : provider === 'commandcode'
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: '只读：Command Code 搜集信息并起草计划，禁止编辑和运行命令。' }
    : provider === 'zcode'
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: 'ZCode 计划模式：调查并提出计划，批准后才实施。' }
    : provider === 'hermes'
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: '只读：Hermes 调查并提出计划，禁止编辑和运行命令。' }
    : CLAUDE_FAMILY.includes(provider)
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: '探索并规划：可读取和联网查询，包括项目外的信息。实施前暂不编辑，运行命令时询问你。' }
    : provider === 'opencode'
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: '探索并规划：允许读取和联网查询。读取项目外内容前会询问，禁止编辑和运行命令。' }
    : provider === 'antigravity'
    ? { id: 'plan', label: '计划模式', icon: 'plan', description: 'Antigravity 计划模式：调查并提出计划。编辑和会改变状态的命令等到实施时执行。' }
    : { id: 'plan', label: '计划模式', icon: 'plan', description: '实施前先调查并起草计划。' }, full];
}

export function approvalMode(provider: ProviderId, mode: Mode): ApprovalMode {
  const modes = approvalModes(provider, mode);
  return modes.find(item => item.id === mode) ?? modes[0];
}
