<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { harness } from './store/harness'
import AboutFacts from './components/AboutFacts.vue'
import ChatView from './components/ChatView.vue'
import Icon from './components/IconGlyph.vue'
import ModalDialog from './components/ModalDialog.vue'
import RecordsView from './components/RecordsView.vue'
import SettingsView from './components/SettingsView.vue'
import ShortcutList from './components/ShortcutList.vue'
import SideNav from './components/SideNav.vue'
import TitleBar from './components/TitleBar.vue'

const narrow = ref(window.innerWidth < 1000)

function onResize(): void {
  const next = window.innerWidth < 1000
  if (next && !narrow.value) harness.sidebarOpen.value = false
  narrow.value = next
  if (window.innerWidth < 1120) harness.inspectorOpen.value = false
}

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape' && harness.dialog.value) {
    harness.dialog.value = null
    return
  }
  if (event.key === 'Escape' && harness.view.value === 'settings') {
    harness.closeSettings()
    return
  }
  if (!event.ctrlKey && !event.metaKey) return
  const key = event.key.toLowerCase()

  if (event.shiftKey && key === 'o') {
    event.preventDefault()
    void harness.newSession()
    return
  }
  if (event.shiftKey && key === 'l') {
    event.preventDefault()
    harness.toggleTheme()
    return
  }
  if (event.shiftKey) return

  switch (key) {
    case 'b':
      event.preventDefault()
      harness.toggleSidebar()
      break
    case '\\':
      event.preventDefault()
      harness.inspectorOpen.value = !harness.inspectorOpen.value
      break
    case 'k':
      event.preventDefault()
      harness.focusSearch()
      break
    case 'l':
      event.preventDefault()
      harness.focusComposer()
      break
    case ',':
      event.preventDefault()
      harness.openSettings()
      break
    case 'e':
      event.preventDefault()
      harness.exportTranscript()
      break
    case '/':
      event.preventDefault()
      harness.dialog.value = 'shortcuts'
      break
    case '=':
    case '+':
      event.preventDefault()
      void harness.zoomWindow('in')
      break
    case '-':
      event.preventDefault()
      void harness.zoomWindow('out')
      break
    case '0':
      event.preventDefault()
      void harness.zoomWindow('reset')
      break
    case 'q':
      event.preventDefault()
      void window.harness.window.close()
      break
    default:
      break
  }
}

function closeSidebar(): void {
  harness.sidebarOpen.value = false
}

onMounted(async () => {
  window.addEventListener('resize', onResize)
  window.addEventListener('keydown', onKey)
  await harness.init()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  window.removeEventListener('keydown', onKey)
  harness.dispose()
})
</script>

<template>
  <div class="shell">
    <TitleBar />

    <div class="body">
      <SettingsView v-if="harness.view.value === 'settings'" />

      <template v-else>
        <div class="side-slot" :class="{ closed: !harness.sidebarOpen.value, floating: narrow }">
          <SideNav />
        </div>
        <div
          v-if="narrow && harness.sidebarOpen.value"
          class="side-scrim"
          aria-hidden="true"
          @click="closeSidebar"
        />

        <main class="main">
          <ChatView v-if="harness.view.value === 'chat'" />
          <RecordsView v-else />
        </main>
      </template>
    </div>

    <div class="toasts" role="status" aria-live="polite">
      <div v-for="t in harness.toasts.value" :key="t.id" class="toast" :class="t.tone">
        <Icon
          :name="t.tone === 'danger' ? 'alert' : t.tone === 'warn' ? 'info' : t.tone === 'ok' ? 'check' : 'spark'"
          :size="15"
        />
        <span>{{ t.text }}</span>
      </div>
    </div>

    <ModalDialog
      v-if="harness.dialog.value === 'shortcuts'"
      title="键盘快捷键"
      subtitle="在任意界面均可使用"
      @close="harness.dialog.value = null"
    >
      <ShortcutList />
    </ModalDialog>

    <ModalDialog
      v-else-if="harness.dialog.value === 'about'"
      title="关于 ProTask Harness"
      subtitle="ProTask 工具的进程内 Agent 客户端 · 自带模型密钥（BYOK）"
      @close="harness.dialog.value = null"
    >
      <AboutFacts />
    </ModalDialog>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
  background: var(--bg);
}

.body {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
}

.side-slot {
  width: var(--side-w);
  flex: none;
  overflow: hidden;
  transition: width var(--dur) var(--ease);
}

.side-slot.closed {
  width: 0;
}

.side-slot.floating {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 45;
  box-shadow: var(--shadow-2);
}

.side-scrim {
  position: absolute;
  inset: 0;
  z-index: 44;
  background: var(--scrim);
  animation: fade var(--dur) var(--ease) both;
}

.main {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
  background: var(--bg-side);
  padding: 6px;
}

@media (max-width: 900px) {
  .main {
    padding: 4px;
  }
}

.toasts {
  position: fixed;
  left: 50%;
  bottom: 26px;
  transform: translateX(-50%);
  z-index: 80;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 16px;
  border-radius: var(--r-pill);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--text-1);
  font-size: 13px;
  font-weight: 500;
  box-shadow: var(--shadow-2);
  animation: rise 240ms var(--ease) both;
  max-width: min(520px, 84vw);
}

.toast svg {
  flex: none;
}

.toast.ok svg { color: var(--ok); }
.toast.warn svg { color: var(--warn); }
.toast.danger svg { color: var(--danger); }
.toast.brand svg { color: var(--text-2); }
</style>