import { SHELL_VERBS, type ShellVerb } from './shell-intent-base.ts';
import { failedVerb } from './tool-trace.ts';
import { CATALOG } from './tool-trace-pandacode-catalog.ts';
import { shellRunningVerb } from './tool-trace-shell.ts';

const SHELL_LABELS: Record<ShellVerb, string> = {
  Ran: '运行', 'Ran tests': '运行测试', 'Ran script': '运行脚本', 'Ran tar': '运行 tar',
  'Ran container': '运行容器', 'Ran in container': '在容器中运行', Reran: '重新运行',
  Read: '读取', Counted: '统计', 'Counted lines in': '统计行数', Searched: '搜索', Listed: '列出',
  'Listed archive': '列出归档文件', 'Listed containers': '列出容器', 'Listed images': '列出镜像', 'Listed simulators': '列出模拟器',
  Edited: '编辑', Wrote: '写入', 'Appended to': '追加内容', Deleted: '删除', Moved: '移动', Copied: '复制',
  'Changed owner of': '更改所有者', 'Made executable': '赋予执行权限', 'Set permissions': '设置权限', Hashed: '计算哈希',
  Checked: '检查', 'Checked out': '检出', 'Checked processes': '检查进程', 'Checked open files': '检查打开的文件',
  'Checked disk usage': '检查磁盘用量', Extracted: '解压', Archived: '归档', Compressed: '压缩',
  Typechecked: '检查类型', Linted: '检查代码规范', Built: '构建', Cleaned: '清理', Installed: '安装', Removed: '移除',
  'Removed image': '移除镜像', Locked: '锁定', Waited: '等待', Fetched: '获取', Queried: '查询', Called: '调用',
  Stopped: '停止', Started: '启动', Restarted: '重启', Inspected: '检查', 'Signed in to': '登录', 'Viewed logs of': '查看日志',
  Probed: '探测', Encoded: '编码', 'Captured screenshot': '截图', Opened: '打开', Located: '定位',
  Diffed: '比较 Diff', Viewed: '查看', 'Viewed history': '查看历史', Showed: '显示', Committed: '提交',
  Pushed: '推送', Pulled: '拉取', 'Switched to': '切换到', Staged: '暂存', Stashed: '贮藏',
  Merged: '合并', Rebased: '变基', 'Rebased onto': '变基到', Untracked: '取消跟踪',
  Reset: '重置', Restored: '恢复', Tagged: '创建标签', Cloned: '克隆', 'Cherry-picked': '拣选提交',
  Created: '创建', 'Commented on': '评论', Closed: '关闭', Reopened: '重新打开', Reviewed: '审查', Watched: '监听',
  'Booted simulator': '启动模拟器', 'Shut down simulator': '关闭模拟器', 'Erased simulator': '清空模拟器',
  'Created simulator': '创建模拟器', 'Deleted simulator': '删除模拟器', 'Installed on simulator': '在模拟器上安装',
  'Uninstalled from simulator': '从模拟器卸载', 'Launched on simulator': '在模拟器上启动',
  'Stopped app on simulator': '停止模拟器应用', 'Spawned on simulator': '在模拟器上启动进程', 'Opened on simulator': '在模拟器上打开',
  'Captured simulator screenshot': '截取模拟器画面', 'Recorded simulator video': '录制模拟器视频',
  'Set simulator status bar': '设置模拟器状态栏', 'Set simulator privacy': '设置模拟器隐私选项',
  'Sent push to simulator': '向模拟器发送推送', 'Added media to simulator': '添加媒体到模拟器',
  'Set simulator appearance': '设置模拟器外观', 'Located app on simulator': '定位模拟器上的应用',
  'Force-pushed': '强制推送', 'Deleted branch': '删除分支', 'Deleted remote branch': '删除远程分支',
  'Deleted tag': '删除标签', 'Dropped stash': '删除贮藏', 'Dropped all stashes': '删除所有贮藏',
  'Discarded changes in': '放弃更改', Overwrote: '覆盖', Emptied: '清空', Truncated: '截断',
  Shredded: '粉碎文件', Formatted: '格式化', 'Waited for': '等待', 'Ran on': '运行于',
  'Synced (deleting extras)': '同步并删除多余内容', 'Deleted from git': '从 Git 中删除',
  'Rewrote history': '重写历史', 'Deleted ref': '删除引用', 'Expired reflog': '清理引用日志',
  Pruned: '清理冗余条目', 'Listed worktrees': '列出 Worktree', 'Added worktree': '添加 Worktree',
  'Removed worktree': '移除 Worktree', Erased: '擦除', Destroyed: '销毁', 'Changed database': '更改数据库',
  'Sent keys to': '发送按键给', 'Inspected binary': '检查二进制文件', 'Ran accessibility check': '运行无障碍检查',
  'Hard-reset to': '硬重置到', 'Reset to': '重置到', 'Showed help for': '显示帮助', 'Checked version of': '检查版本',
  'Stopped processes matching': '停止匹配的进程', 'Shut down': '关闭', Rebooted: '重启', Unpublished: '取消发布',
  Processed: '处理', 'Resized image': '调整图片大小', Converted: '转换', Initialized: '初始化',
  'Looked up': '查找', 'Dropped database': '删除数据库', 'Previewed cleaning': '预览清理',
  'Listed changed files': '列出更改的文件', 'Checked processes matching': '检查匹配的进程',
  Applied: '应用', 'Started preview server': '启动预览服务', Compared: '比较',
  'Started dev server': '启动开发服务', 'Checked ignore rules': '检查忽略规则', 'Found merge base': '查找合并基准',
  'Listed tracked files': '列出跟踪的文件', 'Created folder': '创建文件夹', 'Created branch': '创建分支',
  'Renamed branch to': '重命名分支为', 'Applied stash': '应用贮藏', 'Sent DELETE to': '发送 DELETE 请求至',
  Tapped: '轻触', Swiped: '滑动', Typed: '输入', Pressed: '按下', Resolved: '解决', Linked: '关联', Symlinked: '创建符号链接',
};

const CATALOG_ACTIONS: Record<string, string> = {
  dispatch_workers: '分派工作', sub_workers: '查看下级成员', route_models: '预览模型路由',
  progress_snapshot: '发送进度快照', followup_worker: '跟进成员', finish_team: '完成团队工作',
  team_notes: '读取团队笔记', team_directory: '读取团队目录', read_team_mailbox: '检查收件箱',
  checkpoint_worker: '保存检查点', create_task: '创建任务', start_task: '启动任务', open_task: '打开任务',
  list_tasks: '列出任务', read_task: '读取任务', search_tasks: '搜索任务', rename_task: '重命名任务',
  pin_task: '置顶', steer_task: '补充指令', interrupt_task: '中断', queue_message: '将消息加入队列',
  list_queue: '读取队列', remove_queued: '移除排队消息', list_subagents: '列出子 Agent',
  create_worktree: '创建 Worktree', list_projects: '列出项目', vm_list: '列出主机',
  vm_screenshot: '截图', vm_control: '控制', vm_manage: '管理', simulator_screenshot: '截图',
  simulator_devices: '列出模拟器', simulator_describe: '读取画面', simulator_control: '控制', simulator_manage: '管理',
  design_list: '列出画板', design_write: '写入画板', design_comments: '读取设计评论', design_resolve: '标记评论为已解决',
  run_project: '运行项目', preview_file: '打开预览', read_browser: '读取网页', browser_action: '转到网页', browser_click: '点击',
  browser_type: '向页面输入内容', capture_browser: '截取浏览器画面', open_terminal: '打开终端',
  list_local_servers: '列出本地服务', code_search: '搜索代码', track_files: '跟踪文件', title: '命名任务',
  coordination: '协调', test: '测试工具', list_moodboards: '列出灵感板', read_moodboard: '读取灵感板',
  read_moodboard_image: '查看参考图片', bot_remember: '记住', bot_forget: '忘记记忆',
  bot_recall: '检索记忆', bot_list_schedules: '列出计划', bot_cancel_schedule: '取消计划', bot_notify: '通知用户',
  bot_anything_else: '巡检', jev_test: '启动浏览器测试', jev_read: '读取测试报告', jev_wait: '等待测试',
  jev_list: '列出测试报告', jev_screenshot: '查看测试截图', jev_cancel: '停止浏览器测试',
  jev_review: '用 Jev 评审工作', jev_check_rules: '检查规则', jev_find_context: '查找上下文',
  jev_choose_worker: '选择成员', jev_assessments: '读取评审结果',
};

const EXTRA_ACTIONS: readonly (readonly [string, string, string])[] = [
  ['Used', 'Using', '使用'], ['Loaded', 'Loading', '加载'], ['Updated', 'Updating', '更新'],
  ['Scheduled', 'Scheduling', '安排'], ['Cancelled', 'Cancelling', '取消'],
  ['Made', 'Making', '创建'], ['Named', 'Naming', '命名'], ['Posted', 'Posting', '发布'],
  ['Asked for', 'Asking for', '请求'], ['Delegated', 'Delegating', '委派'], ['Messaged', 'Messaging', '发送消息给'],
  ['Opened preview', 'Opening preview', '打开预览'], ['Went back', 'Going back', '后退'],
  ['Went forward', 'Going forward', '前进'], ['Reloaded page', 'Reloading page', '刷新页面'],
  ['Stopped page', 'Stopping page', '停止加载页面'], ['Tracked changes to', 'Tracking changes to', '跟踪更改'],
  ['Ran sub-agent', 'Running sub-agent', '运行子 Agent'], ['Checked background shell', 'Checking background shell', '检查后台 shell'],
  ['Found symbol', 'Finding symbol', '查找符号'], ['Chose a worker', 'Choosing a worker', '选择成员'],
  ['Read design comments', 'Reading design comments', '读取设计评论'],
];

const CHECK_LABELS = new Map([
  ['Tests failed', '测试失败'], ['Typecheck failed', '类型检查失败'], ['Lint found problems', '发现代码规范问题'],
  ['Build failed', '构建失败'], ["Couldn't start", '未能启动'], ['Tool finished', '工具执行结束'],
]);

let verbs: Map<string, string> | undefined;
/** Translate the verb only when drawing it. Tool classification and persisted records use the original labels. */
export function toolVerbLabel(verb: string): string {
  if (!verbs) {
    const labels = new Map<string, string>();
    const add = (past: string, present: string, label: string) => {
      if (!labels.has(past.toLowerCase())) labels.set(past.toLowerCase(), '已' + label);
      if (!labels.has(present.toLowerCase())) labels.set(present.toLowerCase(), '正在' + label);
      labels.set(failedVerb(present).toLowerCase(), '未能' + label);
    };
    for (const key of SHELL_VERBS) add(key, shellRunningVerb(key), SHELL_LABELS[key]);
    for (const [key, label] of Object.entries(CATALOG_ACTIONS)) {
      const pair = CATALOG[key]?.verbs;
      if (pair) add(pair[1], pair[0], label);
    }
    for (const [past, present, label] of EXTRA_ACTIONS) add(past, present, label);
    verbs = labels;
  }
  return CHECK_LABELS.get(verb) ?? verbs.get(verb.toLowerCase()) ?? verb;
}

const NOUNS = new Map<string, readonly [string, string]>([
  ['command', ['条', '命令']], ['other command', ['条其他', '命令']],
  ['file', ['个', '文件']], ['image', ['张', '图片']],
  ['search', ['次', '搜索']], ['page', ['个', '网页']], ['source', ['个', '来源']],
  ['agent', ['个 ', 'Agent']], ['skill', ['项', '技能']], ['tool', ['个', '工具']],
  ['preview tool', ['个', '预览工具']], ['code tool', ['个', '代码工具']],
  ['cloud command', ['条', '云端命令']], ['bot change', ['项 ', 'Bot 更改']],
  ['design edit', ['项', '设计更改']], ['task update', ['项', '任务更新']],
  ['Jev check', ['项 ', 'Jev 检查']], ['task detail', ['项', '任务详情']],
  ['snapshot', ['张', '快照']], ['moodboard', ['个', '灵感板']],
  ['unavailable tool', ['个', '不可用的工具']],
]);

export function toolCountLabel(count: number, noun: string): string {
  const label = NOUNS.get(noun);
  return label ? count + ' ' + label[0] + label[1] : count + ' ' + noun;
}

const TALLY_LABELS = new Map([
  ['running', '运行中'], ['failed', '失败'], ['blocked', '受阻'], ['denied', '已拒绝'],
  ['interrupted', '已中断'], ['stopped', '已停止'],
]);

export function toolTraceLocale(): 'zh-CN' | undefined {
  return typeof document !== 'undefined' && document.documentElement?.lang === 'zh-CN' ? 'zh-CN' : undefined;
}

const CARD_LABELS = new Map([
  ['Result', '结果'], ['Result preview', '结果预览'], ['Arguments', '参数'], ['Input', '输入'], ['Output', '输出'],
  ['Command', '命令'], ['Status', '状态'], ['Progress', '进度'], ['Options', '选项'], ['Details', '详情'],
  ['Timing', '时间安排'], ['Summary', '摘要'], ['Assignment', '分派任务'], ['Scope', '范围'],
  ['Next', '下一步'], ['Target', '目标'], ['Checks', '检查'], ['Evidence', '证据'], ['Actions', '操作'],
  ['Workers', '团队成员'], ['Machines', '主机'], ['Messages', '消息'], ['Report', '报告'], ['Files', '文件'],
  ['Browser', '浏览器'], ['Screenshot', '截图'], ['Error', '错误'], ['Recorded tool details', '已记录的工具详情'],
]);

export function toolCardLabel(label: string): string {
  return toolTraceLocale() ? CARD_LABELS.get(label) ?? label : label;
}

export function toolTallyLabel(count: number, state: string): string {
  return count + ' 项' + (TALLY_LABELS.get(state) ?? state);
}
