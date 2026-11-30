import './integrations.css';
import { call, preview } from './bridge';
import { escape, icon } from './dom';

interface Tool { name: string; description: string; }
interface Entry extends Tool { status: string; }
interface Server extends Entry { authStatus: string; tools: Tool[]; }
interface Catalog { servers: Server[]; skills: Entry[]; apps: Entry[]; warnings: string[]; }

export async function showIntegrations(dialog: HTMLDialogElement, context: { projectId: string; sessionId?: string }): Promise<void> {
  const host = document.createElement('div');
  host.className = 'integrations-view';
  host.innerHTML = `<div class="dialog-heading"><h2>工具与集成</h2><button data-action="close-dialog" aria-label="关闭">${icon('close')}</button></div>
    <p class="dialog-description">Codex 使用自带的编程工具、你配置的 MCP 服务器和此项目的技能。</p>
    <div class="integration-content" role="status">正在检查可用集成…</div>
    <div class="dialog-footer"><button class="secondary-button" data-integration-refresh>刷新</button><button class="primary-button" data-action="close-dialog">完成</button></div>`;
  dialog.className = 'settings-dialog'; dialog.replaceChildren(host); if (!dialog.open) dialog.showModal();
  let revision = 0;
  const row = (item: Tool, status?: string) => `<div class="integration-row"><div><strong>${escape(item.name)}</strong>${item.description ? `<small>${escape(item.description)}</small>` : ''}</div>${status ? `<span class="integration-status">${escape(status)}</span>` : ''}</div>`;
  async function refresh(): Promise<void> {
    const ticket = ++revision;
    const refreshButton = host.querySelector<HTMLButtonElement>('[data-integration-refresh]')!;
    refreshButton.disabled = true;
    const results = await Promise.allSettled([
      call<Catalog>('list_agent_integrations', context), call<Tool[]>('list_app_tools'),
    ]);
    if (ticket !== revision || !host.isConnected || !dialog.open) return;
    refreshButton.disabled = false;
    const target = host.querySelector('.integration-content')!;
    const catalog = results[0].status === 'fulfilled' ? results[0].value : undefined;
    const tools = results[1].status === 'fulfilled' ? results[1].value : [];
    target.innerHTML = `${preview ? '<div class="preview-notice">浏览器预览 · 集成状态为示例数据。</div>' : ''}
      <div class="integration-note">Codex 可提供 Shell 命令、文件编辑、图片查看、网页搜索和子 Agent。具体可用性取决于 Codex 配置和任务权限。</div>
      <div class="integration-row"><div><strong>Jev · 可选扩展</strong><small>提供浏览器测试、工作审查、上下文匹配和成员建议。Agent 日常运行无需 Jev 密钥。</small></div><button class="secondary-button" data-action="jev-settings">设置 Jev</button></div>
      <details class="integration-group"><summary>PandaCode 工具 <span>${tools.length}</span></summary><p class="integration-note">新建 Codex 任务及后续对话可使用应用工具。旧任务保留原有工具列表。启用 Jev 后，它会加入已连接 CLI 的新建和恢复任务。应用操作遵循批准模式；操作内置浏览器时需打开任务。</p>${tools.map(tool => row({ ...tool, name: tool.name.replace(/^pandacode_/, '').replaceAll('_', ' ') })).join('')}</details>
      ${catalog ? `<details class="integration-group" open><summary>MCP 服务器 <span>${catalog.servers.length}</span></summary>${catalog.servers.length ? catalog.servers.map(server => `<details class="integration-server"><summary>${escape(server.name)}<span>${escape(server.status)} · ${escape(server.authStatus)}</span></summary>${server.description ? `<p class="integration-note">${escape(server.description)}</p>` : ''}${server.tools.map(tool => row(tool)).join('') || '<p class="integration-note">暂无可用工具。</p>'}</details>`).join('') : '<p class="integration-note">当前 Codex 配置没有提供服务器。</p>'}</details>
      <details class="integration-group"><summary>技能 <span>${catalog.skills.length}</span></summary>${catalog.skills.map(skill => row(skill, skill.status)).join('') || '<p class="integration-note">此项目没有提供技能。</p>'}</details>
      <details class="integration-group"><summary>应用 <span>${catalog.apps.length}</span></summary>${catalog.apps.map(app => row(app, app.status)).join('') || '<p class="integration-note">当前 Codex 安装没有提供应用。</p>'}</details>
      ${catalog.warnings.map(warning => `<p class="integration-note" role="status">${escape(warning)}</p>`).join('')}` : '<p class="integration-note" role="alert">无法发现集成。请确认已安装 Codex CLI，再点击「刷新」。</p>'}
      <p class="integration-note">请通过 Codex CLI 配置服务器。PandaCode 下次运行任务时会读取该配置。Codex 桌面版专用的图像生成和自动化等服务不在此集成范围内。</p>
      <button class="secondary-button" data-integration-guide>MCP 设置指南 ${icon('globe')}</button>`;
    target.removeAttribute('role');
    target.querySelector('[data-integration-guide]')?.addEventListener('click', () => {
      void call('open_external_url', { url: 'https://developers.openai.com/codex/mcp/' }).catch(() => {
        const note = document.createElement('p'); note.className = 'integration-note'; note.textContent = '无法打开浏览器。查看指南可前往 developers.openai.com/codex/mcp/。'; target.append(note);
      });
    });
  }
  host.querySelector('[data-integration-refresh]')!.addEventListener('click', () => { void refresh(); });
  await refresh();
}
