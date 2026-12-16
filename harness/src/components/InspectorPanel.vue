<script setup lang="ts">
import { computed } from 'vue'
import { harness } from '../store/harness'
import { formatDuration, formatNumber, shortId } from '../lib/format'
import Icon from './IconGlyph.vue'

const emit = defineEmits<{ jump: [id: number] }>()

const usageTotal = computed(() => Math.max(1, harness.usage.input + harness.usage.output))
const inputPct = computed(() => Math.round((harness.usage.input / usageTotal.value) * 100))

const TIER_TONE: Record<string, string> = { read: 'ok', write: 'warn', destructive: 'danger' }

function stateOf(item: { done: boolean; isError: boolean; blocked: boolean }): string {
  if (item.blocked) return 'danger'
  if (!item.done) return 'live'
  return item.isError ? 'danger' : 'ok'
}

const BOUNDARIES = [
  { icon: 'lock', text: '内置 read/bash/edit/write 已禁用' },
  { icon: 'shield', text: '不加载本机技能、模板与 AGENTS.md' },
  { icon: 'eye', text: '只读工具预授权，直接执行' },
  { icon: 'alert', text: '写入需审批，删除需二次确认' },
]
</script>

<template>
  <aside class="inspector">
    <section class="block">
      <header class="block-head">
        <Icon name="gauge" :size="14" />
        <b>运行状态</b>
        <span class="spacer" />
        <span class="badge" :class="harness.busy.value ? 'live' : 'mute'">
          <span class="pulse" :class="{ on: harness.busy.value }" />
          {{ harness.busy.value ? '生成中' : '空闲' }}
        </span>
      </header>
      <div class="kv">
        <span>本轮耗时</span>
        <b class="mono">{{ harness.busy.value ? formatDuration(harness.elapsed.value) : '—' }}</b>
      </div>
      <div class="kv">
        <span>模型</span>
        <b class="mono truncate">{{ harness.model.value.modelId || '未配置' }}</b>
      </div>
      <div class="kv">
        <span>接口</span>
        <b class="mono truncate">{{ harness.model.value.api }}</b>
      </div>
    </section>

    <section class="block">
      <header class="block-head">
        <Icon name="bolt" :size="14" />
        <b>本会话用量</b>
      </header>
      <div class="meter" role="img" :aria-label="`输入 ${harness.usage.input} tokens，输出 ${harness.usage.output} tokens`">
        <span class="in" :style="{ width: `${inputPct}%` }" />
      </div>
      <div class="legend">
        <span><i class="sw in" />输入 {{ formatNumber(harness.usage.input) }}</span>
        <span><i class="sw out" />输出 {{ formatNumber(harness.usage.output) }}</span>
      </div>
      <div class="mini-grid">
        <div><b class="mono">{{ formatNumber(harness.usage.total) }}</b><span>合计 tokens</span></div>
        <div><b class="mono">{{ harness.usage.turns }}</b><span>模型轮次</span></div>
        <div><b class="mono">{{ harness.usage.toolCalls }}</b><span>工具调用</span></div>
      </div>
    </section>

    <section class="block grow">
      <header class="block-head">
        <Icon name="history" :size="14" />
        <b>工具时间线</b>
        <span class="spacer" />
        <span class="hint">{{ harness.toolTimeline.value.length }}</span>
      </header>
      <div class="timeline">
        <p v-if="!harness.toolTimeline.value.length" class="hint none">
          本轮还没有工具调用。只读查询会自动执行并在这里留痕。
        </p>
        <button
          v-for="item in harness.toolTimeline.value"
          :key="item.id"
          class="tl"
          type="button"
          @click="emit('jump', item.id)"
        >
          <span class="tl-dot" :class="stateOf(item)" />
          <span class="tl-main">
            <span class="tl-name truncate">{{ item.label }}</span>
            <span class="tl-meta mono truncate">{{ item.toolName }}</span>
          </span>
          <span class="badge sm" :class="TIER_TONE[item.tier]">
            {{ item.tier === 'read' ? '读' : item.tier === 'write' ? '写' : '删' }}
          </span>
          <span v-if="item.durationMs !== undefined" class="tl-dur mono">
            {{ formatDuration(item.durationMs) }}
          </span>
        </button>
      </div>
    </section>

    <section class="block">
      <header class="block-head">
        <Icon name="shield" :size="14" />
        <b>安全边界</b>
        <span class="spacer" />
        <span class="badge ok">{{ harness.agent.value.activeTools.length }} 工具</span>
      </header>
      <ul class="bounds">
        <li v-for="b in BOUNDARIES" :key="b.text">
          <Icon :name="b.icon" :size="13" />
          <span>{{ b.text }}</span>
        </li>
      </ul>
      <div v-if="harness.agent.value.sessionId" class="kv session">
        <span>会话 ID</span>
        <button
          class="copy-id mono"
          type="button"
          title="复制完整会话 ID"
          @click="harness.copyText(harness.agent.value.sessionId!, '会话 ID')"
        >
          {{ shortId(harness.agent.value.sessionId!) }}
          <Icon name="copy" :size="11" />
        </button>
      </div>
    </section>
  </aside>
</template>

<style scoped>
.inspector {
  width: var(--inspector-w);
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px 16px 16px;
  overflow-y: auto;
  border-left: 1px solid var(--line);
  background: var(--surface);
}

.block {
  padding: 0 0 14px;
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.block:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.block.grow {
  flex: 1;
  min-height: 140px;
}

.block-head {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--text-1);
}

.block-head svg {
  color: var(--text-3);
}

.block-head b {
  font-size: 12px;
  letter-spacing: 0.02em;
}

.kv {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--text-3);
  min-width: 0;
}

.kv b {
  color: var(--text-1);
  font-weight: 600;
  max-width: 160px;
}

.meter {
  height: 7px;
  border-radius: var(--r-pill);
  background: var(--surface-3);
  overflow: hidden;
}

.meter .in {
  display: block;
  height: 100%;
  background: var(--text-1);
  transition: width 400ms var(--ease);
}

.legend {
  display: flex;
  gap: 12px;
  font-size: 11px;
  color: var(--text-3);
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.sw {
  width: 8px;
  height: 8px;
  border-radius: 3px;
  display: inline-block;
}

.sw.in {
  background: var(--text-1);
}

.sw.out {
  background: var(--live);
}

.mini-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.mini-grid div {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 7px 8px;
  border-radius: var(--r-sm);
  background: var(--surface-2);
}

.mini-grid b {
  font-size: 14px;
  color: var(--text-1);
}

.mini-grid span {
  font-size: 10px;
  color: var(--text-3);
}

.timeline {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
  min-height: 0;
}

.none {
  line-height: 1.6;
}

.tl {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 6px 8px;
  border-radius: var(--r-sm);
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  text-align: left;
  transition: all var(--dur) var(--ease);
}

.tl:hover {
  background: var(--surface-3);
  border-color: var(--line);
}

.tl-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
  background: var(--text-3);
}

.tl-dot.ok { background: var(--ok); }
.tl-dot.live { background: var(--live); animation: caret 1.2s infinite; }
.tl-dot.danger { background: var(--danger); }

.tl-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.tl-name {
  font-size: 12px;
  color: var(--text-1);
  font-weight: 600;
}

.tl-meta {
  font-size: 10px;
  color: var(--text-3);
}

.badge.sm {
  padding: 1px 6px;
  font-size: 10px;
}

.tl-dur {
  font-size: 10px;
  color: var(--text-3);
  flex: none;
}

.bounds {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.bounds li {
  display: flex;
  gap: 7px;
  align-items: flex-start;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--text-3);
}

.bounds svg {
  flex: none;
  margin-top: 2px;
  color: var(--ok);
}

.session {
  padding-top: 7px;
  border-top: 1px dashed var(--line);
}

.copy-id {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: var(--r-pill);
  border: 1px solid var(--line);
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 11px;
  cursor: pointer;
}

.copy-id:hover {
  border-color: var(--line-strong);
  color: var(--text-1);
}
</style>