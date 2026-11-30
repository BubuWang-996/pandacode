// Keep the stream status sent by the host and read by the workflow as-is.
const STREAM_STATUS_LABELS = new Map([
  ['running', '运行中'],
  ['Working…', '正在处理…'],
  ['Starting agent', '正在启动 Agent'],
  ['Waiting for response', '等待回复'],
  ['Waiting for approval', '等待批准'],
  ['Waiting for your answer', '等待你的回复'],
  ['Continuing task', '正在继续任务'],
  ['Generating response', '正在生成回复'],
  ['Stopping agent', '正在停止 Agent'],
  ['Stopping…', '正在停止…'],
  ['Paused', '已暂停'],
  ['Working', '运行中'],
  ['Ready', '就绪'],
]);

export function streamStatusLabel(status: string): string {
  return STREAM_STATUS_LABELS.get(status) ?? (status.startsWith('Running ') ? `正在运行 ${status.slice(8)}` : status);
}
