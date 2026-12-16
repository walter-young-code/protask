<script setup lang="ts">
import { harness } from '../../store/harness'
import { formatNumber } from '../../lib/format'
import Icon from '../IconGlyph.vue'
</script>

<template>
  <div class="runtime-section">
    <div class="s-block-title">代理内核</div>
    <div class="srow">
      <div class="srow-text">
        <b>Pi 代理</b>
        <span class="hint">Pi 嵌入 Electron 主进程，无子进程、无 CLI 依赖</span>
      </div>
      <span class="chip static mono">pi-coding-agent {{ harness.appInfo.value?.piVersion ?? '1.10.0' }}</span>
    </div>
    <div class="srow">
      <div class="srow-text">
        <b>工具暴露面</b>
        <span class="hint">只挂载 ProTask MCP 工具</span>
      </div>
      <span class="chip static mono">
        {{ harness.agent.value.activeTools.length || harness.tools.value.length }} 个工具
      </span>
    </div>
    <div class="srow">
      <div class="srow-text">
        <b>内置工具</b>
        <span class="hint">不加载本机技能、模板与 AGENTS.md</span>
      </div>
      <span class="chip static mono">read / bash / edit / write 已禁用</span>
    </div>
    <div class="srow">
      <div class="srow-text">
        <b>上下文窗口</b>
        <span class="hint">来自当前模型配置</span>
      </div>
      <span class="chip static mono">{{ formatNumber(harness.model.value.contextWindow) }} tokens</span>
    </div>
    <div class="srow">
      <div class="srow-text">
        <b>最大输出</b>
        <span class="hint">单轮生成的 token 上限</span>
      </div>
      <span class="chip static mono">{{ formatNumber(harness.model.value.maxTokens) }} tokens</span>
    </div>

    <div class="s-block-title">本机存储</div>
    <div v-if="harness.appInfo.value" class="srow">
      <div class="srow-text">
        <b>会话存档目录</b>
        <span class="hint mono s-path" :title="harness.appInfo.value.sessionsDir">
          {{ harness.appInfo.value.sessionsDir }}
        </span>
      </div>
      <button
        class="btn"
        type="button"
        @click="harness.copyText(harness.appInfo.value!.sessionsDir, '会话存档目录')"
      >
        <Icon name="copy" :size="14" /> 复制路径
      </button>
    </div>
    <div v-if="harness.appInfo.value" class="srow">
      <div class="srow-text">
        <b>本地记录数据库</b>
        <span class="hint mono s-path" :title="harness.appInfo.value.dbFile">
          {{ harness.appInfo.value.dbFile }}
        </span>
      </div>
      <button
        class="btn"
        type="button"
        @click="harness.copyText(harness.appInfo.value!.dbFile, '数据库路径')"
      >
        <Icon name="copy" :size="14" /> 复制路径
      </button>
    </div>
    <div class="srow">
      <div class="srow-text">
        <b>审批审计与会话存档</b>
        <span class="hint">每次允许、拒绝与取消都会落库，可在本地记录里逐条回看</span>
      </div>
      <button class="btn" type="button" @click="harness.navigate('records')">
        <Icon name="archive" :size="14" /> 打开记录
      </button>
    </div>
    <div class="srow">
      <div class="srow-text">
        <b>关于与版本</b>
        <span class="hint">客户端、Electron、Chromium 与 Node 版本</span>
      </div>
      <button class="btn" type="button" @click="harness.openSettings('about')">
        <Icon name="info" :size="14" /> 查看
      </button>
    </div>
  </div>
</template>

<style scoped>
.runtime-section {
  display: flex;
  flex-direction: column;
}
</style>