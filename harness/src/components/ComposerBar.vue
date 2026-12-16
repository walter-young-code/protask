<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { harness } from '../store/harness'
import Icon from './IconGlyph.vue'

const props = withDefaults(defineProps<{ showQuick?: boolean }>(), { showQuick: true })

const input = ref('')
const behavior = ref<'steer' | 'followUp'>('followUp')
const area = ref<HTMLTextAreaElement | null>(null)

const QUICK = ['列出我参与的项目', '看看仪表盘里的逾期任务', '搜索关键词「发布」的任务']

function grow(): void {
  const el = area.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 200)}px`
}

watch(input, () => {
  void nextTick(grow)
})

watch(
  () => harness.composerTick.value,
  () => {
    void nextTick(() => area.value?.focus())
  },
)

watch(
  () => harness.composerClearTick.value,
  () => {
    input.value = ''
    void nextTick(grow)
  },
)

async function submit(): Promise<void> {
  const text = input.value.trim()
  if (!text) return
  if (!harness.ready.value) {
    harness.openSetup()
    harness.toast('请先完成登录与模型配置', 'warn')
    return
  }
  input.value = ''
  grow()
  if (harness.busy.value) {
    await harness.send(text, behavior.value)
    return
  }
  await harness.send(text)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Enter') return
  if (event.shiftKey) return
  event.preventDefault()
  void submit()
}

function insert(text: string): void {
  input.value = text
  void nextTick(() => {
    grow()
    area.value?.focus()
  })
}

defineExpose({ focus: () => area.value?.focus() })
</script>

<template>
  <div class="composer-wrap">
    <div v-if="harness.queue.value.steering.length || harness.queue.value.followUp.length" class="queued">
      <span v-for="(text, i) in harness.queue.value.steering" :key="`s${i}`" class="q steer">
        <Icon name="bolt" :size="12" /> 插队：{{ text }}
      </span>
      <span v-for="(text, i) in harness.queue.value.followUp" :key="`f${i}`" class="q follow">
        <Icon name="clock" :size="12" /> 排队：{{ text }}
      </span>
    </div>

    <div v-if="props.showQuick && harness.ready.value && !harness.busy.value" class="quick">
      <button v-for="q in QUICK" :key="q" class="chip" type="button" @click="insert(q)">
        {{ q }}
      </button>
    </div>

    <div class="composer" :class="{ disabled: !harness.ready.value }">
      <textarea
        ref="area"
        v-model="input"
        class="area"
        rows="1"
        :placeholder="
          harness.ready.value ? '问问 ProTask，或让 Agent 动手改点什么…' : '先完成 ProTask 登录与模型配置，然后开始对话'
        "
        aria-label="对话输入"
        @keydown="onKeydown"
        @input="grow"
      />

      <div class="bar">
        <button
          class="model-chip"
          type="button"
          :title="harness.model.value.modelId ? '更改模型与端点' : '配置模型'"
          @click="harness.openSettings('model')"
        >
          <Icon name="cpu" :size="14" />
          <span class="truncate">{{ harness.model.value.modelId || '未配置模型' }}</span>
          <Icon name="chevronDown" :size="12" />
        </button>

        <div v-if="harness.busy.value" class="seg" role="group" aria-label="流式中发送策略">
          <button type="button" :class="{ active: behavior === 'steer' }" @click="behavior = 'steer'">
            <Icon name="bolt" :size="12" /> 插队
          </button>
          <button type="button" :class="{ active: behavior === 'followUp' }" @click="behavior = 'followUp'">
            <Icon name="clock" :size="12" /> 排队
          </button>
        </div>

        <span class="spacer" />

        <span v-if="input.length" class="count mono">{{ input.length }}</span>
        <button
          v-if="harness.busy.value"
          class="round-btn stop"
          type="button"
          title="停止生成 (Esc)"
          aria-label="停止生成"
          @click="harness.abort()"
        >
          <Icon name="stop" :size="14" />
        </button>
        <button
          class="round-btn send"
          type="button"
          :disabled="!input.trim()"
          :title="harness.busy.value ? '按所选策略发送' : '发送（Enter）'"
          :aria-label="harness.busy.value ? '追加发送' : '发送'"
          @click="submit"
        >
          <Icon name="arrowUp" :size="18" />
        </button>
      </div>
    </div>

    <p class="foot">
      {{ harness.busy.value ? '插队会打断当前生成，排队的消息本轮结束后处理' : 'Enter 发送 · Shift + Enter 换行 · 写入类工具需要你审批' }}
    </p>
  </div>
</template>

<style scoped>
.composer-wrap {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.queued {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.q {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: var(--r-pill);
  font-size: 12px;
  border: 1px solid var(--line);
  color: var(--text-2);
  background: var(--surface-2);
}

.q.steer {
  color: var(--warn);
  background: var(--warn-soft);
  border-color: transparent;
}

.q.follow {
  color: var(--info);
  background: var(--info-soft);
  border-color: transparent;
}

.quick {
  display: flex;
  gap: 7px;
  flex-wrap: wrap;
}

.quick .chip {
  height: 28px;
  font-size: 12.5px;
  padding: 0 11px;
}

.composer {
  border-radius: 26px;
  background: var(--surface-2);
  border: 1px solid transparent;
  transition:
    border-color var(--dur) var(--ease),
    box-shadow var(--dur) var(--ease),
    background var(--dur) var(--ease);
}

.composer:focus-within {
  border-color: var(--line-strong);
  box-shadow: var(--shadow-1);
}

.composer.disabled {
  opacity: 0.9;
}

.area {
  display: block;
  width: 100%;
  min-height: 52px;
  max-height: 200px;
  padding: 15px 18px 2px;
  border: 0;
  background: transparent;
  color: var(--text-1);
  font-size: 14.5px;
  line-height: 1.6;
  resize: none;
  overflow-y: auto;
}

.area:focus {
  outline: none;
}

.area::placeholder {
  color: var(--text-3);
}

.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px 10px 12px;
}

.model-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 210px;
  height: 30px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--r-pill);
  background: transparent;
  color: var(--text-2);
  font-size: 12.5px;
  cursor: pointer;
  transition: background var(--dur) var(--ease);
}

.model-chip:hover {
  background: var(--surface-3);
  color: var(--text-1);
}

.model-chip svg {
  flex: none;
}

.count {
  font-size: 11.5px;
  color: var(--text-3);
}

.seg {
  display: inline-flex;
  padding: 2px;
  gap: 2px;
  border-radius: var(--r-pill);
  background: var(--surface-3);
}

.seg button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 11px;
  border: 0;
  border-radius: var(--r-pill);
  background: transparent;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all var(--dur) var(--ease);
}

.seg button.active {
  background: var(--surface);
  color: var(--text-1);
  box-shadow: var(--shadow-1);
}

.round-btn {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  flex: none;
  border: 0;
  border-radius: var(--r-pill);
  background: var(--primary);
  color: var(--primary-fg);
  cursor: pointer;
  transition:
    background var(--dur) var(--ease),
    opacity var(--dur) var(--ease),
    transform var(--dur) var(--ease);
}

.round-btn:hover:not(:disabled) {
  background: var(--primary-hi);
}

.round-btn:active:not(:disabled) {
  transform: scale(0.94);
}

.round-btn:disabled {
  background: var(--surface-4);
  color: var(--text-3);
  cursor: default;
}

.foot {
  text-align: center;
  font-size: 11.5px;
  color: var(--text-3);
}

@media (max-width: 720px) {
  .model-chip {
    max-width: 130px;
  }

  .foot {
    display: none;
  }
}
</style>