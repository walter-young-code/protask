<script setup lang="ts">
import { SHORTCUTS } from '../lib/shortcuts'
</script>

<template>
  <div class="shortcut-list">
    <div v-for="g in SHORTCUTS" :key="g.group" class="key-group">
      <h3>{{ g.group }}</h3>
      <div v-for="row in g.rows" :key="row[0]" class="key-row">
        <span>{{ row[1] }}</span>
        <span class="kbd">{{ row[0] }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.key-group + .key-group {
  margin-top: 18px;
}

.key-group h3 {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-3);
  padding-bottom: 6px;
}

.key-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 7px 0;
  border-bottom: 1px solid var(--line);
  font-size: 13.5px;
}

.key-row:last-child {
  border-bottom: 0;
}
</style>