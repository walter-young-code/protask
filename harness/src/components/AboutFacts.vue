<script setup lang="ts">
import { harness } from '../store/harness'
</script>

<template>
  <div class="about">
    <p class="about-lead">
      Harness 把 Pi 编码代理嵌入 Electron 主进程，直接挂载 ProTask MCP 工具：只读工具自动执行，
      写入工具需要你审批，删除类工具需要二次确认。会话与审批记录全部保存在本机。
    </p>
    <div v-if="harness.appInfo.value" class="facts">
      <div class="fact"><span>客户端版本</span><b class="mono">{{ harness.appInfo.value.version }}</b></div>
      <div class="fact"><span>Pi 代理</span><b class="mono">{{ harness.appInfo.value.piVersion }}</b></div>
      <div class="fact"><span>Electron</span><b class="mono">{{ harness.appInfo.value.electron }}</b></div>
      <div class="fact"><span>Chromium</span><b class="mono">{{ harness.appInfo.value.chrome }}</b></div>
      <div class="fact"><span>Node.js</span><b class="mono">{{ harness.appInfo.value.node }}</b></div>
      <div class="fact"><span>运行平台</span><b class="mono">{{ harness.appInfo.value.platform }}</b></div>
      <div class="fact wide"><span>界面缩放</span><b class="mono">{{ harness.zoomPercent.value }}%</b></div>
      <div class="fact wide">
        <span>会话存档目录</span>
        <b class="mono">{{ harness.appInfo.value.sessionsDir }}</b>
      </div>
      <div class="fact wide">
        <span>本地记录数据库</span>
        <b class="mono">{{ harness.appInfo.value.dbFile }}</b>
      </div>
    </div>
    <p v-else class="hint">正在读取运行环境…</p>
  </div>
</template>

<style scoped>
.about-lead {
  font-size: 13.5px;
  color: var(--text-2);
  line-height: 1.75;
  margin-bottom: 16px;
}

.facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1px;
  background: var(--line);
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  overflow: hidden;
}

.fact {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  background: var(--surface);
  min-width: 0;
}

.fact.wide {
  grid-column: 1 / -1;
}

.fact span {
  font-size: 12px;
  color: var(--text-3);
}

.fact b {
  font-weight: 500;
  color: var(--text-1);
  word-break: break-all;
}

@media (max-width: 640px) {
  .facts {
    grid-template-columns: 1fr;
  }
}
</style>