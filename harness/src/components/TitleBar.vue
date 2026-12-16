<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { harness } from '../store/harness'
import Icon from './IconGlyph.vue'

type MenuKey = 'file' | 'edit' | 'view' | 'help'

interface MenuEntry {
  id: string
  label: string
  icon?: string
  shortcut?: string
  danger?: boolean
  checked?: boolean
  disabled?: boolean
  separator?: boolean
  run?: () => void
}

const MENUS: Array<{ key: MenuKey; label: string }> = [
  { key: 'file', label: '文件' },
  { key: 'edit', label: '编辑' },
  { key: 'view', label: '视图' },
  { key: 'help', label: '帮助' },
]

const open = ref<MenuKey | null>(null)
const hasSelection = ref(false)
const root = ref<HTMLElement | null>(null)

function selectionText(): string {
  return window.getSelection()?.toString() ?? ''
}

function onSelectionChange(): void {
  hasSelection.value = selectionText().length > 0
}

const entries = computed<Record<MenuKey, MenuEntry[]>>(() => ({
  file: [
    {
      id: 'new',
      label: '新会话',
      icon: 'edit',
      shortcut: 'Ctrl+Shift+O',
      disabled: harness.resetting.value,
      run: () => void harness.newSession(),
    },
    {
      id: 'copy',
      label: '复制会话记录',
      icon: 'copy',
      disabled: !harness.items.value.length,
      run: () => void harness.copyTranscript(),
    },
    {
      id: 'export',
      label: '导出为 Markdown',
      icon: 'download',
      shortcut: 'Ctrl+E',
      disabled: !harness.items.value.length,
      run: () => harness.exportTranscript(),
    },
    { id: 's1', label: '', separator: true },
    {
      id: 'records',
      label: '本地记录',
      icon: 'archive',
      run: () => harness.navigate('records'),
    },
    {
      id: 'settings',
      label: '设置',
      icon: 'settings',
      shortcut: 'Ctrl+,',
      run: () => harness.openSettings(),
    },
    { id: 's2', label: '', separator: true },
    {
      id: 'quit',
      label: '退出 ProTask Harness',
      icon: 'logout',
      shortcut: 'Ctrl+Q',
      danger: true,
      run: () => void window.harness.window.close(),
    },
  ],
  edit: [
    {
      id: 'copy-sel',
      label: '复制选中内容',
      icon: 'copy',
      shortcut: 'Ctrl+C',
      disabled: !hasSelection.value,
      run: () => void harness.copyText(selectionText(), '选中内容'),
    },
    {
      id: 'copy-all',
      label: '复制会话记录',
      icon: 'records',
      disabled: !harness.items.value.length,
      run: () => void harness.copyTranscript(),
    },
    { id: 's1', label: '', separator: true },
    {
      id: 'focus',
      label: '聚焦输入框',
      icon: 'chat',
      shortcut: 'Ctrl+L',
      run: () => harness.focusComposer(),
    },
    {
      id: 'clear',
      label: '清空输入框',
      icon: 'x',
      run: () => {
        harness.focusComposer()
        harness.clearComposer()
      },
    },
    {
      id: 'find',
      label: '搜索设置、工具与记录',
      icon: 'search',
      shortcut: 'Ctrl+K',
      run: () => harness.focusSearch(),
    },
  ],
  view: [
    {
      id: 'theme',
      label: harness.theme.value === 'light' ? '切换到暗色主题' : '切换到亮色主题',
      icon: harness.theme.value === 'light' ? 'moon' : 'sun',
      shortcut: 'Ctrl+Shift+L',
      run: () => harness.toggleTheme(),
    },
    {
      id: 'sidebar',
      label: '显示侧边栏',
      icon: 'sidebar',
      shortcut: 'Ctrl+B',
      checked: harness.sidebarOpen.value,
      run: () => harness.toggleSidebar(),
    },
    {
      id: 'inspector',
      label: '显示运行面板',
      icon: 'panel',
      shortcut: 'Ctrl+\\',
      checked: harness.inspectorOpen.value,
      run: () => {
        harness.inspectorOpen.value = !harness.inspectorOpen.value
      },
    },
    { id: 's1', label: '', separator: true },
    {
      id: 'zoom-in',
      label: '放大',
      icon: 'plus',
      shortcut: 'Ctrl+=',
      run: () => void harness.zoomWindow('in'),
    },
    {
      id: 'zoom-out',
      label: '缩小',
      icon: 'minimize',
      shortcut: 'Ctrl+-',
      run: () => void harness.zoomWindow('out'),
    },
    {
      id: 'zoom-reset',
      label: `实际大小 · ${harness.zoomPercent.value}%`,
      icon: 'target',
      shortcut: 'Ctrl+0',
      run: () => void harness.zoomWindow('reset'),
    },
    { id: 's2', label: '', separator: true },
    {
      id: 'reload',
      label: '重新加载界面',
      icon: 'refresh',
      shortcut: 'Ctrl+R',
      run: () => window.location.reload(),
    },
  ],
  help: [
    {
      id: 'keys',
      label: '键盘快捷键',
      icon: 'keyboard',
      shortcut: 'Ctrl+/',
      run: () => {
        harness.dialog.value = 'shortcuts'
      },
    },
    {
      id: 'policy',
      label: '工具与审批策略',
      icon: 'shield',
      run: () => harness.openSettings('tools'),
    },
    { id: 's1', label: '', separator: true },
    {
      id: 'about',
      label: '关于 ProTask Harness',
      icon: 'info',
      run: () => {
        harness.dialog.value = 'about'
      },
    },
  ],
}))

function toggle(key: MenuKey): void {
  open.value = open.value === key ? null : key
}

function minimize(): void {
  void window.harness.window.minimize()
}

function toggleMaximize(): void {
  void window.harness.window.toggleMaximize()
}

function closeWindow(): void {
  void window.harness.window.close()
}

function hover(key: MenuKey): void {
  if (open.value && open.value !== key) open.value = key
}

function run(entry: MenuEntry): void {
  if (entry.disabled) return
  open.value = null
  entry.run?.()
}

function onPointerDown(event: MouseEvent): void {
  if (!open.value) return
  const target = event.target as Node | null
  if (target && root.value?.contains(target)) return
  open.value = null
}

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') open.value = null
}

onMounted(() => {
  document.addEventListener('mousedown', onPointerDown)
  document.addEventListener('selectionchange', onSelectionChange)
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onPointerDown)
  document.removeEventListener('selectionchange', onSelectionChange)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <header class="titlebar">
    <div class="left">
      <button
        class="tb-btn"
        type="button"
        :aria-label="harness.sidebarOpen.value ? '隐藏侧边栏' : '显示侧边栏'"
        :title="harness.sidebarOpen.value ? '隐藏侧边栏 (Ctrl+B)' : '显示侧边栏 (Ctrl+B)'"
        @click="harness.toggleSidebar()"
      >
        <Icon name="sidebar" :size="17" />
      </button>
      <button
        class="tb-btn"
        type="button"
        aria-label="后退"
        title="后退"
        :disabled="!harness.canBack.value"
        @click="harness.goBack()"
      >
        <Icon name="chevronLeft" :size="17" />
      </button>
      <button
        class="tb-btn"
        type="button"
        aria-label="前进"
        title="前进"
        :disabled="!harness.canForward.value"
        @click="harness.goForward()"
      >
        <Icon name="chevronRight" :size="17" />
      </button>
    </div>

    <nav ref="root" class="menus" aria-label="应用菜单">
      <div v-for="m in MENUS" :key="m.key" class="menu-root">
        <button
          class="menu-trigger"
          :class="{ on: open === m.key }"
          type="button"
          :aria-expanded="open === m.key"
          aria-haspopup="menu"
          @click="toggle(m.key)"
          @mouseenter="hover(m.key)"
        >
          {{ m.label }}
        </button>
        <div v-if="open === m.key" class="menu pop" role="menu">
          <template v-for="entry in entries[m.key]" :key="entry.id">
            <div v-if="entry.separator" class="menu-sep" />
            <button
              v-else
              class="menu-item"
              :class="{ danger: entry.danger }"
              type="button"
              role="menuitem"
              :disabled="entry.disabled"
              @click="run(entry)"
            >
              <Icon v-if="entry.icon" :name="entry.icon" :size="15" />
              <span class="truncate">{{ entry.label }}</span>
              <Icon v-if="entry.checked" class="tick" name="check" :size="14" />
              <span v-else-if="entry.shortcut" class="shortcut">{{ entry.shortcut }}</span>
            </button>
          </template>
        </div>
      </div>
    </nav>

    <div class="drag" />

    <div class="win-controls">
      <button class="wc" type="button" aria-label="最小化" @click="minimize">
        <Icon name="minimize" :size="15" />
      </button>
      <button
        class="wc"
        type="button"
        :aria-label="harness.win.value.maximized ? '向下还原' : '最大化'"
        @click="toggleMaximize"
      >
        <Icon :name="harness.win.value.maximized ? 'restore' : 'maximize'" :size="14" />
      </button>
      <button class="wc close" type="button" aria-label="关闭" @click="closeWindow">
        <Icon name="close" :size="15" />
      </button>
    </div>
  </header>
</template>

<style scoped>
.titlebar {
  display: flex;
  align-items: center;
  height: var(--title-h);
  flex: none;
  background: var(--bg-side);
  -webkit-app-region: drag;
  user-select: none;
}

.left {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 6px 0 8px;
  -webkit-app-region: no-drag;
}

.tb-btn {
  display: grid;
  place-items: center;
  width: 30px;
  height: 28px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
  transition: background var(--dur) var(--ease);
}

.tb-btn:hover:not(:disabled) {
  background: var(--surface-3);
  color: var(--text-1);
}

.tb-btn:disabled {
  color: var(--text-3);
  opacity: 0.45;
  cursor: default;
}

.menus {
  display: flex;
  align-items: center;
  gap: 1px;
  -webkit-app-region: no-drag;
}

.menu-root {
  position: relative;
}

.menu-trigger {
  height: 28px;
  padding: 0 9px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--text-1);
  font-size: 13px;
  cursor: pointer;
  transition: background var(--dur) var(--ease);
}

.menu-trigger:hover,
.menu-trigger.on {
  background: var(--surface-3);
}

.pop {
  position: absolute;
  top: calc(100% + 5px);
  left: 0;
  z-index: 70;
}

.drag {
  flex: 1;
  height: 100%;
  min-width: 24px;
}

.win-controls {
  display: flex;
  align-items: stretch;
  height: 100%;
  -webkit-app-region: no-drag;
}

.wc {
  display: grid;
  place-items: center;
  width: 46px;
  height: 100%;
  border: 0;
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
  transition: background var(--dur) var(--ease);
}

.wc:hover {
  background: var(--surface-3);
  color: var(--text-1);
}

.wc.close:hover {
  background: #e81123;
  color: #ffffff;
}

@media (max-width: 900px) {
  .menus {
    display: none;
  }
}
</style>