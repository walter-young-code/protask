<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { API_OPTIONS, PROVIDER_PRESETS, harness } from '../../store/harness'
import type { ByokApi } from '../../../shared/ipc'
import Icon from '../IconGlyph.vue'

const modelForm = reactive({
  api: 'openai-completions' as ByokApi,
  baseUrl: '',
  modelId: '',
  contextWindow: 128000,
  maxTokens: 16384,
  apiKey: '',
})

const preset = ref('custom')
const showKey = ref(false)

function syncFromStatus(): void {
  const status = harness.model.value
  modelForm.api = status.api
  modelForm.baseUrl = status.baseUrl
  modelForm.modelId = status.modelId
  modelForm.contextWindow = status.contextWindow
  modelForm.maxTokens = status.maxTokens
  const matched = PROVIDER_PRESETS.find((p) => p.baseUrl && p.baseUrl === status.baseUrl)
  preset.value = matched?.key ?? 'custom'
}

function applyPreset(key: string): void {
  preset.value = key
  const p = PROVIDER_PRESETS.find((item) => item.key === key)
  if (!p) return
  modelForm.api = p.api
  if (p.baseUrl) modelForm.baseUrl = p.baseUrl
  if (p.modelId) modelForm.modelId = p.modelId
}

async function submitModel(): Promise<void> {
  const ok = await harness.saveModel({
    baseUrl: modelForm.baseUrl,
    api: modelForm.api,
    modelId: modelForm.modelId,
    contextWindow: Number(modelForm.contextWindow),
    maxTokens: Number(modelForm.maxTokens),
    ...(modelForm.apiKey.trim() ? { apiKey: modelForm.apiKey.trim() } : {}),
  })
  if (ok) {
    modelForm.apiKey = ''
    showKey.value = false
  }
}

watch(
  () => harness.model.value,
  () => syncFromStatus(),
)

onMounted(syncFromStatus)
</script>

<template>
  <form class="model-section" @submit.prevent="submitModel">
    <div class="srow">
      <div class="srow-text">
        <b>供应商预设</b>
        <span class="hint">一键填入接口类型、地址与常用模型 ID</span>
      </div>
      <div class="s-presets">
        <button
          v-for="p in PROVIDER_PRESETS"
          :key="p.key"
          class="chip"
          :class="{ active: preset === p.key }"
          type="button"
          @click="applyPreset(p.key)"
        >
          {{ p.name }}
        </button>
      </div>
    </div>

    <div class="srow">
      <div class="srow-text">
        <b>接口类型</b>
        <span class="hint">决定请求体与流式解析方式</span>
      </div>
      <select v-model="modelForm.api" class="select s-ctl" aria-label="接口类型">
        <option v-for="opt in API_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
      </select>
    </div>

    <div class="srow">
      <div class="srow-text">
        <b>接口地址</b>
        <span class="hint">模型流量直连该端点，不经 ProTask 后端</span>
      </div>
      <input
        v-model="modelForm.baseUrl"
        class="input mono s-ctl"
        placeholder="https://api.example.com/v1"
        aria-label="接口地址"
        required
      />
    </div>

    <div class="srow">
      <div class="srow-text">
        <b>模型 ID</b>
        <span class="hint">例如 deepseek-chat / gpt-4.1 / claude-sonnet-4-5</span>
      </div>
      <input
        v-model="modelForm.modelId"
        class="input mono s-ctl"
        placeholder="deepseek-chat"
        aria-label="模型 ID"
        required
      />
    </div>

    <div class="srow">
      <div class="srow-text">
        <b>上下文与输出上限</b>
        <span class="hint">用于 Pi 的上下文裁剪与单轮输出限制</span>
      </div>
      <div class="s-ctl s-pair">
        <input
          v-model.number="modelForm.contextWindow"
          class="input mono"
          type="number"
          min="1024"
          step="1024"
          aria-label="上下文窗口"
        />
        <input
          v-model.number="modelForm.maxTokens"
          class="input mono"
          type="number"
          min="1"
          step="256"
          aria-label="最大输出"
        />
      </div>
    </div>

    <div class="srow">
      <div class="srow-text">
        <b>API Key</b>
        <span class="hint">
          {{ harness.model.value.hasKey ? '已加密保存，留空则沿用当前密钥' : '经系统安全存储加密，仅运行时注入内存' }}
        </span>
      </div>
      <div class="s-ctl s-key-row">
        <input
          v-model="modelForm.apiKey"
          class="input mono"
          :type="showKey ? 'text' : 'password'"
          :placeholder="harness.model.value.hasKey ? '••••••••（留空保持不变）' : '输入模型 API Key'"
          aria-label="API Key"
          autocomplete="off"
          spellcheck="false"
        />
        <button
          class="btn icon"
          type="button"
          :aria-label="showKey ? '隐藏密钥' : '显示密钥'"
          @click="showKey = !showKey"
        >
          <Icon :name="showKey ? 'eyeOff' : 'eye'" :size="15" />
        </button>
      </div>
    </div>

    <div class="s-actions">
      <button class="btn primary" type="submit" :disabled="harness.modelBusy.value">
        <Icon
          :name="harness.modelBusy.value ? 'spinner' : 'check'"
          :class="{ spin: harness.modelBusy.value }"
          :size="15"
        />
        {{ harness.modelBusy.value ? '处理中…' : '保存设置' }}
      </button>
      <button
        class="btn"
        type="button"
        :disabled="harness.modelBusy.value || !harness.model.value.configured"
        @click="harness.checkModel()"
      >
        <Icon name="bolt" :size="14" /> 测试连接
      </button>
      <span class="spacer" />
      <button
        class="btn danger"
        type="button"
        :disabled="harness.modelBusy.value || !harness.model.value.hasKey"
        @click="harness.clearModelKey()"
      >
        <Icon name="trash" :size="14" /> 清除 Key
      </button>
    </div>

    <div v-if="harness.modelError.value" class="alert error">
      <Icon name="alert" :size="14" /> <span>{{ harness.modelError.value }}</span>
    </div>
    <div v-if="harness.modelMessage.value" class="alert ok">
      <Icon name="check" :size="14" /> <span>{{ harness.modelMessage.value }}</span>
    </div>
    <div v-if="harness.checkResult.value" class="alert" :class="harness.checkResult.value.ok ? 'ok' : 'error'">
      <Icon :name="harness.checkResult.value.ok ? 'check' : 'alert'" :size="14" />
      <span>
        {{ harness.checkResult.value.message }}
        <b class="mono">· {{ harness.checkResult.value.latencyMs }}ms</b>
      </span>
    </div>

    <div class="s-note">
      <Icon name="external" :size="15" />
      <div>
        <b>数据外发范围</b>
        <p class="hint">
          任务内容与工具返回结果会发送到
          <span class="mono">{{ harness.model.value.baseUrl || '你填写的模型端点' }}</span>
          。密钥不写入 models.json、不进日志。
        </p>
      </div>
    </div>

    <div v-if="harness.ready.value" class="s-actions">
      <span class="badge ok"><span class="pulse on" /> 已就绪，可以开始对话</span>
      <span class="spacer" />
      <button class="btn primary" type="button" @click="harness.closeSettings()">
        <Icon name="chat" :size="15" /> 回到对话
      </button>
    </div>
  </form>
</template>

<style scoped>
.model-section {
  display: flex;
  flex-direction: column;
}

.model-section .alert {
  margin-top: 12px;
}
</style>