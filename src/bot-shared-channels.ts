import type { Bot } from './bots';
import { botAvatarHtml } from './bot-avatars';
import { escape, icon } from './dom';
import { WORKING_LABELS } from './bot-thread';
import { errorText } from './error-text';

export interface SharedChannelSummary {
  id: string;
  name: string;
  memberIds: string[];
  leadBotId: string | null;
  archived: boolean;
  updatedAt: number;
}
export interface SharedChannelMessage {
  id: string;
  kind: 'user' | 'reply' | 'assigned';
  authorBotId: string | null;
  text: string;
  status: 'Queued' | 'In progress' | 'Completed' | 'Failed' | 'Stopped' | null;
  createdAt: number;
}
const MESSAGE_STATUS: Record<NonNullable<SharedChannelMessage['status']>, string> = {
  Queued: '排队中', 'In progress': '进行中', Completed: '已完成', Failed: '失败', Stopped: '已停止',
};

export interface SharedChannelDetail extends SharedChannelSummary {
  messages: SharedChannelMessage[];
  activeBotIds: string[];
  /** Older history exists beyond the latest page returned. */
  hasMore?: boolean;
}
export interface SharedChannelUiOptions {
  call<T>(command: string, args?: Record<string, unknown>): Promise<T>;
  bots: Bot[];
  modal(title: string, body: string, cls?: string): HTMLDialogElement;
  closeModal(): void;
  changed(): Promise<void>;
  openChannel(channelId: string): void;
  notify(text: string): void;
  notifyError?(text: string): void;
}

const channelName = (name: string) => `#${name.replace(/^#+/, '')}`;

function faces(ids: string[], bots: Bot[], cls = ''): string {
  const members = ids.map(id => bots.find(bot => bot.id === id)).filter((bot): bot is Bot => Boolean(bot));
  if (!members.length) return `<span class="bc-empty-face" aria-hidden="true">${icon('bot')}</span>`;
  const shown = members.length > 4 ? members.slice(0, 3) : members;
  return `<span class="bc-faces ${cls}" aria-label="${escape(members.map(bot => bot.name).join(', '))}">${shown.map(bot => botAvatarHtml(bot.avatar, bot.name, 'bc-face', bot.color)).join('')}${members.length > 4 ? `<span class="bc-face-count">+${members.length - 3}</span>` : ''}</span>`;
}

export function channelFaceCluster(ids: string[], bots: Bot[]): string { return faces(ids, bots, 'bc-cluster'); }

export function createChannelBody(bots: Bot[]): string {
  return `<form class="bc-create-form"><p class="dialog-description">供多个 Bot 共用的对话。</p>
    <label class="field-label" for="bc-new-name">频道名称</label><input id="bc-new-name" name="name" type="text" maxlength="48" autocomplete="off" required placeholder="例如：上线准备">
    <fieldset class="bc-member-list"><legend>Bot</legend>${bots.map(bot => `<label><input type="checkbox" name="member" value="${escape(bot.id)}">${botAvatarHtml(bot.avatar, bot.name, 'bc-pick-face', bot.color)}<span>${escape(bot.name)}</span></label>`).join('')}</fieldset>
    <div class="dialog-footer"><button type="button" class="secondary-button" data-shared-action="cancel">取消</button><button type="submit" class="primary-button">创建频道</button></div></form>`;
}

export function openCreateChannel(options: SharedChannelUiOptions): void {
  const dialog = options.modal('新建频道', createChannelBody(options.bots), 'bot-shared-dialog');
  const form = dialog.querySelector<HTMLFormElement>('.bc-create-form')!;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form), name = String(data.get('name') ?? '').trim().replace(/^#+/, '');
    if (!name) return;
    const memberIds = [...form.querySelectorAll<HTMLInputElement>('input[name=member]:checked')].map(input => input.value);
    void options.call<SharedChannelSummary>('bot_shared_channel_create', { name, memberIds }).then(async channel => {
      await options.changed();
      options.closeModal();
      options.openChannel(channel.id);
    }).catch(error => (options.notifyError ?? options.notify)(errorText(error)));
  });
  dialog.querySelector('[data-shared-action="cancel"]')?.addEventListener('click', options.closeModal);
}

function messageHtml(message: SharedChannelMessage, bots: Bot[]): string {
  if (message.kind === 'assigned') {
    const bot = bots.find(item => item.id === message.authorBotId);
    return `<div class="bc-assigned" role="note" data-message-id="${escape(message.id)}"><span>已分配给 ${escape(bot?.name ?? 'bot')}</span>${message.status ? `<small>${escape(MESSAGE_STATUS[message.status] ?? message.status)}</small>` : ''}</div>`;
  }
  const bot = message.authorBotId ? bots.find(item => item.id === message.authorBotId) : undefined;
  const name = bot?.name ?? (message.kind === 'user' ? 'You' : 'Bot');
  // Assignment rows and the working row already show progress; a post only flags what needs the user.
  const marker = message.status === 'Failed' || message.status === 'Stopped' ? `<small class="bc-message-status">${escape(MESSAGE_STATUS[message.status] ?? message.status)}</small>` : '';
  return `<article class="bc-message ${message.kind === 'user' ? 'from-user' : 'from-bot'}" data-message-id="${escape(message.id)}" ${bot?.color ? `style="--bot-color:${escape(bot.color)}"` : ''}>
    ${bot ? botAvatarHtml(bot.avatar, bot.name, 'bc-message-avatar', bot.color) : ''}<div class="bc-message-main"><header><strong>${escape(name)}</strong>${marker}</header><div class="bc-message-text markdown" data-message-id="${escape(message.id)}"></div></div></article>`;
}

function workingHtml(channel: SharedChannelDetail, bots: Bot[]): string {
  const ids = channel.activeBotIds;
  if (!ids.length) return '';
  const names = ids.map(id => bots.find(bot => bot.id === id)?.name).filter(Boolean) as string[];
  const label = names.length > 1 ? `${names.slice(0, -1).join(', ')} 和 ${names.at(-1)} 正在处理` : `${names[0] ?? '一个 Bot'} 正在处理`;
  return `<div class="bc-working bot-working" data-shimmer><span class="bc-working-faces">${faces(ids, bots)}</span><span class="bot-working-label">${escape(WORKING_LABELS[0])}</span><span class="bc-working-status sr-only" role="status">${escape(label)}</span></div>`;
}

export function sharedChannelThreadHtml(channel: SharedChannelDetail, bots: Bot[]): string {
  const members = channel.memberIds.map(id => bots.find(bot => bot.id === id)).filter((bot): bot is Bot => Boolean(bot));
  const empty = channel.messages.length === 0;
  const messages = channel.messages.map(message => messageHtml(message, bots)).join('');
  return `<section class="bc-channel" data-channel-id="${escape(channel.id)}">
    <header class="bc-header"><span class="bc-title">${channelFaceCluster(channel.memberIds, bots)}<span class="bc-member-names">${escape(members.map(bot => bot.name).join(', ') || '暂无成员')}</span></span>${channel.archived ? '' : `<button type="button" class="icon-button bc-settings" data-action="shared-channel-settings" aria-label="频道设置">${icon('settings')}</button>`}</header>
    ${channel.archived ? '<div class="bc-archived" role="status">频道已删除，仅供预览。</div>' : ''}
    <div class="bc-history" aria-label="频道消息">${channel.hasMore ? '<button type="button" class="secondary-button bc-earlier" data-shared-action="earlier">显示较早的消息</button>' : ''}${empty ? `<div class="bc-empty">${channelFaceCluster([], bots)}<p>${members.length ? '暂无消息。可用 @ 提及 Bot，或发消息给负责人。' : '请在频道设置中添加 Bot。'}</p></div>` : messages}${workingHtml(channel, bots)}</div>
  </section>`;
}

export function sharedChannelActionsHtml(channel: SharedChannelDetail, bots: Bot[]): string {
  if (channel.archived) return '<div class="bc-channel-actions"><span role="status">频道已删除 · 仅供预览</span></div>';
  // A stopped or failed post can run again; the thread above already says who is working.
  const stopped = [...channel.messages].reverse().find(message => (message.status === 'Stopped' || message.status === 'Failed') && message.kind === 'user');
  const members = channel.memberIds.map(id => bots.find(bot => bot.id === id)).filter((bot): bot is Bot => Boolean(bot));
  const queued = channel.messages.filter(message => message.kind === 'assigned' && message.status === 'Queued').map(message => message.authorBotId ?? '');
  const busy = [...new Set([...channel.activeBotIds, ...queued])].map(id => bots.find(bot => bot.id === id)?.name ?? 'bot');
  const stop = busy.length ? `<button type="button" class="secondary-button" data-shared-action="stop">${escape(`停止 ${busy.length > 1 ? `${busy.slice(0, -1).join(', ')} and ${busy.at(-1)}` : busy[0]}`)}</button>` : '';
  const stoppedRow = stopped && members.length ? `<span>${stopped.status === 'Failed' ? '此消息处理失败。' : '此消息已停止处理。'}</span><button type="button" class="secondary-button" data-shared-action="continue" data-message="${escape(stopped.id)}">继续</button><button type="button" class="secondary-button" data-shared-action="reassign-toggle" aria-expanded="false">重新分配 ${icon('down')}</button><div class="bc-reassign-menu" hidden>${members.map(bot => `<button type="button" data-shared-action="reassign" data-message="${escape(stopped.id)}" data-bot="${escape(bot.id)}">${botAvatarHtml(bot.avatar, bot.name, 'bc-pick-face', bot.color)}${escape(bot.name)}</button>`).join('')}</div>` : '';
  return stop || stoppedRow ? `<div class="bc-channel-actions" role="group" aria-label="频道活动">${stop}${stoppedRow}</div>` : '';
}

export function sharedChannelComposerHtml(channel: SharedChannelDetail): string {
  if (channel.archived || !channel.memberIds.length) return '';
  return `<form id="shared-channel-composer" class="composer bc-composer"><textarea id="shared-channel-prompt" name="text" aria-label="给频道发消息" aria-description="Enter 发送，Shift + Enter 换行。" rows="2" placeholder="给 ${escape(channelName(channel.name))} 发消息…最多可 @ 两个 Bot"></textarea><div class="composer-toolbar"><span></span><button type="submit" class="send-button" title="发送消息" aria-label="发送消息">${icon('arrow')}</button></div></form>`;
}

async function editChannel(options: SharedChannelUiOptions, channel: SharedChannelDetail): Promise<void> {
  const selected = new Set(channel.memberIds);
  const fields = options.bots.map(bot => `<label><input type="checkbox" name="member" value="${escape(bot.id)}" ${selected.has(bot.id) ? 'checked' : ''}>${botAvatarHtml(bot.avatar, bot.name, 'bc-pick-face', bot.color)}<span>${escape(bot.name)}</span></label>`).join('');
  const dialog = options.modal('频道设置', `<form class="bc-settings-form"><label class="field-label" for="bc-edit-name">名称</label><input id="bc-edit-name" name="name" value="${escape(channel.name)}" maxlength="48" required>
    <fieldset class="bc-member-list"><legend>成员</legend>${fields || '<p>暂无可用 Bot。</p>'}</fieldset><label class="field-label" for="bc-lead">负责人</label><select id="bc-lead" name="lead">${channel.memberIds.map(id => options.bots.find(bot => bot.id === id)).filter((bot): bot is Bot => Boolean(bot)).map((bot, index) => `<option value="${escape(bot.id)}" ${bot.id === channel.leadBotId || (!channel.leadBotId && index === 0) ? 'selected' : ''}>${escape(bot.name)}</option>`).join('')}</select>
    <div class="dialog-footer"><button type="button" class="secondary-button" data-shared-action="settings-cancel">取消</button><button type="submit" class="primary-button">保存</button></div></form>`, 'bot-shared-dialog');
  const form = dialog.querySelector<HTMLFormElement>('.bc-settings-form')!;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form), memberIds = [...form.querySelectorAll<HTMLInputElement>('input[name=member]:checked')].map(input => input.value);
    const requestedLead = String(data.get('lead') ?? '');
    const leadBotId = memberIds.includes(requestedLead) ? requestedLead : memberIds[0] ?? null;
    const save = form.querySelector<HTMLButtonElement>('button[type="submit"]'); if (save) save.disabled = true;
    void options.call('bot_shared_channel_update', { channelId: channel.id, name: String(data.get('name') ?? ''), memberIds, leadBotId }).then(async () => {
      options.closeModal();
      await options.changed();
    }).catch(error => (options.notifyError ?? options.notify)(errorText(error))).finally(() => { if (save?.isConnected) save.disabled = false; });
  });
  dialog.querySelector('[data-shared-action="settings-cancel"]')?.addEventListener('click', options.closeModal);
}

export async function openSharedChannel(channelId: string, options: SharedChannelUiOptions): Promise<void> {
  options.openChannel(channelId);
}

export async function openSharedChannelSettings(channelId: string, options: SharedChannelUiOptions): Promise<void> {
  try { await editChannel(options, await options.call<SharedChannelDetail>('bot_shared_channel_detail', { channelId })); }
  catch (error) { (options.notifyError ?? options.notify)(errorText(error)); }
}

