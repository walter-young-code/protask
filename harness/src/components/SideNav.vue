<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { harness, type ViewKey } from '../store/harness'
import { formatNumber } from '../lib/format'
import Icon from './IconGlyph.vue'
import logoUrl from '../assets/logo.svg'

const NAV: Array<{ key: ViewKey; icon: string; label: string }> = [
  { key: 'chat', icon: 'chat', label: '对话' },
  { key: 'records', icon: 'archive', label: '本地记录' },
  { key: 'settings', icon: 'settings', label: '设置' },
]

const accountOpen = ref(false)
const workspaceOpen = ref(false)
const accountRoot = ref<HTMLElement | null>(null)
const workspaceRoot = ref<HTMLElement | null>(null)

const recent = computed(() => harness.sessions.value.slice(0, 8))
const pending = computed(() => harness.pendingApprovals.value.length)
const todoSteps = computed(() => harness.setupSteps.value.filter((s) => !s.done).length)
const initial = computed(() => (harness.auth.value.username ?? '').slice(0, 1).toUpperCase())
const accountName = computed(() => harness.auth.value.username || '未登录')
const accountSub = computed(() =>
  harness.auth.value.loggedIn
    ? harness.model.value.modelId || '未配置模型'
    : '登录 ProTask 后开始',
)

function badge(key: ViewKey): number {
  if (key === 'chat') return pending.value
  if (key === 'settings') return todoSteps.value
  return 0
}

function openNav(key: ViewKey): void {
  if (key === 'settings') harness.openSettings()
  else harness.navigate(key)
}

function openUsage(): void {
  accountOpen.value = false
  harness.navigate('chat')
  harness.inspectorOpen.value = true
}

function onPointerDown(event: MouseEvent): void {
  const target = event.target as Node | null
  if (!target) return
  if (accountOpen.value && !accountRoot.value?.contains(target)) accountOpen.value = false
  if (workspaceOpen.value && !workspaceRoot.value?.contains(target)) workspaceOpen.value = false
}

function onKey(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  accountOpen.value = false
  workspaceOpen.value = false
}

onMounted(() => {
  document.addEventListener('mousedown', onPointerDown)
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onPointerDown)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <aside class="side">
    <div ref="workspaceRoot" class="brand-row">
      <button
        class="brand"
        type="button"
        :aria-expanded="workspaceOpen"
        aria-haspopup="menu"
        @click="workspaceOpen = !workspaceOpen"
      >
        <span class="mark" aria-hidden="true">
          <img :src="logoUrl" alt="" width="24" height="24" />
        </span>
        <span class="brand-name">ProTask Harness</span>
        <Icon name="chevronDown" :size="14" />
      </button>
      <button
        class="icon-btn"
        type="button"
        title="搜索设置、工具与记录 (Ctrl+K)"
        aria-label="搜索设置、工具与记录"
        @click="harness.focusSearch()"
      >
        <Icon name="search" :size="17" />
      </button>

      <div v-if="workspaceOpen" class="menu workspace-pop" role="menu">
        <div class="menu-label">工作区</div>
        <div class="ws-fact">
          <Icon name="globe" :size="14" />
          <span class="truncate mono">{{ harness.auth.value.baseUrl || '未连接后端' }}</span>
        </div>
        <div class="menu-sep" />
        <button class="menu-item" type="button" @click="workspaceOpen = false; harness.openSettings('account')">
          <Icon name="connect" :size="15" /> 账户与凭据
        </button>
        <button class="menu-item" type="button" @click="workspaceOpen = false; harness.openSettings('tools')">
          <Icon name="tools" :size="15" /> 工具治理
          <span class="shortcut">{{ harness.tools.value.length }}</span>
        </button>
        <button class="menu-item" type="button" @click="workspaceOpen = false; harness.loadRecords()">
          <Icon name="archive" :size="15" /> 刷新本地记录
        </button>
      </div>
    </div>

    <nav class="nav" aria-label="主导航">
      <button class="nav-item" type="button" @click="harness.newSession()">
        <Icon name="edit" :size="18" />
        <span class="nav-label">新对话</span>
        <span class="shortcut">Ctrl+Shift+O</span>
      </button>
      <button
        v-for="item in NAV"
        :key="item.key"
        class="nav-item"
        :class="{ active: harness.view.value === item.key }"
        type="button"
        :aria-current="harness.view.value === item.key ? 'page' : undefined"
        @click="openNav(item.key)"
      >
        <Icon :name="item.icon" :size="18" />
        <span class="nav-label">{{ item.label }}</span>
        <span v-if="badge(item.key)" class="nav-badge">{{ badge(item.key) }}</span>
      </button>
    </nav>

    <div class="section">
      <div class="section-head">
        <span>最近</span>
        <button
          class="section-action"
          type="button"
          title="刷新本地会话"
          aria-label="刷新本地会话"
          @click="harness.loadRecords()"
        >
          <Icon
            name="refresh"
            :class="{ spin: harness.recordsBusy.value }"
            :size="13"
          />
        </button>
      </div>
      <p v-if="!recent.length" class="none">还没有本地会话</p>
      <button
        v-for="s in recent"
        :key="s.id"
        class="recent"
        type="button"
        :title="`${s.title || '未命名会话'}\n${s.filePath}`"
        @click="harness.openSessionRecord(s.id)"
      >
        <span class="truncate">{{ s.title || '未命名会话' }}</span>
      </button>
    </div>

    <div class="grow" />

    <div ref="accountRoot" class="account">
      <div v-if="accountOpen" class="menu account-pop" role="menu">
        <button class="menu-item" type="button" @click="openUsage">
          <Icon name="gauge" :size="15" /> 本会话用量
          <span class="shortcut">{{ formatNumber(harness.usage.total) }} tokens</span>
        </button>
        <button
          class="menu-item"
          type="button"
          @click="accountOpen = false; harness.openSettings('account')"
        >
          <Icon name="user" :size="15" /> 个人资料
        </button>
        <button
          class="menu-item"
          type="button"
          @click="accountOpen = false; harness.openSettings()"
        >
          <Icon name="settings" :size="15" /> 设置
          <span class="shortcut">Ctrl+,</span>
        </button>
        <div class="menu-sep" />
        <div class="menu-label">主题</div>
        <button class="menu-item" type="button" @click="harness.setTheme('light')">
          <Icon name="sun" :size="15" /> 亮色
          <Icon v-if="harness.theme.value === 'light'" class="tick" name="check" :size="14" />
        </button>
        <button class="menu-item" type="button" @click="harness.setTheme('dark')">
          <Icon name="moon" :size="15" /> 暗色
          <Icon v-if="harness.theme.value === 'dark'" class="tick" :size="14" name="check" />
        </button>
        <div class="menu-sep" />
        <button
          class="menu-item"
          type="button"
          @click="accountOpen = false; harness.dialog.value = 'shortcuts'"
        >
          <Icon name="keyboard" :size="15" /> 键盘快捷键
          <span class="shortcut">Ctrl+/</span>
        </button>
        <button
          class="menu-item"
          type="button"
          @click="accountOpen = false; harness.dialog.value = 'about'"
        >
          <Icon name="help" :size="15" /> 关于与运行环境
        </button>
        <div class="menu-sep" />
        <button
          v-if="harness.auth.value.loggedIn"
          class="menu-item danger"
          type="button"
          @click="accountOpen = false; harness.logout()"
        >
          <Icon name="logout" :size="15" /> 退出登录
        </button>
        <button
          v-else
          class="menu-item"
          type="button"
          @click="accountOpen = false; harness.openSettings('account')"
        >
          <Icon name="logout" :size="15" /> 登录 ProTask
        </button>
      </div>

      <button
        class="account-btn"
        type="button"
        :aria-expanded="accountOpen"
        aria-haspopup="menu"
        @click="accountOpen = !accountOpen"
      >
        <span class="avatar" :class="{ anon: !harness.auth.value.loggedIn }">
          <template v-if="initial">{{ initial }}</template>
          <Icon v-else name="user" :size="16" />
        </span>
        <span class="who">
          <b class="truncate">{{ accountName }}</b>
          <span class="truncate">{{ accountSub }}</span>
        </span>
        <Icon name="dots" :size="16" />
      </button>
    </div>
  </aside>
</template>

<style scoped>
.side {
  display: flex;
  flex-direction: column;
  width: var(--side-w);
  height: 100%;
  flex: none;
  padding: 6px 10px 10px;
  background: var(--bg-side);
  overflow: hidden;
}

.brand-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px 0 8px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--text-1);
  cursor: pointer;
  transition: background var(--dur) var(--ease);
}

.brand:hover {
  background: var(--surface-3);
}

.mark {
  display: grid;
  place-items: center;
  color: var(--text-1);
  flex: none;
}

.mark img {
  display: block;
  width: 24px;
  height: 24px;
}

.brand-name {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.brand > svg:last-child {
  color: var(--text-3);
}

.icon-btn {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
  flex: none;
  transition: background var(--dur) var(--ease);
}

.icon-btn:hover {
  background: var(--surface-3);
  color: var(--text-1);
}

.workspace-pop {
  position: absolute;
  top: calc(100% - 2px);
  left: 0;
  z-index: 50;
  width: 244px;
}

.ws-fact {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 10px 6px;
  color: var(--text-3);
  font-size: 12px;
}

.ws-fact svg {
  flex: none;
}

.nav {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  height: 38px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--text-1);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
  transition: background var(--dur) var(--ease);
}

.nav-item:hover {
  background: var(--surface-3);
}

.nav-item.active {
  background: var(--surface-3);
  font-weight: 600;
}

.nav-item svg {
  flex: none;
  color: var(--text-2);
}

.nav-item.active svg {
  color: var(--text-1);
}

.nav-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav-item .shortcut {
  font-size: 11px;
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}

.nav-item:hover .shortcut {
  opacity: 1;
}

.nav-badge {
  display: grid;
  place-items: center;
  min-width: 19px;
  height: 19px;
  padding: 0 5px;
  border-radius: var(--r-pill);
  background: var(--danger);
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  flex: none;
}

.section {
  margin-top: 18px;
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-height: 0;
  overflow: hidden;
}

.section-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-3);
}

.section-action {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  margin-left: auto;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--text-3);
  cursor: pointer;
}

.section-action:hover {
  background: var(--surface-3);
  color: var(--text-1);
}

.none {
  padding: 2px 10px;
  font-size: 13px;
  color: var(--text-3);
}

.recent {
  display: block;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--text-2);
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;
  transition: background var(--dur) var(--ease);
}

.recent:hover {
  background: var(--surface-3);
  color: var(--text-1);
}

.recent span {
  display: block;
}

.grow {
  flex: 1;
  min-height: 8px;
}

.account {
  position: relative;
  flex: none;
}

.account-pop {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 0;
  width: 248px;
  z-index: 50;
}

.account-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 8px;
  border: 0;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--text-1);
  cursor: pointer;
  text-align: left;
  transition: background var(--dur) var(--ease);
}

.account-btn:hover {
  background: var(--surface-3);
}

.account-btn > svg {
  color: var(--text-3);
  flex: none;
}

.avatar {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: var(--r-pill);
  flex: none;
  background: #409eff;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 700;
}

.avatar.anon {
  background: var(--surface-4);
  color: var(--text-2);
}

.who {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  line-height: 1.35;
}

.who b {
  font-size: 13.5px;
  font-weight: 600;
}

.who span {
  font-size: 11.5px;
  color: var(--text-3);
}
</style>