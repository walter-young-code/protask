<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Icon from './IconGlyph.vue'

const emit = defineEmits<{ close: [] }>()
defineProps<{ title: string; subtitle?: string; wide?: boolean }>()

const card = ref<HTMLElement | null>(null)

function onScrim(event: MouseEvent): void {
  if (event.target === event.currentTarget) emit('close')
}

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.stopPropagation()
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  card.value?.focus()
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="scrim host" @mousedown="onScrim">
    <section
      ref="card"
      class="dialog"
      :class="{ wide }"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      tabindex="-1"
    >
      <header class="dlg-head">
        <div class="dlg-titles">
          <h2>{{ title }}</h2>
          <p v-if="subtitle">{{ subtitle }}</p>
        </div>
        <button class="btn ghost icon round" type="button" aria-label="关闭" @click="emit('close')">
          <Icon name="x" :size="16" />
        </button>
      </header>
      <div class="dlg-body">
        <slot />
      </div>
      <footer v-if="$slots.footer" class="dlg-foot">
        <slot name="footer" />
      </footer>
    </section>
  </div>
</template>

<style scoped>
.host {
  display: grid;
  place-items: center;
  padding: 32px;
}

.dialog {
  display: flex;
  flex-direction: column;
  width: min(560px, 100%);
  max-height: min(78vh, 680px);
  border-radius: var(--r-xl);
  background: var(--bg);
  border: 1px solid var(--line);
  box-shadow: var(--shadow-3);
  outline: none;
  animation: dialog 220ms var(--ease);
}

.dialog.wide {
  width: min(720px, 100%);
}

.dlg-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 20px 20px 14px;
  flex: none;
}

.dlg-titles {
  flex: 1;
  min-width: 0;
}

h2 {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.dlg-titles p {
  margin-top: 3px;
  font-size: 13px;
  color: var(--text-3);
}

.dlg-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 20px 20px;
}

.dlg-foot {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 20px;
  border-top: 1px solid var(--line);
}

@media (max-width: 640px) {
  .host {
    padding: 16px;
  }
}
</style>