<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ChatItem } from '../store/harness'
import { harness } from '../store/harness'
import { formatDuration, formatNumber } from '../lib/format'
import { roleLabel } from '../lib/toolResult'
import Icon from './IconGlyph.vue'

type ToolItem = Extract<ChatItem, { kind: 'tool' }>

const props = defineProps<{ item: ToolItem }>()

const showArgs = ref(false)
const showRaw = ref(false)

const TIER_ICON: Record<string, string> = { read: 'eye', write: 'bolt', destructive: 'trash' }
const TIER_LABEL: Record<string, string> = { read: '只读', write: '写入', destructive: '危险' }

const status = computed(() => {
  if (props.item.blocked) return { label: '已拦截', tone: 'danger' as const, icon: 'shield' }
  if (!props.item.done) return { label: '执行中', tone: 'live' as const, icon: 'spinner' }
  if (props.item.isError) return { label: '失败', tone: 'danger' as const, icon: 'alert' }
  return { label: '完成', tone: 'ok' as const, icon: 'check' }
})

const argChips = computed(() =>
  Object.entries(props.item.args ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .slice(0, 6)
    .map(([key, value]) => ({
      key,
      value: typeof value === 'object' ? JSON.stringify(value) : String(value),
    })),
)

const argsJson = computed(() => JSON.stringify(props.item.args ?? {}, null, 2))
const today = new Date().toISOString().slice(0, 10)
const view = computed(() => props.item.view)
const totalLabel = computed(() => {
  const v = view.value
  if (v.kind === 'projects' || v.kind === 'tasks' || v.kind === 'dependencies' || v.kind === 'attachments') {
    return `共 ${formatNumber(v.total)} 条`
  }
  return ''
})
</script>

<template>
  <article class="tool-card rise" :class="[item.tier, { error: item.isError || item.blocked }]">
    <header class="head">
      <span class="tier" :class="item.tier">
        <Icon :name="TIER_ICON[item.tier]" :size="14" />
      </span>
      <div class="titles">
        <span class="label">{{ item.label }}</span>
        <span class="name mono">{{ item.toolName }}</span>
      </div>
      <span class="badge" :class="status.tone">
        <Icon v-if="!item.done" class="spin" name="spinner" :size="12" />
        <span v-else class="dot" />
        {{ status.label }}
      </span>
      <span v-if="item.durationMs !== undefined" class="dur mono">
        {{ formatDuration(item.durationMs) }}
      </span>
      <button
        class="btn ghost icon sm"
        type="button"
        :aria-label="showRaw ? '收起原始结果' : '查看原始结果'"
        :title="showRaw ? '收起原始结果' : '查看原始结果'"
        @click="showRaw = !showRaw"
      >
        <Icon name="terminal" :size="15" />
      </button>
    </header>

    <div v-if="!item.done" class="progress"><span /></div>

    <div class="body">
      <div v-if="argChips.length" class="args">
        <span v-for="chip in argChips" :key="chip.key" class="arg">
          <b>{{ chip.key }}</b>
          <span class="truncate">{{ chip.value }}</span>
        </span>
        <button class="btn ghost sm" type="button" @click="showArgs = !showArgs">
          <Icon :name="showArgs ? 'chevronDown' : 'chevronRight'" :size="13" />
          {{ showArgs ? '收起参数' : '完整参数' }}
        </button>
      </div>
      <pre v-if="showArgs" class="codeblock args-json">{{ argsJson }}</pre>

      <div v-if="item.done" class="result">
        <div v-if="totalLabel" class="fact">
          <Icon name="database" :size="13" />
          {{ totalLabel }}
          <span class="hint">· 由工具结果直接渲染</span>
        </div>

        <!-- 项目列表 -->
        <div v-if="view.kind === 'projects'" class="proj-grid">
          <div v-for="p in view.rows" :key="p.id" class="proj">
            <span class="proj-icon">{{ p.icon || '📁' }}</span>
            <div class="proj-main">
              <div class="row">
                <span class="proj-name truncate">{{ p.name }}</span>
                <span v-if="p.wbsEnabled" class="badge live">WBS</span>
              </div>
              <div class="proj-meta">
                <span v-if="p.myRole" class="badge mute">{{ roleLabel(p.myRole) }}</span>
                <span v-if="p.categoryName" class="hint truncate">{{ p.categoryName }}</span>
                <span class="hint mono">#{{ p.id }}</span>
              </div>
              <p v-if="p.description" class="proj-desc">{{ p.description }}</p>
            </div>
          </div>
          <p v-if="!view.rows.length" class="hint">没有可见项目。</p>
        </div>

        <!-- 任务列表 -->
        <div v-else-if="view.kind === 'tasks'" class="table-wrap">
          <table class="grid-table">
            <thead>
              <tr>
                <th>任务</th>
                <th>项目</th>
                <th>状态</th>
                <th>优先级</th>
                <th>截止</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="t in view.rows" :key="t.id">
                <td>
                  <div class="task-title">
                    <span v-if="t.icon" class="t-icon">{{ t.icon }}</span>
                    <span class="truncate">{{ t.title }}</span>
                    <span v-if="t.milestone" class="badge think">里程碑</span>
                    <span v-if="t.wbs" class="mono wbs">{{ t.wbs }}</span>
                  </div>
                </td>
                <td class="hint truncate">{{ t.projectName || '—' }}</td>
                <td>
                  <span v-if="t.status" class="badge" :class="t.status.tone">{{ t.status.label }}</span>
                  <span v-else class="hint">—</span>
                </td>
                <td>
                  <span v-if="t.priority" class="badge" :class="t.priority.tone">{{ t.priority.label }}</span>
                  <span v-else class="hint">—</span>
                </td>
                <td class="mono nowrap" :class="{ overdue: t.dueDate && t.status?.label !== '已完成' && t.dueDate < today }">
                  {{ t.dueDate || '—' }}
                </td>
              </tr>
            </tbody>
          </table>
          <p v-if="!view.rows.length" class="hint">没有匹配的任务。</p>
        </div>

        <!-- 依赖 -->
        <div v-else-if="view.kind === 'dependencies'" class="dep-list">
          <div v-for="d in view.rows" :key="d.id" class="dep">
            <span class="dep-node truncate">{{ d.predecessorTitle }}</span>
            <span class="dep-arrow">
              <span class="badge brand">{{ d.type }}</span>
              <Icon name="arrowRight" :size="15" />
              <span v-if="d.lag" class="hint mono">{{ d.lag > 0 ? `+${d.lag}d` : `${d.lag}d` }}</span>
            </span>
            <span class="dep-node truncate">{{ d.successorTitle }}</span>
          </div>
          <p v-if="!view.rows.length" class="hint">该项目没有任务依赖（非 WBS 项目返回空列表）。</p>
        </div>

        <!-- 附件 -->
        <div v-else-if="view.kind === 'attachments'" class="att-list">
          <div v-for="a in view.rows" :key="a.id" class="att">
            <Icon :name="a.isImage ? 'eye' : 'records'" :size="15" />
            <span class="att-name truncate">{{ a.originalName }}</span>
            <span class="hint mono">{{ a.sizeReadable }}</span>
            <span class="hint truncate">{{ a.createdByName }}</span>
          </div>
          <p v-if="!view.rows.length" class="hint">该任务暂无附件。</p>
        </div>

        <!-- 仪表盘 -->
        <div v-else-if="view.kind === 'dashboard'" class="dash">
          <div class="stat-grid">
            <div v-for="s in view.data.stats" :key="s.key" class="stat" :class="s.tone">
              <span class="stat-value mono">{{ formatNumber(s.value) }}</span>
              <span class="stat-label">{{ s.label }}</span>
            </div>
          </div>
          <div v-for="list in view.data.lists" :key="list.key" class="dash-list">
            <div class="dash-list-head">
              <span class="badge" :class="list.tone">{{ list.label }}</span>
              <span class="hint">{{ list.items.length }} 条</span>
            </div>
            <div v-for="t in list.items.slice(0, 5)" :key="t.id" class="dash-item">
              <span v-if="t.icon">{{ t.icon }}</span>
              <span class="truncate">{{ t.title }}</span>
              <span class="hint truncate">{{ t.projectName }}</span>
              <span v-if="t.dueDate" class="mono hint">{{ t.dueDate }}</span>
            </div>
            <p v-if="list.items.length > 5" class="hint more">另有 {{ list.items.length - 5 }} 条未展示</p>
          </div>
        </div>

        <!-- 项目详情 -->
        <div v-else-if="view.kind === 'project'" class="detail">
          <div class="detail-head">
            <span class="proj-icon">{{ view.data.icon || '📁' }}</span>
            <div>
              <div class="row">
                <b class="detail-name">{{ view.data.name }}</b>
                <span v-if="view.data.wbsEnabled" class="badge live">WBS</span>
                <span v-if="view.data.myRole" class="badge mute">{{ roleLabel(view.data.myRole) }}</span>
              </div>
              <p v-if="view.data.description" class="hint">{{ view.data.description }}</p>
            </div>
          </div>
          <div class="detail-block">
            <span class="label">成员 {{ view.data.members.length }}</span>
            <div class="row wrap">
              <span v-for="(m, i) in view.data.members" :key="i" class="chip static">
                {{ m.name }} <em>{{ m.role }}</em>
              </span>
            </div>
          </div>
          <div class="detail-block">
            <span class="label">属性模板 {{ view.data.properties.length }}</span>
            <div class="row wrap">
              <span v-for="p in view.data.properties" :key="p.id" class="chip static mono">
                {{ p.name || p.id }} <em>{{ p.type }}</em>
              </span>
            </div>
          </div>
        </div>

        <!-- 单条记录（写入结果） -->
        <div v-else-if="view.kind === 'record'" class="record">
          <span v-if="view.data.icon" class="proj-icon">{{ view.data.icon }}</span>
          <div class="record-main">
            <b>{{ view.data.title }}</b>
            <p v-if="view.data.subtitle" class="hint">{{ view.data.subtitle }}</p>
            <div class="row wrap">
              <span v-for="f in view.data.fields" :key="f.key" class="arg">
                <b>{{ f.key }}</b><span>{{ f.value }}</span>
              </span>
            </div>
          </div>
        </div>

        <pre v-else-if="view.kind === 'json'" class="codeblock result-json">{{ JSON.stringify(view.value, null, 2) }}</pre>
        <pre v-else-if="view.kind === 'text'" class="codeblock result-json">{{ view.text }}</pre>
        <p v-else class="hint">（无返回内容）</p>
      </div>

      <div v-if="showRaw" class="raw">
        <div class="row">
          <span class="label">原始返回</span>
          <span class="spacer" />
          <button class="btn ghost sm" type="button" @click="harness.copyText(item.resultText, '工具结果')">
            <Icon name="copy" :size="13" /> 复制
          </button>
        </div>
        <pre class="codeblock raw-json">{{ item.resultText }}</pre>
      </div>
    </div>
  </article>
</template>

<style scoped>
.tool-card {
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--surface);
  overflow: hidden;
}

.tool-card.write {
  border-color: color-mix(in srgb, var(--warn) 26%, var(--line));
}

.tool-card.destructive {
  border-color: color-mix(in srgb, var(--danger) 32%, var(--line));
}

.tool-card.error {
  border-color: color-mix(in srgb, var(--danger) 46%, transparent);
}

.head {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 12px;
  background: var(--surface-2);
  border-bottom: 1px solid var(--line);
}

.tier {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  flex: none;
}

.tier.read {
  color: var(--ok);
  background: var(--ok-soft);
}

.tier.write {
  color: var(--warn);
  background: var(--warn-soft);
}

.tier.destructive {
  color: var(--danger);
  background: var(--danger-soft);
}

.titles {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.label {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-1);
  text-transform: none;
  letter-spacing: 0;
  white-space: nowrap;
}

.name {
  font-size: 11px;
  color: var(--text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dur {
  font-size: 11px;
  color: var(--text-3);
}

.progress {
  height: 2px;
  background: var(--surface-3);
  overflow: hidden;
}

.progress span {
  display: block;
  width: 40%;
  height: 100%;
  background: linear-gradient(90deg, transparent, var(--live), transparent);
  animation: shimmer 1.3s linear infinite;
}

.body {
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.args {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.arg {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 260px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  font-size: 11.5px;
  color: var(--text-2);
}

.arg b {
  color: var(--text-3);
  font-weight: 700;
}

.arg span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.args-json,
.raw-json {
  max-height: 220px;
}

.fact {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
}

.result {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

/* 项目 */
.proj-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 8px;
}

.proj {
  display: flex;
  gap: 9px;
  padding: 9px 10px;
  border-radius: var(--r-md);
  border: 1px solid var(--line);
  background: var(--surface-2);
  transition: all var(--dur) var(--ease);
}

.proj:hover {
  border-color: var(--line-strong);
  background: var(--surface-3);
}

.proj-icon {
  font-size: 19px;
  line-height: 1.2;
  flex: none;
}

.proj-main {
  min-width: 0;
  flex: 1;
}

.proj-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-1);
}

.proj-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 3px;
  min-width: 0;
}

.proj-desc {
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--text-3);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 表格 */
.table-wrap {
  max-height: 330px;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
}

.grid-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}

.grid-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  text-align: left;
  padding: 7px 10px;
  background: var(--surface-3);
  color: var(--text-3);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  border-bottom: 1px solid var(--line);
  white-space: nowrap;
}

.grid-table td {
  padding: 7px 10px;
  border-bottom: 1px solid var(--line);
  color: var(--text-2);
  max-width: 260px;
}

.grid-table tbody tr:last-child td {
  border-bottom: 0;
}

.grid-table td.nowrap {
  white-space: nowrap;
}

.grid-table tbody tr {
  transition: background var(--dur) var(--ease);
}

.grid-table tbody tr:hover {
  background: var(--surface-2);
}

.task-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--text-1);
  font-weight: 600;
}

.t-icon {
  flex: none;
}

.wbs {
  font-size: 10.5px;
  color: var(--text-3);
  flex: none;
}

.overdue {
  color: var(--danger);
  font-weight: 700;
}

/* 依赖 */
.dep-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dep {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border-radius: var(--r-md);
  border: 1px solid var(--line);
  background: var(--surface-2);
  font-size: 12.5px;
}

.dep-node {
  color: var(--text-1);
  font-weight: 600;
}

.dep-arrow {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-3);
}

/* 附件 */
.att-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.att {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--line);
  background: var(--surface-2);
  font-size: 12.5px;
  color: var(--text-3);
}

.att-name {
  flex: 1;
  min-width: 0;
  color: var(--text-1);
  font-weight: 600;
}

/* 仪表盘 */
.dash {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(104px, 1fr));
  gap: 8px;
}

.stat {
  padding: 9px 11px;
  border-radius: var(--r-md);
  border: 1px solid var(--line);
  background: var(--surface-2);
  display: flex;
  flex-direction: column;
  gap: 2px;
  position: relative;
  overflow: hidden;
}

.stat::after {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background: currentColor;
  opacity: 0.85;
}

.stat.brand { color: var(--text-2); }
.stat.live { color: var(--live); }
.stat.ok { color: var(--ok); }
.stat.warn { color: var(--warn); }
.stat.danger { color: var(--danger); }
.stat.mute { color: var(--text-3); }

.stat-value {
  font-size: 21px;
  font-weight: 700;
  line-height: 1.15;
  color: var(--text-1);
}

.stat-label {
  font-size: 11.5px;
  color: var(--text-3);
}

.dash-list {
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  padding: 8px 10px;
  background: var(--surface-2);
}

.dash-list-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.dash-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 0;
  font-size: 12.5px;
  color: var(--text-1);
  min-width: 0;
}

.dash-item .hint {
  flex: none;
  max-width: 130px;
}

.more {
  margin-top: 4px;
}

/* 详情 / 记录 */
.detail,
.record {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.detail-head {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}

.detail-name {
  font-size: 14px;
  color: var(--text-1);
}

.detail-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.chip.static {
  cursor: default;
  font-size: 11.5px;
}

.chip.static:hover {
  border-color: transparent;
  background: var(--surface-2);
  color: var(--text-2);
}

.chip.static em {
  font-style: normal;
  color: var(--text-3);
}

.record {
  flex-direction: row;
  gap: 10px;
  padding: 10px;
  border-radius: var(--r-md);
  border: 1px solid var(--line);
  background: var(--surface-2);
}

.record-main {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  color: var(--text-1);
}

.result-json {
  max-height: 300px;
}

.raw {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px dashed var(--line);
}
</style>