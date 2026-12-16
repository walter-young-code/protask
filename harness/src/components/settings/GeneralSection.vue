<script setup lang="ts">
import { harness } from '../../store/harness'
import Icon from '../IconGlyph.vue'

function resetLayout(): void {
  if (harness.sidebarOpen.value !== window.innerWidth >= 1000) harness.toggleSidebar()
  harness.inspectorOpen.value = window.innerWidth >= 1280
  void harness.zoomWindow('reset')
  harness.toast('界面布局已恢复默认', 'ok')
}
</script>

<template>
  <div class="general-section">
    <div class="s-block-title">外观</div>
    <div class="srow">
      <div class="srow-text">
        <b>界面主题</b>
        <span class="hint">亮色为纸白，暗色为石墨灰，切换后立即生效并记住选择</span>
      </div>
      <div class="viewtoggle">
        <button
          type="button"
          :class="{ active: harness.theme.value === 'light' }"
          aria-label="亮色主题"
          @click="harness.setTheme('light')"
        >
          <Icon name="sun" :size="16" />
        </button>
        <button
          type="button"
          :class="{ active: harness.theme.value === 'dark' }"
          aria-label="暗色主题"
          @click="harness.setTheme('dark')"
        >
          <Icon name="moon" :size="16" />
        </button>
      </div>
    </div>
    <div class="srow">
      <div class="srow-text">
        <b>界面缩放</b>
        <span class="hint">整窗缩放，快捷键 Ctrl+= / Ctrl+- / Ctrl+0</span>
      </div>
      <div class="stepper">
        <button
          type="button"
          aria-label="缩小界面"
          :disabled="harness.win.value.zoom <= -2"
          @click="harness.zoomWindow('out')"
        >
          <Icon name="minimize" :size="15" />
        </button>
        <span class="value">{{ harness.zoomPercent.value }}%</span>
        <button
          type="button"
          aria-label="放大界面"
          :disabled="harness.win.value.zoom >= 3"
          @click="harness.zoomWindow('in')"
        >
          <Icon name="plus" :size="15" />
        </button>
      </div>
    </div>

    <div class="s-block-title">布局</div>
    <div class="srow">
      <div class="srow-text">
        <b>显示侧边栏</b>
        <span class="hint">窄窗口下侧边栏以抽屉形式浮出，快捷键 Ctrl+B</span>
      </div>
      <button
        class="switch"
        type="button"
        role="switch"
        :aria-checked="harness.sidebarOpen.value"
        aria-label="显示侧边栏"
        @click="harness.toggleSidebar()"
      />
    </div>
    <div class="srow">
      <div class="srow-text">
        <b>显示运行面板</b>
        <span class="hint">对话右侧的运行状态、用量与工具时间线，快捷键 Ctrl+\</span>
      </div>
      <button
        class="switch"
        type="button"
        role="switch"
        :aria-checked="harness.inspectorOpen.value"
        aria-label="显示运行面板"
        @click="harness.inspectorOpen.value = !harness.inspectorOpen.value"
      />
    </div>
    <div class="srow">
      <div class="srow-text">
        <b>恢复默认布局</b>
        <span class="hint">按当前窗口宽度重新决定侧边栏与运行面板，并把缩放还原为 100%</span>
      </div>
      <button class="btn" type="button" @click="resetLayout">
        <Icon name="refresh" :size="14" /> 恢复默认
      </button>
    </div>

    <div class="s-block-title">更多</div>
    <div class="srow">
      <div class="srow-text">
        <b>键盘快捷键</b>
        <span class="hint">会话、界面与窗口的全部按键</span>
      </div>
      <button class="btn" type="button" @click="harness.openSettings('shortcuts')">
        <Icon name="keyboard" :size="14" /> 查看
      </button>
    </div>
    <div class="srow">
      <div class="srow-text">
        <b>本地记录</b>
        <span class="hint">审批审计与会话存档都保存在本机，可随时查阅</span>
      </div>
      <button class="btn" type="button" @click="harness.navigate('records')">
        <Icon name="archive" :size="14" /> 打开记录
      </button>
    </div>
  </div>
</template>

<style scoped>
.general-section {
  display: flex;
  flex-direction: column;
}
</style>