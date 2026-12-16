<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { harness } from '../store/harness'
import { formatDateTime, relativeTime, shortId } from '../lib/format'
import Icon from './IconGlyph.vue'
import PageHeader from './PageHeader.vue'

const decisionFilter = ref<'all' | 'approved' | 'denied' | 'cancelled'>('all')
const expanded = ref<number | null>(null)
const keyword = ref('')
const layout = ref<'grid' | 'list'>('list')
const searchInput = ref<HTMLInputElement | null>(null)
const scroll = ref<HTMLElement | null>(null)

const DECISIONS: Array<{ key: 'all' | 'approved' | 'denied' | 'cancelled'; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'approved', label: '已允许' },
  { key: 'denied', label: '已拒绝' },
  { key: 'cancelled', label: '已取消' },
]

const DECISION_META: Record<string, { label: string; tone: string; icon: string }> = {
  approved: { label: '已允许', tone: 'ok', icon: 'check' },
  denied: { label: '已拒绝', tone: 'danger', icon: 'x' },
  cancelled: { label: '已取消', tone: 'mute', icon: 'clock' },
}

function meta(decision: string) {
  return DECISION_META[decision] ?? { label: decision, tone: 'mute', icon: 'info' }
}

function match(text: string): boolean {
  const q = keyword.value.trim().toLowerCase()
  return !q || text.toLowerCase().includes(q)
}

const visibleAudit = computed(() =>
  harness.audit.value.filter((r) => {
    if (decisionFilter.value !== 'all' && r.decision !== decisionFilter.value) return false
    return match(`${r.toolName} ${r.reason ?? ''}`)
  }),
)

const visibleSessions = computed(() =>
  harness.sessions.value.filter((s) => match(`${s.title} ${s.modelId} ${s.id}`)),
)

const counts = computed(() => ({
  audit: harness.audit.value.length,
  sessions: harness.sessions.value.length,
}))

function focusRecord(): void {
  const id = harness.recordsFocus.value
  if (!id || harness.recordsTab.value !== 'sessions') return
  void nextTick(() => {
    const el = scroll.value?.querySelector<HTMLElement>(`[data-session-id="${CSS.escape(id)}"]`)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  })
}

watch(
  () => harness.searchTick.value,
  () => {
    void nextTick(() => searchInput.value?.focus())
  },
)

watch(() => [harness.recordsFocus.value, harness.recordsTab.value] as const, focusRecord)

onMounted(() => {
  void harness.loadRecords()
  focusRecord()
})
</script>

<template>
  <div class="records-view">
    <PageHeader
      title="本地记录"
      subtitle="审批决策写入本机 SQLite，会话正文由 Pi 以 JSONL 落盘"
    >
      <template #actions>
        <div v-if="harness.recordsTab.value === 'sessions'" class="viewtoggle" role="group" aria-label="布局">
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
          <input ref="searchInput" v-model="keyword" placeholder="搜索记录" aria-label="搜索记录" />
          <button v-if="keyword" class="clear" type="button" aria-label="清空搜索" @click="keyword = ''">
            <Icon name="x" :size="13" />
          </button>
        </div>
        <button
          class="btn primary"
          type="button"
          :disabled="harness.recordsBusy.value"
          @click="harness.loadRecords()"
        >
          <Icon
            :name="harness.recordsBusy.value ? 'spinner' : 'refresh'"
            :class="{ spin: harness.recordsBusy.value }"
            :size="15"
          />
          刷新
        </button>
      </template>

      <template #tabs>
        <div class="tabs">
          <button
            class="tab"
            :class="{ active: harness.recordsTab.value === 'audit' }"
            type="button"
            @click="harness.recordsTab.value = 'audit'"
          >
            审批审计 <span class="count">{{ counts.audit }}</span>
          </button>
          <button
            class="tab"
            :class="{ active: harness.recordsTab.value === 'sessions' }"
            type="button"
            @click="harness.recordsTab.value = 'sessions'"
          >
            会话存档 <span class="count">{{ counts.sessions }}</span>
          </button>
        </div>
        <template v-if="harness.recordsTab.value === 'audit'">
          <span class="tab-sep" />
          <div class="tabs">
            <button
              v-for="d in DECISIONS"
              :key="d.key"
              class="tab sub"
              :class="{ active: decisionFilter === d.key }"
              type="button"
              @click="decisionFilter = d.key"
            >
              {{ d.label }}
            </button>
          </div>
        </template>
      </template>
    </PageHeader>

    <div ref="scroll" class="scroll">
      <template v-if="harness.recordsTab.value === 'audit'">
        <div v-if="!harness.audit.value.length" class="empty-state">
          <Icon name="shield" :size="30" />
          <b>还没有审批记录</b>
          <p>写入与删除类工具被调用时，你的每次决定都会留痕在这里。</p>
        </div>
        <p v-else-if="!visibleAudit.length" class="empty-note">该筛选条件下没有记录。</p>

        <div v-else class="audit-list">
          <article v-for="row in visibleAudit" :key="row.id" class="audit">
            <button class="audit-main" type="button" @click="expanded = expanded === row.id ? null : row.id">
              <span class="badge" :class="meta(row.decision).tone">
                <Icon :name="meta(row.decision).icon" :size="11" />
                {{ meta(row.decision).label }}
              </span>
              <span class="a-tool">
                <b class="truncate">{{ row.toolName }}</b>
                <span class="hint mono">{{ shortId(row.toolCallId, 10) }}</span>
              </span>
              <span class="badge" :class="row.risk === 'destructive' ? 'danger' : 'warn'">
                {{ row.risk === 'destructive' ? '危险' : '写入' }}
              </span>
              <span v-if="row.reason" class="a-reason truncate">{{ row.reason }}</span>
              <span class="a-time mono">{{ formatDateTime(row.createdAt) }}</span>
              <Icon :name="expanded === row.id ? 'chevronDown' : 'chevronRight'" :size="14" />
            </button>
            <div v-if="expanded === row.id" class="audit-detail">
              <span class="label">入参</span>
              <pre class="codeblock">{{ JSON.stringify(row.input, null, 2) }}</pre>
              <div class="row wrap">
                <span v-if="row.sessionId" class="hint mono" :title="row.sessionId">
                  会话 {{ shortId(row.sessionId) }}
                </span>
                <span class="spacer" />
                <button
                  class="btn ghost sm"
                  type="button"
                  @click="harness.copyText(JSON.stringify(row.input, null, 2), '入参')"
                >
                  <Icon name="copy" :size="12" /> 复制入参
                </button>
              </div>
            </div>
          </article>
        </div>
      </template>

      <template v-else>
        <div v-if="!harness.sessions.value.length" class="empty-state">
          <Icon name="archive" :size="30" />
          <b>还没有会话存档</b>
          <p>发出第一条消息后，Pi 会创建 JSONL 会话文件并登记在此。</p>
          <button class="btn primary" type="button" @click="harness.navigate('chat')">开始新对话</button>
        </div>
        <p v-else-if="!visibleSessions.length" class="empty-note">没有匹配的会话。</p>

        <div v-else class="sessions" :class="layout">
          <article
            v-for="s in visibleSessions"
            :key="s.id"
            class="session"
            :data-session-id="s.id"
            :class="{ focus: harness.recordsFocus.value === s.id }"
          >
            <span class="s-icon"><Icon name="chat" :size="16" /></span>
            <div class="s-main">
              <b class="truncate">{{ s.title || '未命名会话' }}</b>
              <span class="hint mono truncate" :title="s.id">{{ s.modelId }} · {{ shortId(s.id) }}</span>
            </div>
            <span class="hint s-time">{{ relativeTime(s.updatedAt) }}</span>
            <button
              class="btn ghost icon sm"
              type="button"
              title="复制会话文件路径"
              aria-label="复制会话文件路径"
              @click="harness.copyText(s.filePath, '会话文件路径')"
            >
              <Icon name="copy" :size="14" />
            </button>
          </article>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.records-view {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  min-height: 0;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  background: var(--surface);
  box-shadow: var(--shadow-1);
  overflow: hidden;
}

.searchbox {
  width: 200px;
}

.tab-sep {
  width: 1px;
  height: 18px;
  background: var(--line-strong);
}

.tab.sub {
  height: 28px;
  font-size: 12.5px;
  padding: 0 11px;
}

.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 32px 28px;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 64px 0;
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

.empty-state .btn {
  margin-top: 6px;
}

.audit-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.audit {
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
  overflow: hidden;
}

.audit-main {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 13px;
  border: 0;
  background: transparent;
  cursor: pointer;
  text-align: left;
  color: var(--text-3);
  transition: background var(--dur) var(--ease);
}

.audit-main:hover {
  background: var(--surface-2);
}

.a-tool {
  display: flex;
  flex-direction: column;
  min-width: 0;
  width: 200px;
  flex: none;
}

.a-tool b {
  font-size: 12.5px;
  color: var(--text-1);
  font-family: var(--font-mono);
  font-weight: 500;
}

.a-reason {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  color: var(--text-2);
}

.a-time {
  font-size: 11.5px;
  margin-left: auto;
  flex: none;
}

.audit-detail {
  padding: 0 13px 13px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.audit-detail .codeblock {
  max-height: 220px;
}

.sessions.list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sessions.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 10px;
}

.session {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 13px;
  border-radius: var(--r-lg);
  border: 1px solid var(--line);
  background: var(--surface);
  transition:
    background var(--dur) var(--ease),
    border-color var(--dur) var(--ease);
}

.session:hover {
  background: var(--surface-2);
}

.session.focus {
  border-color: var(--text-1);
}

.sessions.grid .session {
  display: grid;
  grid-template-columns: auto 1fr auto;
  grid-template-areas:
    'icon main copy'
    'time time time';
  row-gap: 8px;
}

.sessions.grid .s-icon { grid-area: icon; }
.sessions.grid .s-main { grid-area: main; }
.sessions.grid .s-time { grid-area: time; }
.sessions.grid .btn { grid-area: copy; }

.s-icon {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: var(--r-pill);
  background: var(--surface-2);
  color: var(--text-2);
  flex: none;
}

.s-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.s-main b {
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text-1);
}

.s-time {
  flex: none;
  font-size: 11.5px;
}

@media (max-width: 1080px) {
  .scroll {
    padding: 14px 20px 24px;
  }

  .searchbox {
    width: 150px;
  }

  .a-tool {
    width: 140px;
  }

  .a-reason {
    display: none;
  }
}
</style>