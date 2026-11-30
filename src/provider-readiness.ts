import { call } from './bridge';
import { errorText } from './error-text';
interface Readiness { installed: boolean; acpReady: boolean; sessionReady: boolean; state: string; message: string; }
/** Explicit, metadata-only connection check. Installation alone cannot establish sign-in. */
export function mountProviderReadiness(host: HTMLElement): () => void {
  let disposed = false, pending = false;
  host.classList.add('provider-readiness');
  host.innerHTML = '<div><span role="status">尚未检查连接</span><button type="button" class="secondary-button">检查连接</button></div><p hidden></p>';
  const status = host.querySelector<HTMLElement>('[role="status"]')!;
  const button = host.querySelector<HTMLButtonElement>('button')!;
  const detail = host.querySelector<HTMLParagraphElement>('p')!;
  const check = async () => {
    if (pending || disposed) return;
    pending = true; button.disabled = true; button.textContent = '检查中…';
    status.textContent = '正在启动 ACP…'; detail.hidden = true;
    try {
      const result = await call<Readiness>('provider_check_connection', {provider:'antigravity'});
      if (disposed) return;
      status.textContent = result.sessionReady ? '连接就绪' : result.state === 'authenticationRequired' ? '需要登录' : !result.installed ? '找不到 ACP 可执行文件' : result.acpReady ? '会话不可用' : 'ACP 启动失败';
      detail.textContent = result.message; detail.hidden = false;
    } catch (error) { if (!disposed) { status.textContent = '无法检查连接'; detail.textContent = errorText(error); detail.hidden = false; } }
    finally { pending = false; if (!disposed) { button.disabled = false; button.textContent = '再次检查'; } }
  };
  button.addEventListener('click', check);
  return () => { disposed = true; button.removeEventListener('click', check); };
}
