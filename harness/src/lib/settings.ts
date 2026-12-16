export type SettingsSection =
  | 'general'
  | 'account'
  | 'model'
  | 'tools'
  | 'runtime'
  | 'shortcuts'
  | 'about'

export interface SettingsEntry {
  key: SettingsSection
  group: string
  label: string
  icon: string
  title: string
  subtitle: string
  keywords: string
}

export const SETTINGS_GROUPS = ['个人资料', '应用', '帮助']

export const SETTINGS_ENTRIES: SettingsEntry[] = [
  {
    key: 'general',
    group: '个人资料',
    label: '常规',
    icon: 'sliders',
    title: '常规',
    subtitle: '主题、界面缩放与默认布局',
    keywords: '常规 通用 主题 亮色 暗色 缩放 侧边栏 运行面板 布局 general theme zoom',
  },
  {
    key: 'account',
    group: '个人资料',
    label: '账户',
    icon: 'user',
    title: '账户',
    subtitle: '查看你的 ProTask 账户详情与凭据状态',
    keywords: '账户 账号 连接 凭据 登录 退出 用户名 密码 后端 地址 token login logout',
  },
  {
    key: 'model',
    group: '个人资料',
    label: '模型与密钥',
    icon: 'spark',
    title: '模型与密钥',
    subtitle: '自带模型密钥（BYOK），模型流量直连你填写的端点',
    keywords:
      '模型 密钥 byok api key 端点 接口 deepseek openai anthropic google moonshot 上下文 输出 model',
  },
  {
    key: 'tools',
    group: '应用',
    label: '工具治理',
    icon: 'tools',
    title: '工具治理',
    subtitle: 'ProTask 工具目录与审批分级',
    keywords: '工具 治理 审批 只读 写入 危险 删除 策略 挂载 tools',
  },
  {
    key: 'runtime',
    group: '应用',
    label: '运行环境',
    icon: 'gauge',
    title: '运行环境',
    subtitle: '代理内核、工具暴露面与本机存储位置',
    keywords: '运行环境 内核 pi 代理 存档 目录 数据库 路径 sqlite runtime',
  },
  {
    key: 'shortcuts',
    group: '帮助',
    label: '键盘快捷键',
    icon: 'keyboard',
    title: '键盘快捷键',
    subtitle: '在任意界面均可使用',
    keywords: '快捷键 键盘 按键 ctrl shortcut',
  },
  {
    key: 'about',
    group: '帮助',
    label: '关于',
    icon: 'info',
    title: '关于 ProTask Harness',
    subtitle: '客户端、代理内核与运行环境版本',
    keywords: '关于 版本 electron chromium node 运行平台 about',
  },
]

export function entryOf(key: SettingsSection): SettingsEntry {
  return SETTINGS_ENTRIES.find((e) => e.key === key) ?? SETTINGS_ENTRIES[0]
}