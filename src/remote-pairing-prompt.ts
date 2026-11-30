/* Scoped pairing (src-tauri/src/remote/grants.rs): the prompt shown when a device asks for
 * access to this computer for the first time, with the shared grant types. Mounted once by
 * main.ts; Settings → Remote access lists the same devices. */
import './remote-pairing-prompt.css';
import { escape } from './dom';
import type { RemoteHost } from './remote-types';
import { errorText } from './error-text';

export type GrantScope = 'pending' | 'view' | 'control' | 'full' | 'blocked';
export interface DeviceGrant { deviceId: string; name: string; platform: string; fingerprint: string; scope: GrantScope; online: boolean; requested: boolean }
export interface PairCode { code: string; scope: GrantScope; expiresAt: number }
export interface DevicePending { deviceId: string; name: string; fingerprint: string }

export const APPROVE_SCOPES: { id: GrantScope; label: string }[] = [
  { id: 'view', label: '仅查看' },
  { id: 'control', label: '控制' },
  { id: 'full', label: '完全访问' },
];
export const SCOPE_LABELS: Record<GrantScope, string> = { pending: '等待批准', view: '仅查看', control: '控制', full: '完全访问', blocked: '已屏蔽' };
export const SCOPE_HELP = '仅查看：可以查看任务、更改和 Diff。控制：还可发送 Prompt、停止任务和答复审批。完全访问：还可启动任务、合并 PR 和给 Bot 发消息。屏蔽：拒绝设备访问。';

/** The first 16 hex digits of a key fingerprint in groups of four, to compare by eye on both computers. */
export function groupFingerprint(fingerprint: string): string {
  return (fingerprint.slice(0, 16).match(/.{1,4}/g) ?? []).join(' ');
}

const options = (selected: GrantScope) => APPROVE_SCOPES.map(scope => `<option value="${scope.id}"${scope.id === selected ? ' selected' : ''}>${scope.label}</option>`).join('');

export function mountPairingPrompt(host: RemoteHost): () => void {
  const stack = document.createElement('div');
  stack.className = 'pairing-prompts';
  stack.setAttribute('aria-label', '请求访问的设备');
  document.body.append(stack);
  const card = (deviceId: string) => [...stack.children].find((child): child is HTMLElement => child instanceof HTMLElement && child.dataset.device === deviceId);
  const show = (pending: DevicePending) => {
    card(pending.deviceId)?.remove();
    const element = document.createElement('section');
    element.className = 'pairing-prompt';
    element.dataset.device = pending.deviceId;
    element.setAttribute('role', 'alert');
    element.innerHTML = `<div class="pairing-prompt-text"><strong>${escape(pending.name || '一台设备')} 请求访问此电脑</strong><small>设备密钥为 <code>${escape(groupFingerprint(pending.fingerprint))}</code>。请确认与该设备上显示的密钥一致后再批准。</small></div>
      <div class="pairing-prompt-actions"><select aria-label="${escape(pending.name)} 的访问权限">${options('control')}</select><button type="button" class="primary-button" data-approve>批准</button><button type="button" class="secondary-button" data-block>阻止</button><button type="button" class="secondary-button" data-later aria-label="稍后处理">稍后</button></div>`;
    stack.append(element);
  };
  stack.addEventListener('click', event => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    const element = target?.closest<HTMLElement>('.pairing-prompt');
    const deviceId = element?.dataset.device;
    if (!target || !element || !deviceId) return;
    if (target.hasAttribute('data-later')) { element.remove(); return; }
    const scope = target.hasAttribute('data-block') ? 'blocked' : element.querySelector('select')!.value;
    target.disabled = true;
    void host.call('remote_set_device_grant', { deviceId, scope }).then(() => element.remove(), error => { target.disabled = false; (host.notifyError ?? host.notify)(errorText(error)); });
  });
  const unlisten: Promise<() => void>[] = [
    host.listen('remote://device-pending', (pending: DevicePending) => { if (pending?.deviceId) show(pending); }),
    host.listen('remote://device-grants', (grants: DeviceGrant[]) => {
      if (Array.isArray(grants)) for (const element of [...stack.children]) if (grants.some(grant => grant.deviceId === (element as HTMLElement).dataset.device && grant.scope !== 'pending')) element.remove();
    }),
  ];
  return () => { for (const u of unlisten) void u.then(fn => fn(), () => undefined); stack.remove(); };
}
