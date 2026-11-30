import { call } from './bridge';

interface SupportDetails { version: string; platform: string; architecture: string; }

/** Fetch only when expanded; copying is explicit and the exact text stays visible. */
export function mountSupportDetails(host: HTMLDetailsElement): () => void {
  const output = host.querySelector<HTMLTextAreaElement>('textarea')!;
  const copy = host.querySelector<HTMLButtonElement>('.support-copy')!;
  const retry = host.querySelector<HTMLButtonElement>('.support-retry')!;
  const status = host.querySelector<HTMLElement>('[role="status"]')!;
  let disposed = false, loading = false, loaded = false, copying = false;

  async function load(): Promise<void> {
    if (disposed || loaded || loading || !host.open) return;
    loading = true; retry.hidden = true; status.textContent = '正在加载应用信息…';
    try {
      const data = await call<SupportDetails>('support_details');
      if (disposed) return;
      output.value = `PandaCode: ${data.version}\nPlatform: ${data.platform}\nArchitecture: ${data.architecture}`;
      loaded = true; copy.disabled = false; status.textContent = '';
    } catch {
      if (!disposed) { status.textContent = '无法加载应用信息。'; retry.hidden = false; }
    } finally { loading = false; }
  }
  async function copyDetails(): Promise<void> {
    if (!loaded || disposed || copying) return;
    copying = true; copy.setAttribute('aria-busy', 'true');
    try {
      await navigator.clipboard.writeText(output.value);
      if (!disposed) status.textContent = '已复制应用信息，可以粘贴到求助内容中。';
    } catch {
      if (!disposed) {
        output.focus(); output.select();
        status.textContent = '可用快捷键复制已选中的应用信息。';
      }
    } finally { copying = false; copy.removeAttribute('aria-busy'); }
  }
  host.addEventListener('toggle', load); retry.addEventListener('click', load); copy.addEventListener('click', copyDetails);
  return () => { disposed = true; host.removeEventListener('toggle', load); retry.removeEventListener('click', load); copy.removeEventListener('click', copyDetails); };
}
