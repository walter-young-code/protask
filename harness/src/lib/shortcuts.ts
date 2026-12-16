export const SHORTCUTS: Array<{ group: string; rows: Array<[string, string]> }> = [
  {
    group: '会话',
    rows: [
      ['Ctrl + Shift + O', '开启新会话'],
      ['Ctrl + L', '聚焦输入框'],
      ['Ctrl + E', '导出会话为 Markdown'],
      ['Enter', '发送消息'],
      ['Shift + Enter', '输入框内换行'],
      ['Esc', '中断当前回答 / 关闭浮层与设置页'],
    ],
  },
  {
    group: '界面',
    rows: [
      ['Ctrl + B', '显示 / 隐藏侧边栏'],
      ['Ctrl + \\', '显示 / 隐藏运行面板'],
      ['Ctrl + K', '搜索设置、工具与记录'],
      ['Ctrl + ,', '打开设置'],
      ['Ctrl + Shift + L', '切换亮色 / 暗色主题'],
      ['Ctrl + /', '打开快捷键面板'],
    ],
  },
  {
    group: '窗口',
    rows: [
      ['Ctrl + =', '放大界面'],
      ['Ctrl + -', '缩小界面'],
      ['Ctrl + 0', '恢复实际大小'],
      ['Ctrl + R', '重新加载界面'],
      ['Ctrl + Q', '退出 ProTask Harness'],
    ],
  },
]