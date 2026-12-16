<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { harness } from '../store/harness'
import { SETTINGS_ENTRIES, SETTINGS_GROUPS, entryOf } from '../lib/settings'
import type { SettingsSection } from '../lib/settings'
import Icon from './IconGlyph.vue'
import AboutFacts from './AboutFacts.vue'
import ShortcutList from './ShortcutList.vue'
import AccountSection from './settings/AccountSection.vue'
import GeneralSection from './settings/GeneralSection.vue'
import ModelSection from './settings/ModelSection.vue'
import RuntimeSection from './settings/RuntimeSection.vue'
import ToolsSection from './settings/ToolsSection.vue'

const keyword = ref('')
const searchInput = ref<HTMLInputElement | null>(null)
const body = ref<HTMLElement | null>(null)

const current = computed(() => entryOf(harness.settingsSection.value))

const groups = computed(() =>
  SETTINGS_GROUPS.map((name) => ({
    name,
    items: SETTINGS_ENTRIES.filter((e) => e.group === name),
  })).filter((g) => g.items.length),
)

const query = computed(() => keyword.value.trim().toLowerCase())

const matchedEntries = computed(() => {
  if (!query.value) return []
  return SETTINGS_ENTRIES.filter(
    (e) =>
      e.label.toLowerCase().includes(query.value) ||
      e.title.toLowerCase().includes(query.value) ||
      e.keywords.toLowerCase().includes(query.value),
  )
})

const matchedTools = computed(() => {
  if (!query.value) return []
  return harness.tools.value
    .filter(
      (t) =>
        t.name.toLowerCase().includes(query.value) ||
        t.label.toLowerCase().includes(query.value) ||
        t.description.toLowerCase().includes(query.value),
    )
    .slice(0, 6)
})

const resultCount = computed(() => matchedEntries.value.length + matchedTools.value.length)

const needsSetup = computed<Record<string, boolean>>(() => ({
  account: !harness.auth.value.loggedIn,
  model: !harness.model.value.configured || !harness.model.value.hasKey,
}))

function select(key: SettingsSection): void {
  keyword.value = ''
  harness.openSettings(key)
}

function selectTool(name: string): void {
  keyword.value = ''
  harness.toolsKeyword.value = name
  harness.openSettings('tools')
}

function onSearchKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.stopPropagation()
    if (keyword.value) keyword.value = ''
    else harness.closeSettings()
    return
  }
  if (event.key !== 'Enter') return
  event.preventDefault()
  const first = matchedEntries.value[0]
  if (first) select(first.key)
  else if (matchedTools.value[0]) selectTool(matchedTools.value[0].name)
}

function back(): void {
  keyword.value = ''
  harness.closeSettings()
}

watch(
  () => harness.settingsSection.value,
  () => {
    void nextTick(() => body.value?.scrollTo({ top: 0 }))
  },
)

watch(
  () => harness.settingsSearchTick.value,
  () => {
    void nextTick(() => searchInput.value?.focus())
  },
)
</script>

<template>
  <div class="settings-page">
    <aside class="s-side">
      <button class="s-back" type="button" @click="back">
        <Icon name="chevronLeft" :size="16" />
        返回应用
      </button>

      <div class="searchbox s-search">
        <Icon name="search" :size="15" />
        <input
          ref="searchInput"
          v-model="keyword"
          placeholder="搜索设置"
          aria-label="搜索设置"
          @keydown="onSearchKey"
        />
        <button
          v-if="keyword"
          class="clear"
          type="button"
          aria-label="清空搜索"
          @click="keyword = ''"
        >
          <Icon name="x" :size="13" />
        </button>
      </div>

      <nav class="s-nav" aria-label="设置导航">
        <template v-if="query">
          <div class="s-group">
            <div class="s-group-label">搜索结果 · {{ resultCount }}</div>
            <button
              v-for="e in matchedEntries"
              :key="e.key"
              class="s-item"
              :class="{ active: harness.settingsSection.value === e.key }"
              type="button"
              @click="select(e.key)"
            >
              <Icon :name="e.icon" :size="17" />
              <span class="s-item-label">{{ e.label }}</span>
              <span class="s-item-group">{{ e.group }}</span>
            </button>
            <button
              v-for="t in matchedTools"
              :key="t.name"
              class="s-item"
              type="button"
              :title="t.description"
              @click="selectTool(t.name)"
            >
              <Icon name="tools" :size="17" />
              <span class="s-item-label">{{ t.label }}</span>
              <span class="s-item-group mono">{{ t.name }}</span>
            </button>
            <p v-if="!resultCount" class="s-none">没有匹配的设置项或工具。</p>
          </div>
        </template>

        <template v-else>
          <div v-for="g in groups" :key="g.name" class="s-group">
            <div class="s-group-label">{{ g.name }}</div>
            <button
              v-for="e in g.items"
              :key="e.key"
              class="s-item"
              :class="{ active: harness.settingsSection.value === e.key }"
              type="button"
              :aria-current="harness.settingsSection.value === e.key ? 'page' : undefined"
              @click="select(e.key)"
            >
              <Icon :name="e.icon" :size="17" />
              <span class="s-item-label">{{ e.label }}</span>
              <span
                v-if="needsSetup[e.key]"
                class="s-dot"
                title="尚未完成配置"
                aria-label="尚未完成配置"
              />
            </button>
          </div>
        </template>
      </nav>

      <div class="s-foot">
        <span class="mono">ProTask Harness {{ harness.appInfo.value?.version ?? '—' }}</span>
      </div>
    </aside>

    <main ref="body" class="s-main">
      <article class="s-card rise">
        <header class="s-card-head">
          <div class="s-card-title">
            <h1>{{ current.title }}</h1>
            <p>{{ current.subtitle }}</p>
          </div>
          <span class="badge" :class="harness.ready.value ? 'ok' : 'warn'">
            <span class="pulse" :class="{ on: harness.ready.value }" />
            {{ harness.ready.value ? '可以开始对话' : '尚未就绪' }}
          </span>
        </header>

        <div class="s-card-body">
          <GeneralSection v-if="current.key === 'general'" />
          <AccountSection v-else-if="current.key === 'account'" />
          <ModelSection v-else-if="current.key === 'model'" />
          <ToolsSection v-else-if="current.key === 'tools'" />
          <RuntimeSection v-else-if="current.key === 'runtime'" />
          <ShortcutList v-else-if="current.key === 'shortcuts'" />
          <AboutFacts v-else />
        </div>
      </article>
    </main>
  </div>
</template>

<style scoped>
.settings-page {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
  background: var(--bg-side);
}

.s-side {
  display: flex;
  flex-direction: column;
  width: 272px;
  flex: none;
  min-height: 0;
  padding: 10px 12px 12px;
  gap: 10px;
}

.s-back {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  align-self: flex-start;
  height: 32px;
  padding: 0 12px 0 8px;
  border: 0;
  border-radius: var(--r-pill);
  background: transparent;
  color: var(--text-1);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background var(--dur) var(--ease);
}

.s-back:hover {
  background: var(--surface-3);
}

.s-back svg {
  color: var(--text-2);
}

.s-search {
  width: 100%;
}

.s-search input {
  background: var(--surface);
}

.s-nav {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-right: 2px;
}

.s-group {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.s-group-label {
  padding: 0 10px 5px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-3);
}

.s-item {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--text-1);
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;
  transition: background var(--dur) var(--ease);
}

.s-item:hover {
  background: var(--surface-3);
}

.s-item.active {
  background: var(--surface-3);
  font-weight: 600;
}

.s-item svg {
  flex: none;
  color: var(--text-2);
}

.s-item.active svg {
  color: var(--text-1);
}

.s-item-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.s-item-group {
  flex: none;
  max-width: 96px;
  font-size: 11px;
  color: var(--text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.s-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--warn);
  flex: none;
}

.s-none {
  padding: 6px 10px;
  font-size: 12.5px;
  color: var(--text-3);
}

.s-foot {
  flex: none;
  padding: 4px 10px 0;
  font-size: 11px;
  color: var(--text-3);
  border-top: 1px solid var(--line);
  padding-top: 10px;
}

.s-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding: 6px;
}

.s-card {
  width: 100%;
  border-radius: var(--r-sm);
  border: 1px solid var(--line);
  background: var(--surface);
  box-shadow: var(--shadow-1);
  overflow: hidden;
}

.s-card-head {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 24px 28px 18px;
  border-bottom: 1px solid var(--line);
}

.s-card-title {
  flex: 1;
  min-width: 0;
}

.s-card-head h1 {
  font-size: 23px;
  font-weight: 600;
  letter-spacing: -0.015em;
  line-height: 1.3;
}

.s-card-head p {
  margin-top: 4px;
  font-size: 13px;
  color: var(--text-3);
}

.s-card-head .badge {
  flex: none;
  margin-top: 4px;
}

.s-card-body {
  padding: 6px 28px 26px;
}

@media (max-width: 1080px) {
  .s-side {
    width: 232px;
  }

  .s-card-head {
    padding: 20px 20px 16px;
  }

  .s-card-body {
    padding: 6px 20px 22px;
  }
}

@media (max-width: 980px) {
  .settings-page {
    flex-direction: column;
  }

  .s-side {
    width: 100%;
    padding: 8px 14px 0;
    gap: 8px;
  }

  .s-nav {
    flex: none;
    overflow: visible;
    flex-direction: row;
    gap: 12px;
    overflow-x: auto;
    padding-bottom: 6px;
  }

  .s-group {
    flex-direction: row;
    align-items: center;
    gap: 4px;
  }

  .s-group-label {
    display: none;
  }

  .s-item {
    width: auto;
    height: 32px;
    padding: 0 11px;
    border-radius: var(--r-pill);
    border: 1px solid var(--line);
    background: var(--surface);
    white-space: nowrap;
  }

  .s-item-group,
  .s-foot {
    display: none;
  }

  .s-main {
    padding: 6px;
  }

  .s-card-head {
    flex-direction: column;
    gap: 10px;
  }
}
</style>