<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <header class="page-head">
    <div class="ph-row">
      <h1>{{ title }}</h1>
      <span v-if="subtitle" class="ph-sub truncate">{{ subtitle }}</span>
      <span class="spacer" />
      <div class="ph-actions">
        <slot name="actions" />
      </div>
    </div>
    <div v-if="$slots.tabs" class="ph-tabs">
      <slot name="tabs" />
    </div>
  </header>
</template>

<style scoped>
.page-head {
  flex: none;
  padding: 22px 32px 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  border-bottom: 1px solid var(--line);
}

.ph-row {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

h1 {
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--text-1);
  line-height: 1.25;
  white-space: nowrap;
}

.ph-sub {
  font-size: 13px;
  color: var(--text-3);
  min-width: 0;
  padding-top: 4px;
}

.ph-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.ph-tabs {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-bottom: 2px;
}

@media (max-width: 1080px) {
  .page-head {
    padding: 18px 20px 12px;
  }

  .ph-sub {
    display: none;
  }

  h1 {
    font-size: 22px;
  }
}
</style>