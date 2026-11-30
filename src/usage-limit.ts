/** Usage limits hit by a task's run: the composer banner and when a limit counts as current. */
import { escape, icon } from './dom';
import type { Session } from './types';

const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/** A limit is current until its reset passes; one with an unknown reset stays until resolved. */
export function limitActive(task: Pick<Session, 'limitedAt' | 'limitedUntil'>, now = Date.now()): boolean {
  return Boolean(task.limitedAt) && (task.limitedUntil == null || task.limitedUntil > now);
}

export function resetTime(until: number, now = Date.now()): string {
  const sameDay = new Date(until).toDateString() === new Date(now).toDateString();
  return (sameDay ? time : day).format(until);
}

export function resetLabel(until: number | null | undefined, now = Date.now()): string {
  return until ? `Resets ${resetTime(until, now)}` : 'Reset time not reported';
}

/** Banner above the composer for a limited task that is not running. `alternatives` are the
 *  harness's other named connections, offered as Continue on <name> (never automatic). A `held`
 *  team retries at the reset by itself, so it offers no Resume at reset. */
export function limitBanner(task: Session, now = Date.now(), alternatives: { id: string; name: string }[] = [], held = false): string {
  if (!task.limitedAt) return '';
  const passed = task.limitedUntil != null && task.limitedUntil <= now;
  const status = passed ? 'The usage limit has reset' : `Usage limit reached · ${resetLabel(task.limitedUntil, now)}`;
  const toggle = task.limitedUntil && !passed && !held
    ? `<label class="limit-resume"><input type="checkbox" class="limit-resume-switch" ${task.resumeAtReset ? 'checked' : ''}><span>重置用量后恢复</span></label>` : '';
  return `<section class="limit-banner" aria-label="用量上限" data-passed="${passed}">${icon('alert')}<span class="limit-status" role="status">${escape(status)}</span>${toggle}
    <button type="button" class="limit-continue" data-action="limit-continue">现在继续</button>${passed ? '' : alternatives.map(c => `<button type="button" class="limit-continue" data-action="limit-switch" data-connection="${escape(c.id)}">在 ${escape(c.name)} 上继续</button>`).join('')}<button type="button" class="icon-button" data-action="limit-dismiss" aria-label="关闭用量上限提示" title="关闭提示">${icon('close')}</button></section>`;
}
