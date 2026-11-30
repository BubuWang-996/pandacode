export const ERROR_TEXT_LIMIT = 2000;

const KNOWN_ERRORS: ReadonlyArray<readonly [string, string]> = [
  ['Project folder is unavailable', '无法访问项目文件夹'],
  ['Conversation not found.', '找不到此对话'],
  ['Task not found', '找不到任务'],
  ['Invalid regular expression', '正则表达式无效'],
  ['Could not reach PandaCode', '无法连接 PandaCode'],
  ['PandaCode did not accept the access token.', 'PandaCode 未接受访问 Token'],
];

const clip = (text: string): string => text.length > ERROR_TEXT_LIMIT ? `${text.slice(0, ERROR_TEXT_LIMIT - 1)}…` : text;

/** User-facing text for any thrown or rejected value; never `[object Object]`, JSON or a stack. */
export function errorText(error: unknown, fallback = '出错了。'): string {
  let text: unknown = error;
  if (error instanceof Error) text = error.message;
  else if (error && typeof error === 'object') {
    const { message, error: inner } = error as { message?: unknown; error?: unknown };
    text = [message, inner].find(v => typeof v === 'string' && v.trim());
  }
  if (typeof text === 'number' || typeof text === 'boolean') return String(text);
  return typeof text === 'string' && text.trim() ? clip(text.trim()) : fallback;
}

/** Add a localized heading for known errors, leaving raw diagnostics and paths intact. */
export function errorDisplayText(text: string): string {
  const known = KNOWN_ERRORS.find(([prefix]) => text === prefix || ['：', ':', '.', ' ('].some(separator => text.startsWith(prefix + separator)));
  return known ? `${known[1]}（${text}）` : text;
}
