import type { VoicePillCapture } from './voice-pill.ts';

const QUIET_INPUT_MS = 3000;
const RECORD_AGAIN = /record again/i;
const PERMISSION_HINT_SECONDS = 3;
const STILL_TRANSCRIBING_SECONDS = 10;
/** Review puts the source on its own line rather than joining it to the instruction. */
const SOURCE_LINE = '\n';
const SOURCE_PART = ' · ';
const duration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export interface VoiceCopyElements {
  pill: HTMLElement; label: HTMLElement; context: HTMLElement; transcript: HTMLElement;
  clock: HTMLElement; meter: HTMLMeterElement;
}

export function recoveryPhase(c: VoicePillCapture) { return c.phase === 'error' || c.phase === 'review'; }

export function statusText(c: VoicePillCapture, waiting: number, quiet: boolean) {
    switch (c.phase) {
      case 'starting':
        if (waiting >= PERMISSION_HINT_SECONDS) return '请检查麦克风权限';
        return '正在启动麦克风…';
      case 'recording':
        if (quiet) return '未检测到声音 · 请检查麦克风';
        return '正在录音';
      case 'transcribing':
        // A first local use loads the model, so the same slow reminder covers it.
        if (waiting >= STILL_TRANSCRIBING_SECONDS) return `正在转录 · ${duration(waiting)}`;
        return c.local ? '正在本机转录…' : 'Transcribing…';
      case 'review': return c.message || '草稿已更改，可以插入转录文字。';
      case 'error': return c.message || '听写失败。';
    }
  }

export function sourceText(c: VoicePillCapture, waiting: number) {
    const source = c.source ?? '';
    if (c.phase === 'starting') {
      if (waiting >= PERMISSION_HINT_SECONDS) return '请查看系统的麦克风权限提示。';
      return '正在检查语音配置及麦克风权限…';
    }
    if (c.phase === 'recording' || c.phase === 'transcribing') {
      return c.local ? `音频留在此设备 · ${source}` : `音频将发送到 ${source}`;
    }
    if (c.phase === 'error') {
      // Said once: native's message often already explains Record again, and then the context doesn't repeat it.
      const told = RECORD_AGAIN.test(c.message ?? '');
      if (!c.captureId || c.retryable === false) return '重新录音将使用当前设置。';
      const settings = told ? '' : ' 更新设置后，请重新录音。';
      if (c.local) {
        const action = c.attempted ? '重试将再次转录' : '选择“转录录音”将转录';
        return `${action}，在本机使用 ${source}。${settings}`;
      }
      let action = '选择“转录录音”会将录音发送';
      if (c.attempted) action = '重试会重新发送';
      return `${action}到 ${source}。${settings}`;
    }
    if (c.transcript?.trim()) {
      return `在草稿中定位光标或选中文字，再选择“插入到光标处”。${SOURCE_LINE}${source}`;
    }
    return `准备好后可以重新录音。${SOURCE_LINE}${source}`;
  }

export function captureView(c: VoicePillCapture, phaseStartedAt: number, hintUntil: number, hintText: string) {
    const waiting = Math.floor((Date.now() - phaseStartedAt) / 1000);
    const quiet = c.zeroSince !== undefined && c.elapsedMs - c.zeroSince >= QUIET_INPUT_MS;
    const text = Date.now() < hintUntil ? hintText : statusText(c, waiting, quiet);
    return { waiting, quiet, text, source: sourceText(c, waiting) };
  }

/**
 * The context line, with the source's parts (profile, model, host) each kept whole so a name like `whisper-1`
 * never breaks inside; a source after a line break gets its own line. Text content is unchanged.
 */
function paintContext(context: HTMLElement, text: string, source: string) {
  context.title = text; context.textContent = text;
  const at = source ? text.lastIndexOf(source) : -1;
  if (at < 0) return;
  const wrap = document.createElement('span');
  wrap.className = 'voice-source';
  wrap.toggleAttribute('data-own-line', text.slice(0, at).endsWith(SOURCE_LINE));
  source.split(SOURCE_PART).forEach((part, index) => {
    if (index) wrap.append(SOURCE_PART);
    const piece = document.createElement('span'); piece.className = 'voice-source-part'; piece.textContent = part;
    wrap.append(piece);
  });
  context.replaceChildren(text.slice(0, at), wrap, text.slice(at + source.length));
}

export function paintCopy(elements: VoiceCopyElements, c: VoicePillCapture, view: CaptureView) {
    const { pill, label, context, transcript } = elements;
    label.textContent = view.text;
    if (context.title !== view.source || !context.firstChild) paintContext(context, view.source, c.source ?? '');
    transcript.hidden = c.phase !== 'review' || !c.transcript?.trim();
    transcript.textContent = c.transcript ?? '';
    const description = [view.text, view.source];
    if (c.phase === 'transcribing') {
      description.push(`已录制 ${duration(c.elapsedMs / 1000)}，已等待 ${duration(view.waiting)}。`);
      description.push('可以继续输入。选择“取消”将放弃此录音。');
    }
    if (c.phase === 'recording' && view.quiet) {
      description.push(`已有 ${QUIET_INPUT_MS / 1000} 秒未检测到麦克风输入，请检查麦克风。`);
    }
    if (c.phase === 'recording' && c.maxSeconds) description.push(`最多录制 ${c.maxSeconds} 秒。`);
    pill.setAttribute('aria-description', description.join(' '));
  }

export function paintTime(elements: VoiceCopyElements, c: VoicePillCapture, waiting: number) {
    const { meter, clock } = elements;
    meter.hidden = c.phase !== 'recording';
    if (c.phase === 'recording') {
      const level = Math.max(0, Math.min(1, c.level));
      meter.value = level;
      meter.setAttribute('aria-valuetext', `麦克风输入音量 ${Math.round(level * 100)}%`);
    }
    clock.hidden = recoveryPhase(c);
    let text = duration(waiting), description = `已等待麦克风 ${text}。`;
    if (c.phase === 'recording' || c.phase === 'transcribing') {
      text = duration(c.elapsedMs / 1000);
      description = `已录制 ${text}`;
      if (c.phase === 'transcribing') description += `，已等待转录 ${duration(waiting)}`;
      else if (c.maxSeconds) description += `，上限 ${duration(c.maxSeconds)}`;
      description += '。';
      // The limit matters only while it can still stop the recording.
      if (c.phase === 'recording' && c.maxSeconds) text += ` / ${duration(c.maxSeconds)}`;
    }
    clock.textContent = text; clock.setAttribute('aria-label', description);
  }

export type CaptureView = ReturnType<typeof captureView>;

export function voiceAnnouncement(c: VoicePillCapture, view: CaptureView) {
    let status = view.text;
    if (recoveryPhase(c)) {
      status += ` ${view.source}`;
      if (c.phase === 'review' && c.transcript?.trim()) status += ' 转录文字已显示在下方。';
    } else if (c.phase === 'transcribing') {
      status = 'Transcribing…';
      if (view.waiting >= STILL_TRANSCRIBING_SECONDS) {
        status = '正在转录，可继续输入。选择“取消”将放弃此录音。';
      }
    } else if (c.phase === 'recording' && view.quiet) status = '无声音输入';
    return status;
  }
