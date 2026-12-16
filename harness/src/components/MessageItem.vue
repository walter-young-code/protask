<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ChatItem } from '../store/harness'
import { harness } from '../store/harness'
import { renderMarkdown } from '../lib/markdown'
import { formatClock } from '../lib/format'
import Icon from './IconGlyph.vue'

const props = defineProps<{ item: ChatItem }>()
const thinkingOpen = ref(false)

const html = computed(() =>
  props.item.kind === 'assistant' ? renderMarkdown(props.item.text) : '',
)

const NOTICE_ICON: Record<string, string> = {
  info: 'info',
  error: 'alert',
  ok: 'check',
  warn: 'clock',
}
</script>

<template>
  <div v-if="item.kind === 'user'" class="user-row rise">
    <div class="user-side">
      <div class="user-bubble">
        <p>{{ item.text }}</p>
      </div>
      <div class="user-actions">
        <span class="time mono">{{ formatClock(item.at) }}</span>
        <button
          class="mini"
          type="button"
          title="复制这条消息"
          aria-label="复制这条消息"
          @click="harness.copyText(item.text, '消息')"
        >
          <Icon name="copy" :size="14" />
        </button>
      </div>
    </div>
  </div>

  <div v-else-if="item.kind === 'assistant'" class="bot-row rise">
    <div v-if="item.thinking" class="think">
      <button class="think-toggle" type="button" @click="thinkingOpen = !thinkingOpen">
        <Icon name="spark" :size="14" />
        {{ item.streaming && !item.text ? '正在思考' : '思考过程' }}
        <span class="think-len">{{ item.thinking.length }} 字</span>
        <Icon :name="thinkingOpen ? 'chevronDown' : 'chevronRight'" :size="13" />
      </button>
      <pre v-if="thinkingOpen" class="think-body">{{ item.thinking }}</pre>
    </div>

    <div v-if="item.text" class="md" v-html="html" />
    <p v-else-if="item.streaming" class="waiting">
      <span class="pulse on" /> 正在组织回答<span class="dots"><i>.</i><i>.</i><i>.</i></span>
    </p>
    <p v-else class="hint">（空回复）</p>

    <div class="bot-foot" :class="{ visible: item.streaming }">
      <button
        v-if="item.text"
        class="mini"
        type="button"
        title="复制回复"
        aria-label="复制回复"
        @click="harness.copyText(item.text, '回复')"
      >
        <Icon name="copy" :size="14" />
      </button>
      <span v-if="item.streaming" class="badge live sm"><span class="pulse on" /> 生成中</span>
      <span class="spacer" />
      <span v-if="item.usage" class="usage mono">{{ item.usage }}</span>
      <span class="time mono">{{ formatClock(item.at) }}</span>
    </div>
  </div>

  <div v-else-if="item.kind === 'notice'" class="notice rise" :class="item.tone">
    <Icon :name="NOTICE_ICON[item.tone]" :size="14" />
    <span>{{ item.text }}</span>
    <span class="mono time">{{ formatClock(item.at) }}</span>
  </div>
</template>

<style scoped>
.user-row {
  display: flex;
  justify-content: flex-end;
}

.user-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  max-width: min(620px, 82%);
}

.user-bubble {
  padding: 10px 16px;
  border-radius: 20px;
  background: var(--surface-2);
  color: var(--text-1);
}

.user-bubble p {
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 14.5px;
  line-height: 1.65;
}

.user-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}

.user-row:hover .user-actions,
.user-actions:focus-within {
  opacity: 1;
}

.mini {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  color: var(--text-3);
  cursor: pointer;
  transition: all var(--dur) var(--ease);
}

.mini:hover {
  background: var(--surface-3);
  color: var(--text-1);
}

.time {
  font-size: 11px;
  color: var(--text-3);
}

.bot-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.think {
  border-radius: var(--r-md);
  background: var(--surface-2);
  overflow: hidden;
}

.think-toggle {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 8px 12px;
  border: 0;
  background: transparent;
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}

.think-toggle:hover {
  color: var(--text-1);
}

.think-toggle svg:first-child {
  color: var(--think);
}

.think-len {
  margin-left: auto;
  font-weight: 400;
  font-size: 11.5px;
  color: var(--text-3);
}

.think-body {
  margin: 0;
  padding: 0 12px 10px;
  color: var(--text-2);
  font-family: var(--font-ui);
  font-size: 12.5px;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 260px;
  overflow: auto;
}

.bot-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 26px;
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}

.bot-row:hover .bot-foot,
.bot-foot:focus-within,
.bot-foot.visible {
  opacity: 1;
}

.usage {
  font-size: 11px;
  color: var(--text-3);
}

.waiting {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--text-3);
  font-size: 13.5px;
}

.dots i {
  font-style: normal;
  animation: caret 1.4s infinite;
}

.dots i:nth-child(2) {
  animation-delay: 0.2s;
}

.dots i:nth-child(3) {
  animation-delay: 0.4s;
}

.notice {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 13px;
  border-radius: var(--r-pill);
  background: var(--surface-2);
  font-size: 12.5px;
  color: var(--text-2);
}

.notice .time {
  margin-left: auto;
}

.notice svg {
  flex: none;
}

.notice.info { color: var(--info); background: var(--info-soft); }
.notice.ok { color: var(--ok); background: var(--ok-soft); }
.notice.warn { color: var(--warn); background: var(--warn-soft); }
.notice.error { color: var(--danger); background: var(--danger-soft); }

/* Markdown 正文 */
.md {
  font-size: 14.5px;
  line-height: 1.8;
  color: var(--text-1);
  word-break: break-word;
}

.md :deep(.md-p) {
  margin: 0 0 12px;
}

.md :deep(.md-p:last-child) {
  margin-bottom: 0;
}

.md :deep(.md-h) {
  margin: 18px 0 8px;
  color: var(--text-1);
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: -0.01em;
}

.md :deep(h1.md-h) { font-size: 20px; }
.md :deep(h2.md-h) { font-size: 17px; }
.md :deep(h3.md-h) { font-size: 15px; }
.md :deep(h4.md-h),
.md :deep(h5.md-h),
.md :deep(h6.md-h) { font-size: 14.5px; }

.md :deep(.md-list) {
  margin: 0 0 12px;
  padding-left: 22px;
}

.md :deep(.md-list li) {
  margin: 4px 0;
}

.md :deep(.md-list li::marker) {
  color: var(--text-3);
}

.md :deep(.md-code-inline) {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--surface-3);
  color: var(--text-1);
  font-family: var(--font-mono);
  font-size: 12.5px;
}

.md :deep(.md-codeblock) {
  position: relative;
  margin: 0 0 12px;
  border-radius: var(--r-md);
  border: 1px solid var(--line);
  background: var(--surface-2);
  overflow: hidden;
}

.md :deep(.md-codeblock pre) {
  margin: 0;
  padding: 12px 14px;
  overflow: auto;
  max-height: 340px;
}

.md :deep(.md-codeblock code) {
  font-family: var(--font-mono);
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--text-1);
  white-space: pre;
}

.md :deep(.md-code-lang) {
  position: absolute;
  top: 0;
  right: 0;
  padding: 2px 9px;
  border-radius: 0 0 0 8px;
  background: var(--surface-3);
  color: var(--text-3);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.md :deep(.md-quote) {
  margin: 0 0 12px;
  padding: 4px 14px;
  border-left: 3px solid var(--line-strong);
  color: var(--text-2);
}

.md :deep(.md-hr) {
  border: 0;
  height: 1px;
  background: var(--line);
  margin: 14px 0;
}

.md :deep(.md-link) {
  color: var(--info);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.md :deep(.md-table-wrap) {
  overflow: auto;
  margin: 0 0 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
}

.md :deep(.md-table) {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.md :deep(.md-table th) {
  text-align: left;
  padding: 8px 12px;
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
}

.md :deep(.md-table td) {
  padding: 8px 12px;
  border-top: 1px solid var(--line);
}

.md :deep(strong) {
  color: var(--text-1);
  font-weight: 600;
}
</style>