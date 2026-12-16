<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ChatItem } from '../store/harness'
import { harness } from '../store/harness'
import Icon from './IconGlyph.vue'

type ApprovalItem = Extract<ChatItem, { kind: 'approval' }>

const props = defineProps<{ item: ApprovalItem }>()
const showInput = ref(true)

const destructive = computed(() => props.item.risk === 'destructive')
const inputJson = computed(() => JSON.stringify(props.item.input ?? {}, null, 2))
const canApprove = computed(() => !destructive.value || props.item.confirm)

const STATE_LABEL: Record<ApprovalItem['state'], string> = {
  pending: '等待你的决定',
  approved: '已允许执行',
  denied: '已拒绝',
  cancelled: '已取消',
}

const STATE_TONE: Record<ApprovalItem['state'], string> = {
  pending: 'warn',
  approved: 'ok',
  denied: 'danger',
  cancelled: 'mute',
}

function decide(approved: boolean): void {
  void harness.respondApproval(props.item, approved)
}
</script>

<template>
  <article
    class="approval rise"
    :class="{ destructive, resolved: item.state !== 'pending' }"
    :role="item.state === 'pending' ? 'alertdialog' : undefined"
    :aria-label="`${destructive ? '危险操作' : '写入操作'}审批：${item.title}`"
  >
    <header class="head">
      <span class="icon">
        <Icon :name="destructive ? 'alert' : 'shield'" :size="17" />
      </span>
      <div class="titles">
        <span class="kicker">{{ destructive ? '危险操作 · 不可恢复' : '写入操作 · 需要授权' }}</span>
        <b class="title">{{ item.title }}</b>
      </div>
      <span class="badge" :class="STATE_TONE[item.state]">
        <span v-if="item.state === 'pending'" class="pulse on" />
        <span v-else class="dot" />
        {{ STATE_LABEL[item.state] }}
      </span>
    </header>

    <div class="body">
      <div class="row">
        <span class="hint mono">{{ item.toolName }}</span>
        <span class="spacer" />
        <button class="btn ghost sm" type="button" @click="showInput = !showInput">
          <Icon :name="showInput ? 'chevronDown' : 'chevronRight'" :size="13" />
          {{ showInput ? '收起入参' : '查看入参' }}
        </button>
      </div>
      <pre v-if="showInput" class="codeblock input-json">{{ inputJson }}</pre>

      <template v-if="item.state === 'pending'">
        <label v-if="destructive" class="confirm">
          <input v-model="item.confirm" type="checkbox" />
          <span>我已知晓该操作<strong>不可恢复</strong>，确认允许执行</span>
        </label>

        <div class="field reason">
          <label>拒绝理由（可选，会回传给模型）</label>
          <input
            v-model="item.reason"
            class="input"
            placeholder="例如：先不要动排期，等我确认后再改"
            maxlength="200"
          />
        </div>

        <div class="actions">
          <button class="btn ok" type="button" :disabled="!canApprove" @click="decide(true)">
            <Icon name="check" :size="15" /> 允许执行
          </button>
          <button class="btn danger" type="button" @click="decide(false)">
            <Icon name="x" :size="15" /> 拒绝
          </button>
          <span class="hint spacer">
            {{ destructive ? '拒绝后本轮会立即停止' : '拒绝后模型会收到理由并调整方案' }}
          </span>
        </div>
      </template>

      <p v-else-if="item.reason" class="hint reason-text">理由：{{ item.reason }}</p>
    </div>
  </article>
</template>

<style scoped>
.approval {
  position: relative;
  border-radius: var(--r-lg);
  border: 1px solid color-mix(in srgb, var(--warn) 34%, var(--line));
  background: var(--surface);
  overflow: hidden;
}

.approval.destructive {
  border-color: color-mix(in srgb, var(--danger) 40%, var(--line));
}

.approval.resolved {
  opacity: 0.72;
  border-color: var(--line);
}

.head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 13px;
  background: var(--warn-soft);
  border-bottom: 1px solid var(--line);
}

.destructive .head {
  background: var(--danger-soft);
}

.resolved .head {
  background: var(--surface-2);
}

.icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: var(--r-pill);
  flex: none;
  color: var(--warn);
  background: var(--surface);
}

.destructive .icon {
  color: var(--danger);
}

.titles {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
}

.kicker {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--warn);
}

.destructive .kicker {
  color: var(--danger);
}

.title {
  font-size: 14px;
  color: var(--text-1);
}

.body {
  position: relative;
  padding: 11px 13px 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.input-json {
  max-height: 200px;
}

.confirm {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 11px;
  border-radius: var(--r-md);
  border: 1px dashed color-mix(in srgb, var(--danger) 50%, transparent);
  background: var(--danger-soft);
  font-size: 12.5px;
  color: var(--text-1);
  cursor: pointer;
}

.confirm input {
  width: 16px;
  height: 16px;
  accent-color: var(--danger);
  cursor: pointer;
  flex: none;
}

.confirm strong {
  color: var(--danger);
}

.reason :deep(.input) {
  font-size: 12.5px;
}

.actions {
  display: flex;
  align-items: center;
  gap: 9px;
  flex-wrap: wrap;
}

.actions .hint {
  min-width: 140px;
}

.reason-text {
  padding-top: 2px;
}
</style>