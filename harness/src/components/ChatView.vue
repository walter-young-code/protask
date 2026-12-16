<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { harness } from '../store/harness'
import { formatDuration } from '../lib/format'
import ApprovalCard from './ApprovalCard.vue'
import ComposerBar from './ComposerBar.vue'
import EmptyStage from './EmptyStage.vue'
import Icon from './IconGlyph.vue'
import InspectorPanel from './InspectorPanel.vue'
import MessageItem from './MessageItem.vue'
import ToolCallCard from './ToolCallCard.vue'

const stream = ref<HTMLElement | null>(null)
const nearBottom = ref(true)
const composer = ref<InstanceType<typeof ComposerBar> | null>(null)
const flashId = ref<number | null>(null)

const hasItems = computed(() => harness.items.value.length > 0)

const lastTextLen = computed(() => {
  const last = harness.items.value[harness.items.value.length - 1]
  if (!last) return 0
  if (last.kind === 'assistant') return last.text.length + last.thinking.length
  if (last.kind === 'tool') return last.resultText.length
  return 0
})

const lastUserText = computed(() => {
  for (let i = harness.items.value.length - 1; i >= 0; i -= 1) {
    const item = harness.items.value[i]
    if (item.kind === 'user') return item.text
  }
  return ''
})

function onScroll(): void {
  const el = stream.value
  if (!el) return
  nearBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 90
}

function toBottom(smooth = true): void {
  const el = stream.value
  if (!el) return
  if (smooth) {
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  } else {
    el.scrollTop = el.scrollHeight
    requestAnimationFrame(() => {
      if (stream.value) stream.value.scrollTop = stream.value.scrollHeight
    })
  }
  nearBottom.value = true
}

function jump(id: number): void {
  const el = stream.value?.querySelector<HTMLElement>(`[data-item-id="${id}"]`)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  flashId.value = id
  setTimeout(() => {
    if (flashId.value === id) flashId.value = null
  }, 1400)
}

function jumpToApproval(): void {
  const first = harness.pendingApprovals.value[0]
  if (first) jump(first.id)
}

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape' && harness.busy.value) harness.abort()
}

watch(
  () => [harness.items.value.length, lastTextLen.value] as const,
  ([count]) => {
    if (!count) {
      void nextTick(() => {
        if (stream.value) stream.value.scrollTop = 0
        nearBottom.value = true
      })
      return
    }
    if (nearBottom.value) void nextTick(() => toBottom(false))
  },
  { flush: 'post' },
)

onMounted(() => {
  window.addEventListener('keydown', onKey)
  void nextTick(() => {
    if (hasItems.value) toBottom(false)
    else if (stream.value) stream.value.scrollTop = 0
    composer.value?.focus()
  })
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="chat">
    <div class="stream-col">
      <header class="chat-head">
        <b class="truncate">{{ harness.sessionTitle.value }}</b>
        <span v-if="harness.busy.value" class="badge live">
          <span class="pulse on" /> 运行中 {{ formatDuration(harness.elapsed.value) }}
        </span>
        <span class="spacer" />
        <button
          class="btn ghost icon round"
          type="button"
          :disabled="harness.resetting.value"
          title="新会话 (Ctrl+Shift+O)"
          aria-label="新会话"
          @click="harness.newSession()"
        >
          <Icon
            :name="harness.resetting.value ? 'spinner' : 'edit'"
            :class="{ spin: harness.resetting.value }"
            :size="17"
          />
        </button>
        <button
          class="btn ghost icon round"
          type="button"
          :disabled="!hasItems"
          title="导出为 Markdown (Ctrl+E)"
          aria-label="导出为 Markdown"
          @click="harness.exportTranscript()"
        >
          <Icon name="download" :size="17" />
        </button>
        <button
          class="btn ghost icon round"
          type="button"
          :class="{ on: harness.inspectorOpen.value }"
          :title="harness.inspectorOpen.value ? '收起运行面板 (Ctrl+\\)' : '展开运行面板 (Ctrl+\\)'"
          :aria-pressed="harness.inspectorOpen.value"
          @click="harness.inspectorOpen.value = !harness.inspectorOpen.value"
        >
          <Icon name="panel" :size="17" />
        </button>
      </header>

      <div v-if="harness.chatError.value" class="banner-wrap">
        <div class="banner">
          <Icon name="alert" :size="15" />
          <span class="banner-text">{{ harness.chatError.value }}</span>
          <button
            v-if="lastUserText && !harness.busy.value"
            class="btn sm"
            type="button"
            @click="harness.send(lastUserText)"
          >
            <Icon name="refresh" :size="13" /> 重试上一条
          </button>
          <button
            class="btn ghost icon sm"
            type="button"
            aria-label="关闭错误提示"
            @click="harness.chatError.value = ''"
          >
            <Icon name="x" :size="14" />
          </button>
        </div>
      </div>

      <div v-if="harness.pendingApprovals.value.length" class="pending-bar">
        <button class="pending-pill" type="button" @click="jumpToApproval">
          <span class="pulse on" />
          {{ harness.pendingApprovals.value.length }} 个操作等待授权
          <Icon name="chevronDown" :size="13" />
        </button>
      </div>

      <div ref="stream" class="stream" :class="{ centered: !hasItems }" @scroll="onScroll">
        <EmptyStage v-if="!hasItems">
          <ComposerBar ref="composer" :show-quick="false" />
        </EmptyStage>

        <div v-else class="thread">
          <div
            v-for="item in harness.items.value"
            :key="item.id"
            :data-item-id="item.id"
            class="slot"
            :class="{ flash: flashId === item.id }"
          >
            <ApprovalCard v-if="item.kind === 'approval'" :item="item" />
            <ToolCallCard v-else-if="item.kind === 'tool'" :item="item" />
            <MessageItem v-else :item="item" />
          </div>
          <div class="thread-end" />
        </div>
      </div>

      <div v-if="hasItems" class="dock">
        <button v-if="!nearBottom" class="to-bottom" type="button" aria-label="回到最新" @click="toBottom()">
          <Icon name="chevronDown" :size="17" />
        </button>
        <div class="dock-inner">
          <ComposerBar ref="composer" />
        </div>
      </div>
    </div>

    <InspectorPanel v-if="harness.inspectorOpen.value" @jump="jump" />
  </div>
</template>

<style scoped>
.chat {
  display: flex;
  flex: 1;
  min-height: 0;
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  background: var(--surface);
  box-shadow: var(--shadow-1);
  overflow: hidden;
}

.stream-col {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.chat-head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 52px;
  flex: none;
  padding: 0 16px 0 24px;
  border-bottom: 1px solid var(--line);
}

.chat-head b {
  font-size: 15px;
  font-weight: 600;
  min-width: 0;
  max-width: 46%;
}

.banner-wrap {
  flex: none;
  padding: 0 24px 6px;
  display: flex;
  justify-content: center;
}

.banner {
  display: flex;
  align-items: center;
  gap: 9px;
  width: min(var(--thread-w), 100%);
  padding: 9px 12px;
  border-radius: var(--r-lg);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13px;
}

.banner-text {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}

.pending-bar {
  display: flex;
  justify-content: center;
  padding: 0 24px 8px;
  flex: none;
}

.pending-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 14px;
  border-radius: var(--r-pill);
  border: 1px solid transparent;
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--dur) var(--ease);
}

.pending-pill:hover {
  background: color-mix(in srgb, var(--warn) 16%, var(--warn-soft));
}

.stream {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 24px 4px;
  display: flex;
  flex-direction: column;
}

.stream.centered {
  padding-bottom: 24px;
}

.thread {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: min(var(--thread-w), 100%);
  margin: 0 auto;
}

.slot {
  border-radius: var(--r-lg);
  transition: box-shadow 400ms var(--ease);
}

.slot.flash {
  box-shadow: 0 0 0 2px var(--text-1);
}

.thread-end {
  height: 8px;
  flex: none;
}

.dock {
  position: relative;
  flex: none;
  padding: 10px 24px 14px;
  border-top: 1px solid var(--line);
}

.dock-inner {
  width: min(var(--thread-w), 100%);
  margin: 0 auto;
}

.to-bottom {
  position: absolute;
  top: -42px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 6;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: var(--r-pill);
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--text-1);
  cursor: pointer;
  box-shadow: var(--shadow-2);
}

.to-bottom:hover {
  background: var(--surface-2);
}

@media (max-width: 900px) {
  .chat-head {
    padding: 0 10px 0 16px;
  }

  .stream,
  .dock,
  .banner-wrap,
  .pending-bar {
    padding-left: 14px;
    padding-right: 14px;
  }
}
</style>