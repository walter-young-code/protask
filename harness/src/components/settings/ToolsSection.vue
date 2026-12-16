<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { harness } from '../../store/harness'
import type { Tier } from '../../store/harness'
import Icon from '../IconGlyph.vue'

const filter = ref<'all' | Tier>('all')
const layout = ref<'grid' | 'list'>('grid')
const sort = ref<'name' | 'tier'>('tier')

const FILTERS: Array<{ key: 'all' | Tier; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'read', label: '只读' },
  { key: 'write', label: '写入' },
  { key: 'destructive', label: '危险' },
]

const TIER_ICON: Record<Tier, string> = { read: 'eye', write: 'bolt', destructive: 'trash' }
const TIER_TEXT: Record<Tier, string> = {
  read: '自动执行',
  write: '需审批',
  destructive: '二次确认',
}
const TIER_ORDER: Record<Tier, number> = { read: 0, write: 1, destructive: 2 }

function tierOf(t: { readOnly: boolean; destructive: boolean }): Tier {
  return t.destructive ? 'destructive' : t.readOnly ? 'read' : 'write'
}

const counts = computed(() => {
  const all = harness.tools.value
  return {
    all: all.length,
    read: all.filter((t) => tierOf(t) === 'read').length,
    write: all.filter((t) => tierOf(t) === 'write').length,
    destructive: all.filter((t) => tierOf(t) === 'destructive').length,
  }
})

const mounted = computed(() => new Set(harness.agent.value.activeTools))

const visible = computed(() => {
  const q = harness.toolsKeyword.value.trim().toLowerCase()
  const rows = harness.tools.value.filter((t) => {
    if (filter.value !== 'all' && tierOf(t) !== filter.value) return false
    if (!q) return true
    return (
      t.name.toLowerCase().includes(q) ||
      t.label.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q)
    )
  })
  return [...rows].sort((a, b) =>
    sort.value === 'name'
      ? a.name.localeCompare(b.name)
      : TIER_ORDER[tierOf(a)] - TIER_ORDER[tierOf(b)] || a.name.localeCompare(b.name),
  )
})

onMounted(() => {
  if (!harness.tools.value.length) void harness.loadTools()
})
</script>

<template>
  <div class="tools-section">
    <div class="toolbar">
      <div class="tabs">
        <button
          v-for="f in FILTERS"
          :key="f.key"
          class="tab"
          :class="{ active: filter === f.key }"
          type="button"
          @click="filter = f.key"
        >
          {{ f.label }} <span class="count">{{ counts[f.key] }}</span>
        </button>
      </div>
      <span class="spacer" />
      <button
        class="btn ghost icon round"
        type="button"
        :title="sort === 'tier' ? '当前按审批分级排序，点击改为按名称' : '当前按名称排序，点击改为按审批分级'"
        aria-label="切换排序"
        @click="sort = sort === 'tier' ? 'name' : 'tier'"
      >
        <Icon :name="sort === 'tier' ? 'shield' : 'sort'" :size="17" />
      </button>
      <div class="viewtoggle" role="group" aria-label="布局">
        <button
          type="button"
          :class="{ active: layout === 'grid' }"
          aria-label="网格视图"
          @click="layout = 'grid'"
        >
          <Icon name="grid" :size="16" />
        </button>
        <button
          type="button"
          :class="{ active: layout === 'list' }"
          aria-label="列表视图"
          @click="layout = 'list'"
        >
          <Icon name="list" :size="16" />
        </button>
      </div>
      <div class="searchbox">
        <Icon name="search" :size="15" />
        <input v-model="harness.toolsKeyword.value" placeholder="搜索工具" aria-label="搜索工具" />
        <button
          v-if="harness.toolsKeyword.value"
          class="clear"
          type="button"
          aria-label="清空搜索"
          @click="harness.toolsKeyword.value = ''"
        >
          <Icon name="x" :size="13" />
        </button>
      </div>
      <button class="btn" type="button" @click="harness.loadTools()">
        <Icon name="refresh" :size="15" /> 重新读取
      </button>
    </div>

    <p class="mount-note">
      <Icon name="shield" :size="14" />
      当前会话已挂载 <b class="mono">{{ harness.agent.value.activeTools.length }}</b> 个工具，
      审批分级由主进程 tool_call 钩子强制执行，不依赖模型自觉。
    </p>

    <div v-if="!harness.tools.value.length" class="empty-state">
      <Icon name="tools" :size="30" />
      <b>还没有读取到工具目录</b>
      <p>登录并配置模型后，会话启动时会挂载全部 ProTask 工具。</p>
      <button class="btn primary" type="button" @click="harness.openSetup()">
        前往账户与模型设置
      </button>
    </div>
    <p v-else-if="!visible.length" class="empty-note">没有匹配的工具，换个关键词或筛选条件。</p>

    <div v-else class="tools" :class="layout">
      <article v-for="t in visible" :key="t.name" class="tool" :class="tierOf(t)">
        <span class="t-icon">
          <Icon :name="TIER_ICON[tierOf(t)]" :size="16" />
        </span>
        <div class="t-main">
          <div class="t-head">
            <b class="truncate">{{ t.label }}</b>
            <span v-if="mounted.has(t.name)" class="badge ok sm">已挂载</span>
          </div>
          <span class="mono t-name truncate">{{ t.name }}</span>
          <p class="t-desc">{{ t.description }}</p>
        </div>
        <span
          class="badge t-tier"
          :class="tierOf(t) === 'read' ? 'ok' : tierOf(t) === 'write' ? 'warn' : 'danger'"
        >
          {{ TIER_TEXT[tierOf(t)] }}
        </span>
      </article>
    </div>

    <section class="policy">
      <header class="panel-title">
        <Icon name="shield" :size="15" />
        审批策略
      </header>
      <div class="policy-grid">
        <div class="p ok">
          <b>只读</b>
          <p>list_* / get_* / search_* 预授权，直接执行并把结构化结果渲染成卡片与表格。</p>
        </div>
        <div class="p warn">
          <b>写入</b>
          <p>create_* / update_* / move_* / copy_* / upload_* 一律先弹审批卡片，可附拒绝理由回传模型。</p>
        </div>
        <div class="p danger">
          <b>危险</b>
          <p>delete_* 需勾选「不可恢复」确认；一旦拒绝，钩子返回 terminate，本轮立即停止。</p>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.tools-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.toolbar .searchbox {
  width: 190px;
}

.mount-note {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--text-2);
}

.mount-note svg {
  flex: none;
  color: var(--text-3);
}

.mount-note b {
  color: var(--text-1);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 48px 0;
  text-align: center;
  color: var(--text-3);
}

.empty-state b {
  font-size: 16px;
  color: var(--text-1);
}

.empty-state p {
  font-size: 13.5px;
  max-width: 420px;
}

.tools.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(268px, 1fr));
  gap: 10px;
}

.tools.list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tool {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 13px 14px;
  border-radius: var(--r-lg);
  border: 1px solid var(--line);
  background: var(--surface);
  transition:
    background var(--dur) var(--ease),
    border-color var(--dur) var(--ease);
}

.tool:hover {
  background: var(--surface-2);
  border-color: var(--line-strong);
}

.tools.list .tool {
  align-items: center;
  padding: 10px 14px;
}

.tools.list .t-desc {
  display: none;
}

.t-icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: var(--r-pill);
  flex: none;
}

.tool.read .t-icon { color: var(--ok); background: var(--ok-soft); }
.tool.write .t-icon { color: var(--warn); background: var(--warn-soft); }
.tool.destructive .t-icon { color: var(--danger); background: var(--danger-soft); }

.t-main {
  flex: 1;
  min-width: 0;
}

.t-head {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--text-1);
  font-size: 14px;
  min-width: 0;
}

.t-name {
  display: block;
  font-size: 11.5px;
  color: var(--text-3);
}

.t-desc {
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-2);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.t-tier {
  flex: none;
}

.policy {
  padding: 16px 18px 18px;
  border-radius: var(--r-lg);
  background: var(--surface-2);
}

.policy-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.p {
  padding: 12px 14px;
  border-radius: var(--r-md);
  background: var(--surface);
  border-left: 3px solid var(--line-strong);
}

.p b {
  font-size: 13px;
  color: var(--text-1);
}

.p p {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--text-2);
}

.p.ok { border-left-color: var(--ok); }
.p.warn { border-left-color: var(--warn); }
.p.danger { border-left-color: var(--danger); }

@media (max-width: 1080px) {
  .toolbar .searchbox {
    width: 150px;
  }

  .tools.grid {
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  }
}
</style>