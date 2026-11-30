import './capabilities-panel.css';
import { preview } from './bridge';
import { escape, icon } from './dom';

export type CapabilityHarness = { id: string; name: string };
export type CapabilityEntry = { harness: string; kind: string; name: string; state: string; source: string; command: string | null };
export type CapabilityMatrixRow = { kind: string; name: string; states: { harness: string; state: string }[] };
export type CapabilityInventory = { harnesses: CapabilityHarness[]; entries: CapabilityEntry[]; matrix: CapabilityMatrixRow[]; warnings: string[] };
export type CacheAlignment = {
  taskProvider: string | null;
  harnesses: {
    id: string; name: string; instructionDelivery: string; state: string; cacheTokens: string;
    cacheReadTokens: number | null; cacheCreationTokens: number | null; cacheTokenSource: string;
  }[];
};
export type CapabilityCall = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

const tokenCount = (value: number | null) => value == null ? '—' : new Intl.NumberFormat().format(value);
const deliveryLabel = (value: string) => value === 'cachedSystemPrompt'
  ? '已缓存的系统 Prompt'
  : value === 'messageInjection'
    ? '消息注入'
    : value;

function inventoryTable(data: CapabilityInventory | null, loading: boolean, failed: boolean): string {
  if (loading) return '<p class="capabilities-table-status" role="status">正在读取本地 Agent CLI 元数据…</p>';
  if (failed) return '<p class="capabilities-table-status" role="alert">无法读取能力清单，请刷新重试。</p>';
  if (!data?.harnesses.length) return '<p class="capabilities-table-status">未找到已安装的 Agent CLI。</p>';
  if (!data.matrix.length) return '<p class="capabilities-table-status">没有发现命令、集成、钩子、插件或技能。</p>';

  const entryByKey = new Map(data.entries.map(entry => [entry.harness + '\u0000' + entry.kind + '\u0000' + entry.name, entry]));
  const headings = data.harnesses.map(harness => `<th scope="col">${escape(harness.name)}</th>`).join('');
  const rows = data.matrix.map(row => {
    const states = row.states.map(cell => {
      const entry = entryByKey.get(cell.harness + '\u0000' + row.kind + '\u0000' + row.name);
      const command = entry?.command ? `<small class="capabilities-command">${escape(entry.command)}</small>` : '';
      const source = entry ? `<small class="capabilities-source">${escape(entry.source)}</small>` : '';
      const label = cell.state === 'native' ? 'Native' : cell.state === 'discovered' ? 'Discovered' : 'Missing';
      return `<td><span class="capabilities-state" data-state="${escape(cell.state)}">${label}</span>${command}${source}</td>`;
    }).join('');
    return `<tr><th scope="row"><span>${escape(row.name)}</span><small>${escape(row.kind)}</small></th>${states}</tr>`;
  }).join('');
  return `<div class="capabilities-table-scroll"><table class="capabilities-table" aria-label="能力对应关系">
    <thead><tr><th scope="col">能力</th>${headings}</tr></thead><tbody>${rows}</tbody>
  </table></div>${data.warnings.length ? `<p class="capabilities-table-status" role="status">${escape(data.warnings.join(' '))}</p>` : ''}`;
}

function cacheTable(data: CacheAlignment | null, loading: boolean, failed: boolean): string {
  if (loading) return '<p class="capabilities-table-status" role="status">正在读取缓存对应关系…</p>';
  if (failed) return '<p class="capabilities-table-status" role="alert">无法读取缓存对应关系，请刷新重试。</p>';
  if (!data?.harnesses.length) return '<p class="capabilities-table-status">未找到已安装的 Agent CLI。</p>';
  const rows = data.harnesses.map(harness => {
    const observed = harness.cacheTokens === 'observed';
    const stateLabel = harness.state === 'supported' ? 'Supported' : harness.state === 'partial' ? 'Partial' : harness.state;
    const read = observed ? tokenCount(harness.cacheReadTokens) : '未提供';
    const created = observed ? tokenCount(harness.cacheCreationTokens) : '未提供';
    return `<tr>
      <th scope="row">${escape(harness.name)}</th>
      <td>${escape(deliveryLabel(harness.instructionDelivery))}</td>
      <td><span class="capabilities-state" data-state="${escape(harness.state)}">${escape(stateLabel)}</span></td>
      <td><span class="capabilities-token-label" title="${escape(harness.cacheTokenSource)}">${observed ? '已观测' : '未提供'}</span><span class="capabilities-token-value">${escape(read)}</span></td>
      <td><span class="capabilities-token-label" title="${escape(harness.cacheTokenSource)}">${observed ? '已观测' : '未提供'}</span><span class="capabilities-token-value">${escape(created)}</span></td>
    </tr>`;
  }).join('');
  return `<div class="capabilities-table-scroll"><table class="capabilities-table capabilities-cache-table" aria-label="缓存对应关系">
    <thead><tr><th scope="col">Agent CLI</th><th scope="col">固定指令</th><th scope="col">对应关系</th><th scope="col">读取缓存</th><th scope="col">创建缓存</th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

/** Read-only Settings panel for local CLI capabilities and prompt-cache alignment. */
export function mount(host: HTMLElement, call: CapabilityCall, taskId?: string): () => void {
  let inventory: CapabilityInventory | null = null;
  let cache: CacheAlignment | null = null;
  let loading = true;
  let inventoryFailed = false;
  let cacheFailed = false;
  let disposed = false;
  let request = 0;
  const args = taskId ? { taskId } : {};
  const draw = () => {
    if (disposed) return;
    host.innerHTML = `<div class="settings-group capabilities-panel" aria-labelledby="capabilities-heading">
      <div class="capabilities-panel-head"><div><strong id="capabilities-heading">能力与缓存对应关系</strong><small>来自本地 Agent CLI 配置和用量记录的只读元数据。</small></div>
        <button type="button" class="secondary-button capabilities-refresh" ${loading ? 'disabled' : ''}>${icon('refresh')}Refresh</button>
      </div>
      <section class="capabilities-section" aria-labelledby="capabilities-inventory-heading">
        <h3 id="capabilities-inventory-heading">能力清单</h3>
        ${inventoryTable(inventory, loading && !inventory, inventoryFailed)}
      </section>
      <section class="capabilities-section" aria-labelledby="capabilities-cache-heading">
        <h3 id="capabilities-cache-heading">缓存对应关系</h3>
        ${cacheTable(cache, loading && !cache, cacheFailed)}
        <p class="capabilities-note">${preview ? 'Browser preview values are samples.' : '计数来自本地用量记录。'} No prompt text or cache key is shown.</p>
      </section>
    </div>`;
  };
  const refresh = async () => {
    if (disposed || loading && (inventory || cache)) return;
    loading = true;
    inventoryFailed = false;
    cacheFailed = false;
    const current = ++request;
    draw();
    const results = await Promise.allSettled([
      call<CapabilityInventory>('capabilities_inventory', args),
      call<CacheAlignment>('cache_alignment', args),
    ]);
    if (disposed || current !== request) return;
    if (results[0].status === 'fulfilled') inventory = results[0].value;
    else inventoryFailed = true;
    if (results[1].status === 'fulfilled') cache = results[1].value;
    else cacheFailed = true;
    loading = false;
    draw();
  };
  const onClick = (event: MouseEvent) => {
    if ((event.target as Element | null)?.closest('.capabilities-refresh')) void refresh();
  };
  host.addEventListener('click', onClick);
  draw();
  void refresh();
  return () => {
    disposed = true;
    request++;
    host.removeEventListener('click', onClick);
  };
}

