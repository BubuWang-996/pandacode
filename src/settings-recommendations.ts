/** What Settings → Recommended suggests. Pure, so it is unit-tested (tests/settings-recommendations.test.mjs). Recommending
 * never changes anything: each row says whether the setting is on and opens the page that owns it. */
import type { SettingsPage } from './settings-sections';

/** What the page knows. null: it could not be read, so the row says nothing rather than something untrue. */
export interface RecommendationFacts {
  agentInstalled: boolean;
  /** null when this build has no self-update (a package, or the browser preview): the row is dropped. */
  updateMode: string | null;
  telemetryOff: boolean | null;
  routingOn: boolean | null;
  turnChecks: boolean;
  connectSignedIn: boolean | null;
}

export interface Recommendation {
  id: string;
  title: string;
  why: string;
  page: SettingsPage;
  /** A closed fold on that page which holds the setting. */
  fold?: string;
  /** null: no status to show. */
  done: boolean | null;
  /** Worth having for some work, not everyone: it never counts as unfinished. */
  optional?: boolean;
}

export function recommendations(facts: RecommendationFacts): Recommendation[] {
  return [
    { id: 'agent', title: '安装 Agent', why: 'PandaCode 在此电脑上运行代码 Agent。', page: 'agents', done: facts.agentInstalled },
    ...(facts.updateMode === null ? [] : [{ id: 'updates', title: '自动更新', why: '仅在 Agent 停止工作且你空闲时安装。', page: 'about' as const, done: facts.updateMode === 'automatic' }]),
    { id: 'telemetry', title: '关闭 Agent 遥测', why: '使用各 Agent 提供的选项来关闭使用统计和错误上报。', page: 'agents', fold: 'Advanced', done: facts.telemetryOff },
    { id: 'routing', title: '按任务为团队成员选择模型', why: '为每项工作选择合适的模型。首次使用会下载一个小模型。', page: 'routing', done: facts.routingOn },
    { id: 'checks', title: '每轮结束时检查项目', why: '使用你的凭据运行项目已有的检查。适用于你信任的项目。', page: 'agents', done: facts.turnChecks, optional: true },
    { id: 'connect', title: '用手机操控任务', why: '使用端到端加密。登录 GitHub 后方可开启。', page: 'remote', done: facts.connectSignedIn, optional: true },
    { id: 'github', title: '连接 GitHub', why: '使用你的 gh 登录来查看和处理 PR 和议题。', page: 'github', done: null, optional: true },
  ];
}

/** The line at the top of the page, counting only what could be read and is recommended to everyone. */
export function recommendationSummary(list: Recommendation[]): string {
  const known = list.filter(item => !item.optional && item.done !== null);
  const done = known.filter(item => item.done).length;
  return known.length && done === known.length ? '已全部设置' : `已设置 ${done} 项，共 ${known.length} 项`;
}
