import { escape, icon } from './dom.ts';
import { languageName } from './voice-model-browser.ts';
import type { VoiceLocalModel } from './voice-types.ts';

/** A model test in progress or finished; only ever shown on its own card, never written to a draft. */
export interface ModelTest { modelId: string; phase: 'recording' | 'transcribing' | 'done' | 'error'; text?: string }

export interface ModelCardView {
  selectedLanguages: readonly string[];
  /** In-flight actions keyed `download:<id>`, `cancel:<id>`, `select:<id>`, `delete:<id>`. */
  pending: ReadonlySet<string>;
  confirmingDelete?: string;
  test?: ModelTest;
  errors: ReadonlyMap<string, string>;
  /** Local models cannot run on this computer: downloads stay disabled. */
  unsupported?: boolean;
  /** The name of the model downloading or verifying now; other downloads wait for it. */
  busyWith?: string;
}

// The catalog still owns the model IDs, weight files and benchmark metadata.
const MODEL_DESCRIPTIONS_ZH = new Map([
  ['handy-computer/parakeet-unified-en-0.6b-gguf', '仅支持英语的 6 亿参数 Parakeet，支持流式转录，适合日常听写。'],
  ['handy-computer/nemotron-3.5-asr-streaming-0.6b-gguf', 'NVIDIA 的 6 亿参数流式转录模型，支持欧亚 28 种语言，能自动检测语言。'],
  ['handy-computer/canary-180m-flash-gguf', '1.8 亿参数 Canary，支持英语、德语、西班牙语和法语。运行快，支持翻译。'],
  ['handy-computer/cohere-transcribe-03-2026-gguf', 'Cohere 的 20 亿参数模型，支持意大利语、希腊语、波兰语、阿拉伯语、日语和越南语等 14 种语言。'],
  ['handy-computer/whisper-medium-gguf', 'OpenAI 的中等规模 Whisper，支持 99 种语言及语言检测和翻译。在 CPU 上较慢。'],
  ['handy-computer/Voxtral-Mini-4B-Realtime-2602-gguf', 'Mistral 的 40 亿参数 Voxtral，支持 13 种语言的流式转录。在 Apple Silicon 或独立 GPU 上速度更好。'],
  ['handy-computer/parakeet-ultra-gguf', 'Moondream 重新训练的 Parakeet TDT v3，支持 25 种欧洲语言。在噪声和长录音中更准确。'],
  ['handy-computer/parakeet-tdt-0.6b-v3-gguf', 'NVIDIA 的 6 亿参数 Parakeet TDT v3，支持 25 种欧洲语言和语言检测，运行速度快。'],
  ['handy-computer/parakeet-tdt-0.6b-v2-gguf', 'NVIDIA 的 6 亿参数 Parakeet TDT v2，仅支持英语，速度快且准确。'],
  ['handy-computer/Qwen3-ASR-0.6B-gguf', '阿里巴巴的 6 亿参数 Qwen3-ASR 支持普通话、粤语等 30 种语言，可检测语言。'],
  ['handy-computer/Fun-ASR-MLT-Nano-2512-gguf', '8 亿参数 Fun-ASR，支持 31 种语言，以欧亚语言为主。目录中日语错误率最低。'],
  ['handy-computer/canary-1b-v2-gguf', 'NVIDIA 的 10 亿参数 Canary v2，支持 25 种欧洲语言及与英语的双向翻译。'],
  ['handy-computer/canary-qwen-2.5b-gguf', 'NVIDIA 的 25 亿参数 Canary-Qwen，仅支持英语，准确度高，无 GPU 时较慢。'],
  ['handy-computer/cohere-transcribe-arabic-07-2026-gguf', 'Cohere 的 20 亿参数模型，针对阿拉伯语调优，也能转录英语。'],
  ['handy-computer/Fun-ASR-Nano-2512-gguf', '8 亿参数 Fun-ASR，支持普通话、英语和日语。'],
  ['handy-computer/gigaam-v3-e2e-ctc-gguf', '仅支持俄语的 GigaAM v3 CTC。转录很快，输出带标点的规范文本。'],
  ['handy-computer/gigaam-v3-e2e-rnnt-gguf', '仅支持俄语的 GigaAM v3 RNN-T。输出带标点的规范文本，速度低于 CTC 版本。'],
  ['handy-computer/granite-speech-5.0-470m-turboctc-gguf', '仅支持英语的 4.7 亿参数 IBM Granite Speech 5.0，使用 CTC 解码器，在 GPU 上尤其快。'],
  ['handy-computer/granite-speech-4.1-2b-gguf', 'IBM 的 20 亿参数 Granite Speech 4.1，支持英语、法语、德语、西班牙语、葡萄牙语和日语，可翻译。'],
  ['handy-computer/parakeet-tdt_ctc-110m-gguf', '仅支持英语的 1.1 亿参数 Parakeet。下载较小，CPU 转录也很快。'],
  ['handy-computer/multitalker-parakeet-streaming-0.6b-v1-gguf', '仅支持英语的流式 Parakeet，适合有重叠发言的会议。'],
  ['handy-computer/Qwen3-ASR-1.7B-gguf', '阿里巴巴的 17 亿参数 Qwen3-ASR，支持普通话、粤语等 30 种语言。在 Apple Silicon 或 GPU 上速度更好。'],
  ['handy-computer/SenseVoiceSmall-gguf', '支持普通话、英语、日语和韩语的小型快速模型。也支持粤语，粤语识别准确率较低。'],
  ['handy-computer/Voxtral-Mini-3B-2507-gguf', 'Mistral 的 30 亿参数 Voxtral Mini，支持 8 种语言和翻译。在 Apple Silicon 或 GPU 上速度更好。'],
  ['handy-computer/whisper-small-gguf', '小型 OpenAI Whisper，支持 99 种语言，以及语言检测和翻译。'],
  ['handy-computer/whisper-large-v3-turbo-gguf', '更快的精简版 Whisper Large v3，支持 100 种语言及语言检测，无 GPU 时较慢。'],
  ['handy-computer/Breeze-ASR-25-gguf', '针对台湾普通话和英语混说调优的 Whisper。输出繁体字，不加标点。'],
  ['handy-computer/whisper-large-v3-gguf', 'OpenAI 的 Whisper Large v3，支持 100 种语言，以及语言检测和翻译，适合在 GPU 上使用。'],
  ['handy-computer/canary-1b-flash-gguf', 'NVIDIA 的 10 亿参数 Canary Flash，支持英语、德语、西班牙语和法语转录及翻译，速度快。'],
  ['handy-computer/gigaam-v3-ctc-gguf', '仅支持俄语的 GigaAM v3 CTC，速度很快，输出没有端到端版本提供的标点。'],
  ['handy-computer/gigaam-v3-rnnt-gguf', '仅支持俄语的 GigaAM v3 RNN-T，输出没有端到端版本提供的标点。'],
  ['handy-computer/granite-4.0-1b-speech-gguf', 'IBM 的 Granite Speech 4.0，支持英语、法语、德语、西班牙语、葡萄牙语和日语，可翻译。'],
  ['handy-computer/granite-speech-4.1-2b-nar-gguf', '非自回归的 Granite Speech 4.1，支持英语、法语、德语、西班牙语和葡萄牙语。'],
  ['handy-computer/granite-speech-4.1-2b-plus-gguf', 'Granite Speech 4.1 Plus，支持英语、法语、德语、西班牙语和葡萄牙语，可输出字词时间戳。'],
  ['handy-computer/moonshine-base-gguf', '仅支持英语的 6,200 万参数 Moonshine。下载小、速度快，准确率低于更大模型。'],
  ['handy-computer/moonshine-streaming-medium-gguf', '仅支持英语的流式 Moonshine，是三个流式版本中最准确的。'],
  ['handy-computer/moonshine-streaming-small-gguf', '仅支持英语的流式 Moonshine，速度和准确率介于 Tiny 与 Medium 之间。'],
  ['handy-computer/moonshine-streaming-tiny-gguf', '仅支持英语的 4,400 万参数流式 Moonshine。体积小、速度快，准确率较低。'],
  ['handy-computer/moonshine-tiny-gguf', '仅支持英语的 2,700 万参数 Moonshine。下载体积最小，速度很快，准确率较低。'],
  ['handy-computer/moss-transcribe-diarize-gguf', '9 亿参数 MOSS 模型，支持英语和普通话，适合多人长录音。'],
  ['handy-computer/nemotron-speech-streaming-en-0.6b-gguf', 'NVIDIA 的 6 亿参数流式 Nemotron，仅支持英语，用于低延迟实时转录。'],
  ['handy-computer/orukeet-gguf', 'Oruk AI 重新训练的 Parakeet TDT v3，支持 25 种欧洲语言，错误率低于原版。'],
  ['handy-computer/parakeet-ctc-0.6b-gguf', '仅支持英语的 6 亿参数 Parakeet，使用 CTC 解码器，运行快。'],
  ['handy-computer/parakeet-ctc-1.1b-gguf', '仅支持英语的 11 亿参数 Parakeet，使用 CTC 解码器，体积和耗时高于 6 亿参数版。'],
  ['handy-computer/parakeet-primeline-gguf', 'Primeline 针对德语调优的 Parakeet TDT v3，仍支持 25 种欧洲语言。'],
  ['handy-computer/parakeet-rnnt-0.6b-gguf', '仅支持英语的 6 亿参数 Parakeet，使用 RNN-T 解码器，运行快。'],
  ['handy-computer/parakeet-rnnt-1.1b-gguf', '仅支持英语的 11 亿参数 Parakeet，使用 RNN-T 解码器，体积和耗时高于 6 亿参数版。'],
  ['handy-computer/parakeet-tdt_ctc-1.1b-gguf', '仅支持英语的 11 亿参数 Parakeet，使用混合 TDT-CTC 解码器。'],
  ['handy-computer/parakeet-tdt-1.1b-gguf', '仅支持英语的 11 亿参数 Parakeet TDT，体积和耗时高于 6 亿参数 v2。'],
  ['handy-computer/Voxtral-Small-24B-2507-gguf', 'Mistral 的 240 亿参数 Voxtral Small，支持 8 种语言和翻译。需下载 26 GB，内存要求较高。'],
  ['handy-computer/whisper-base-gguf', '小型 Whisper Base，支持 99 种语言，以及语言检测和翻译。速度快，准确率相对较低。'],
  ['handy-computer/whisper-base.en-gguf', '仅支持英语的 Whisper Base。体积小、速度快，英语错误率低于 99 语言版 Base。'],
  ['handy-computer/whisper-large-gguf', 'Whisper Large 初版（v1），支持 99 种语言，以及语言检测和翻译。无 GPU 时较慢。'],
  ['handy-computer/whisper-large-v2-gguf', 'Whisper Large v2，支持 99 种语言，以及语言检测和翻译。无 GPU 时较慢。'],
  ['handy-computer/whisper-medium.en-gguf', '仅支持英语的 Whisper Medium，识别准确，速度低于相近规模的 Parakeet。'],
  ['handy-computer/whisper-small.en-gguf', '仅支持英语的 Whisper Small，体积较小，速度和准确率适中。'],
  ['handy-computer/whisper-tiny-gguf', '体积最小的 Whisper，支持 99 种语言、语言检测和翻译。速度很快，准确率较低。'],
  ['handy-computer/whisper-tiny.en-gguf', '仅支持英语的 Whisper Tiny，体积小、速度快，准确率较低。'],
]);

const STAR = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8Z"/></svg>';

/** Decimal units, as download sizes are usually quoted: 705 MB, 1.6 GB. */
export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / 1e6;
  if (mb >= 1000) return `${(mb / 1000).toFixed(1).replace(/\.0$/, '')} GB`;
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1).replace(/\.0$/, '')} MB`;
}

/** Seconds to transcribe 30 s of audio; null (or any non-number) when the benchmark did not measure speed. */
export function formatSeconds(seconds: number | null | undefined): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return null;
  return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
}

/** A measured accuracy score; catalog entries missing a grade or error rate count as not benchmarked. */
function validScore(score: unknown): score is { grade: string; errorPercent: number } {
  const value = score as { grade?: unknown; errorPercent?: unknown } | null | undefined;
  return typeof value?.grade === 'string' && typeof value.errorPercent === 'number' && Number.isFinite(value.errorPercent);
}

/** Fraction downloaded, 0..1. */
export function downloadFraction(model: VoiceLocalModel): number {
  if (model.state === 'verifying' || model.state === 'installed') return 1;
  return model.size > 0 ? Math.min(1, Math.max(0, (model.downloaded ?? 0) / model.size)) : 0;
}

/** The language a card leads with when browsing all languages: English when the model has it (so a multilingual
 * model doesn't open with, say, Italian), else the language whose benchmark error is lowest, if any were measured. */
function bestLanguage(model: VoiceLocalModel): string | undefined {
  if (Array.isArray(model.languages) && model.languages.includes('en')) return 'en';
  const entries = Object.entries(model.benchmark?.accuracy ?? {}).filter(([, score]) => validScore(score));
  return entries.sort(([, a], [, b]) => a.errorPercent - b.errorPercent)[0]?.[0];
}

function accuracyFact(model: VoiceLocalModel, code: string): string {
  const score = model.benchmark?.accuracy?.[code];
  if (!validScore(score)) return `${escape(languageName(code))}：尚无基准测试`;
  return `${escape(languageName(code))}: <strong>${escape(score.grade)}</strong> （错误率 ${score.errorPercent.toFixed(2)}%）`;
}

function speedFact(model: VoiceLocalModel): string {
  if (!model.benchmark) return '尚无基准测试';
  const speed = formatSeconds(model.benchmark.secondsPer30s);
  return speed ? `速度：<strong>${speed}</strong> / 30 s` : '未测量速度';
}

/** Accuracy for each selected language (or the best one), speed, language count, size and licence. Every fact
 * carries its leading separator; the list is shifted left by one separator and clipped there, so the separator of
 * whichever fact starts a line (the first, or one that wrapped, like the licence on a wide card) is never shown. */
export function modelFactsHtml(model: VoiceLocalModel, selected: readonly string[]): string {
  const best = bestLanguage(model);
  const languages = selected.length ? selected : best ? [best] : [];
  const count = Array.isArray(model.languages) ? model.languages.length : 0;
  const facts = [
    ...languages.map(code => accuracyFact(model, code)), speedFact(model),
    `${count} 种语言`, formatSize(model.size), licenseHtml(model),
  ];
  const groups = facts.map(fact => `<span class="voice-model-fact"><span class="voice-model-dot" aria-hidden="true">·</span>${fact}</span>`);
  return `<div class="voice-model-facts-clip"><p class="voice-model-facts">${groups.join('')}</p></div>`;
}

/** Canonical SPDX casing for the licence ids the catalog carries in lowercase (Hugging Face's style). */
const LICENSE_LABELS: Readonly<Record<string, string>> = {
  'apache-2.0': 'Apache-2.0', mit: 'MIT', 'bsd-2-clause': 'BSD-2-Clause', 'bsd-3-clause': 'BSD-3-Clause', 'mpl-2.0': 'MPL-2.0',
  'gpl-3.0': 'GPL-3.0', 'lgpl-3.0': 'LGPL-3.0', 'cc0-1.0': 'CC0-1.0', 'cc-by-4.0': 'CC-BY-4.0', 'cc-by-sa-4.0': 'CC-BY-SA-4.0',
  'cc-by-nc-4.0': 'CC-BY-NC-4.0', 'cc-by-nc-sa-4.0': 'CC-BY-NC-SA-4.0', 'cc-by-nc-nd-4.0': 'CC-BY-NC-ND-4.0', 'openmdw-1.1': 'OpenMDW-1.1',
};
/** A licence id as shown on a card: its canonical SPDX casing when known, else the catalog's text unchanged. */
export function licenseLabel(id: string): string {
  return Object.hasOwn(LICENSE_LABELS, id.toLowerCase()) ? LICENSE_LABELS[id.toLowerCase()] : id;
}

/** The licence, linked when the catalog has an https URL for it (external-links.ts opens it in the system browser). */
function licenseHtml(model: VoiceLocalModel): string {
  let url: URL | undefined;
  try { url = model.licenseUrl ? new URL(model.licenseUrl) : undefined; } catch { url = undefined; }
  const license = escape(typeof model.license === 'string' && model.license ? licenseLabel(model.license) : '未知许可证');
  if (url?.protocol !== 'https:') return license;
  return `<a class="voice-model-license" href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${license}</a>`;
}

/** Bytes kept from a cancelled or interrupted download, which the next download resumes. */
export function partialPercent(model: VoiceLocalModel): number {
  if (model.state !== 'downloadable' || !(model.size > 0) || !((model.downloaded ?? 0) > 0)) return 0;
  return Math.min(99, Math.max(1, Math.round((model.downloaded! / model.size) * 100)));
}

function badgesHtml(model: VoiceLocalModel): string {
  const badges = [
    model.recommended ? `<li class="voice-model-badge" data-badge="recommended">${STAR}推荐</li>` : '',
    model.supportsStreaming ? '<li class="voice-model-badge">实时预览</li>' : '',
    model.supportsTranslation ? '<li class="voice-model-badge">翻译</li>' : '',
  ].join('');
  // A list (role kept explicitly: WebKit drops it from unstyled lists), so each badge is read on its own.
  return badges ? `<ul class="voice-model-badges" role="list" aria-label="模型功能">${badges}</ul>` : '';
}

function progressHtml(model: VoiceLocalModel): string {
  const fraction = downloadFraction(model), percent = Math.round(fraction * 100), name = escape(model.name);
  const label = model.state === 'verifying' ? 'Verifying…' : `正在下载，${percent}%（共 ${formatSize(model.size)}）`;
  const value = model.state === 'verifying' ? '' : ` aria-valuenow="${percent}"`;
  return `<div class="voice-model-progress"><span class="voice-model-progress-track" role="progressbar" aria-label="下载 ${name}" aria-valuemin="0" aria-valuemax="100"${value} aria-valuetext="${label}">`
    + `<span class="voice-model-progress-fill" style="--voice-progress:${fraction.toFixed(4)}"></span></span>`
    + `<span class="voice-model-progress-label">${label}</span></div>`;
}

function deleteConfirmHtml(model: VoiceLocalModel, busy: boolean): string {
  const id = escape(model.id), name = escape(model.name), disabled = busy ? ' disabled' : '';
  return `<span class="voice-model-confirm" role="status">删除 ${name}？这会释放 ${formatSize(model.size)} 空间。</span>`
    + `<button type="button" class="ds-btn" data-voice-model-keep="${id}" aria-label="保留 ${name}"${disabled}>取消</button>`
    + `<button type="button" class="ds-btn voice-model-danger" data-voice-model-confirm-delete="${id}" aria-label="确认删除 ${name}"${disabled}>${busy ? 'Deleting…' : '删除'}</button>`;
}

function testButtonHtml(model: VoiceLocalModel, test: ModelTest | undefined): string {
  const mine = test?.modelId === model.id ? test : undefined, id = escape(model.id), name = escape(model.name);
  if (mine?.phase === 'recording') return `<button type="button" class="ds-btn" data-voice-model-test-stop="${id}" aria-label="停止测试 ${name}">${icon('stop')}停止并转录</button>`;
  if (mine?.phase === 'transcribing') return `<button type="button" class="ds-btn" disabled aria-label="正在用 ${name} 转录测试录音">正在转录…</button>`;
  return `<button type="button" class="ds-btn" data-voice-model-test="${id}" aria-label="测试 ${name}"${test && !mine ? ' disabled' : ''}>测试模型</button>`;
}

function installedActions(model: VoiceLocalModel, view: ModelCardView): string {
  const id = escape(model.id), name = escape(model.name);
  const select = model.active
    ? `<button type="button" class="ds-btn voice-model-selected" aria-disabled="true" aria-label="已选用 ${name}">${icon('check')}已选择</button>${testButtonHtml(model, view.test)}`
    : `<button type="button" class="ds-btn-primary" data-voice-model-select="${id}" aria-label="选择 ${name}"${view.pending.has(`select:${model.id}`) ? ' disabled' : ''}>选择</button>`;
  // Native refuses to delete a model under test, so its Delete waits until the test is stopped and transcribed.
  const testing = view.test?.modelId === model.id && (view.test.phase === 'recording' || view.test.phase === 'transcribing');
  const tip = testing ? '请先停止模型测试' : '删除';
  const remove = `<button type="button" class="ds-btn ds-btn-icon" data-voice-model-delete="${id}" aria-label="删除 ${name}" data-tip="${tip}"${testing ? ' disabled' : ''}>${icon('trash')}</button>`;
  return select + remove;
}

function actionsHtml(model: VoiceLocalModel, view: ModelCardView): string {
  const id = escape(model.id), name = escape(model.name);
  if (view.confirmingDelete === model.id) return deleteConfirmHtml(model, view.pending.has(`delete:${model.id}`));
  if (model.state === 'installed') return installedActions(model, view);
  if (model.state === 'verifying') return progressHtml(model);
  if (model.state === 'downloading') {
    return progressHtml(model) + `<button type="button" class="ds-btn" data-voice-model-cancel="${id}" aria-label="取消下载 ${name}"${view.pending.has(`cancel:${model.id}`) ? ' disabled' : ''}>取消</button>`;
  }
  return downloadButtonHtml(model, view);
}

/** The id of a card's hidden "wait" reason, which a waiting Download button is described by. */
export function waitReasonId(model: Pick<VoiceLocalModel, 'id'>): string {
  return `voice-model-wait-${model.id.replace(/[^A-Za-z0-9_-]/g, '-')}`;
}
export function waitReason(busyWith: string): string { return `请等待 ${busyWith} 执行完毕，或取消该操作。`; }

/** Download, or Resume for a partial file; while another model downloads it stays focusable but waits (aria-disabled),
 * described by the reason, which Settings also shows in its status line when the button is pressed. */
function downloadButtonHtml(model: VoiceLocalModel, view: ModelCardView): string {
  const id = escape(model.id), name = escape(model.name), partial = partialPercent(model);
  const disabled = view.unsupported || view.pending.has(`download:${model.id}`) ? ' disabled' : '';
  const reason = !disabled && view.busyWith ? escape(waitReason(view.busyWith)) : '';
  const waiting = reason ? ` aria-disabled="true" aria-describedby="${waitReasonId(model)}" data-tip="${reason}"` : '';
  const label = partial ? `继续下载 ${name}` : `下载 ${name}`;
  return `<button type="button" class="ds-btn" data-voice-model-download="${id}" aria-label="${label}"${disabled}${waiting}>${icon('download')}${partial ? `继续下载（${partial}%）` : '下载'}</button>`
    + (reason ? `<span id="${waitReasonId(model)}" hidden>${reason}</span>` : '');
}

/** What a finished test heard, as shown on the card and announced (`modelTestAnnouncement`). */
function transcriptText(test: ModelTest): string {
  return test.text?.trim() || '未识别到语音，请重试。';
}
/** The polite announcement for a model test, written into the Transcription card's persistent live region (a
 * region created together with its text is not reliably announced). Empty when there is nothing new to say. */
export function modelTestAnnouncement(test: ModelTest | undefined, name: string): string {
  if (test?.phase === 'recording') return `正在测试 ${name}。请说一句话，然后停止录音。`;
  if (test?.phase === 'done') return `${name} 识别到：${transcriptText(test)}`;
  return '';
}

function noticeHtml(model: VoiceLocalModel, view: ModelCardView): string {
  const error = view.errors.get(model.id);
  const test = view.test?.modelId === model.id ? view.test : undefined;
  const transcript = test?.phase === 'done'
    ? `<p class="voice-model-transcript">${escape(transcriptText(test))}</p>`
    : test?.phase === 'recording' ? '<p class="voice-model-transcript">正在录音…说一句话，然后停止。</p>' : '';
  const partial = partialPercent(model) && view.confirmingDelete !== model.id ? '<p class="voice-model-partial">部分已下载</p>' : '';
  return partial + (error ? `<p class="voice-model-error" role="alert">${escape(error)}</p>` : '') + transcript;
}

/** One model in the browser: name and badges, a one-line description, facts and its actions. */
export function modelCardHtml(model: VoiceLocalModel, view: ModelCardView): string {
  // While downloading or verifying the card itself can hold focus, so it stays put when Cancel goes away.
  const focusable = model.state === 'downloading' || model.state === 'verifying' ? ' tabindex="-1"' : '';
  return `<div role="listitem" class="ds-card-inner voice-model-card" data-model-id="${escape(model.id)}" data-state="${model.state}"${model.active ? ' data-active' : ''}${focusable} aria-label="${escape(model.name)}">`
    + `<div class="voice-model-head"><h5 class="voice-model-name">${escape(model.name)}</h5>${badgesHtml(model)}</div>`
    + `<p class="voice-model-description">${escape(MODEL_DESCRIPTIONS_ZH.get(model.id) ?? model.description ?? '')}</p>${modelFactsHtml(model, view.selectedLanguages)}`
    + `<div class="voice-model-actions">${actionsHtml(model, view)}</div>${noticeHtml(model, view)}</div>`;
}
