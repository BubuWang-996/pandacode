/** Settings' map, kept apart from settings.ts so the command palette can list pages without loading the page. */

export type SettingsPage = 'recommended' | 'general' | 'notifications' | 'appearance' | 'voice' | 'agents' | 'providers' | 'teams' | 'routing' | 'schedules' | 'tools' | 'skills' | 'rules' | 'cloud' | 'remote' | 'github' | 'about';
/** A page id, or a section id that lands on the section's first page. */
export type SettingsSection = SettingsPage | 'connections';

/** The left column. A section with several pages shows them in a segmented control; every page keeps its old
 * id, so `show('providers')` and any older deep link land on it. Schedules stays its own section because it is
 * the one page of live work (runs, history, pause) rather than preferences. */
export const SECTIONS: { id: SettingsSection; label: string; icon: string; pages: { id: SettingsPage; label: string; keywords?: string }[] }[] = [
  { id: 'recommended', label: '推荐', icon: 'spark', pages: [{ id: 'recommended', label: '推荐', keywords: 'suggested suggestions setup checklist get started' }] },
  { id: 'general', label: '常规', icon: 'settings', pages: [{ id: 'general', label: '常规', keywords: 'interface size zoom text size font shortcut keyboard launcher density compact crash restart recovery report unsent messages drafts keep unsent drafts clear saved drafts secret' }] },
  { id: 'notifications', label: '通知', icon: 'chat', pages: [{ id: 'notifications', label: '通知', keywords: 'notify notification notifications sound approval input answer alert chime focus unfocused banner privacy' }] },
  { id: 'appearance', label: '外观', icon: 'sun', pages: [{ id: 'appearance', label: '外观', keywords: 'wallpaper theme dark light accent color colour vsix vs code theme solid surfaces transparency glass blur' }] },
  { id: 'voice', label: '语音', icon: 'mic', pages: [{ id: 'voice', label: '语音', keywords: 'voice dictation dictate microphone mic speech STT speech-to-text transcription transcribe model whisper parakeet download language shortcut' }] },
  { id: 'agents', label: 'Agent', icon: 'bot', pages: [{ id: 'agents', label: 'Agent CLI', keywords: 'install default agent harness cli' }, { id: 'providers', label: '模型服务商', keywords: 'api key key sign in login log in env environment variables connection' }, { id: 'teams', label: 'Agent 团队', keywords: 'team roster workers architect' }, { id: 'routing', label: '模型路由', keywords: 'router panda router cheap balanced best quality' }] },
  { id: 'schedules', label: '计划任务', icon: 'clock', pages: [{ id: 'schedules', label: '计划任务', keywords: 'wake up wake-up timer timed message cron' }] },
  { id: 'tools', label: '工具', icon: 'terminal', pages: [{ id: 'tools', label: '扩展', keywords: 'mcp integrations capabilities cache tools' }, { id: 'skills', label: '技能', keywords: 'skill installed agents project' }, { id: 'rules', label: '规则与资料库', keywords: 'rule library agents.md claude.md import bot library' }] },
  { id: 'connections', label: '连接', icon: 'globe', pages: [{ id: 'cloud', label: '云端沙盒', keywords: 'daytona docker podman aws ec2 agentcore cloudflare digitalocean vultr hetzner runpod vps vercel railway gcloud deploy cloud machine' }, { id: 'remote', label: '远程访问', keywords: 'connect pandacode connect phone mobile iphone android remote control pair web browser server port local http serve' }, { id: 'github', label: 'GitHub', keywords: 'gh token pull request issues' }] },
  { id: 'about', label: '关于', icon: 'info', pages: [{ id: 'about', label: '关于', keywords: 'updates update version license privacy' }] },
];
