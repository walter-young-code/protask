<script setup lang="ts">
import { harness, SUGGESTIONS } from '../store/harness'
import Icon from './IconGlyph.vue'

const TIERS = [
  { icon: 'eye', tone: 'ok', label: '只读自动执行' },
  { icon: 'shield', tone: 'warn', label: '写入需你审批' },
  { icon: 'alert', tone: 'danger', label: '删除二次确认' },
  { icon: 'lock', tone: 'mute', label: '数据只留在本机' },
]

function useSuggestion(text: string): void {
  void harness.send(text)
}
</script>

<template>
  <div class="empty-stage">
    <div class="hero rise">
      <h1>今天想让 ProTask 做什么？</h1>
      <p class="lede">进程内 Agent 直连你的 ProTask 后端，模型密钥由你自带（BYOK）。</p>
    </div>

    <div class="slot rise">
      <slot />
    </div>

    <section v-if="harness.ready.value" class="suggest rise">
      <button
        v-for="s in SUGGESTIONS"
        :key="s.title"
        class="s-pill"
        type="button"
        :title="s.text"
        @click="useSuggestion(s.text)"
      >
        <Icon :name="s.icon" :size="15" />
        {{ s.chip }}
      </button>
    </section>

    <section v-else class="setup rise">
      <header class="setup-head">
        <b>开始前的三步</b>
        <span class="hint">完成后即可对话</span>
      </header>
      <ol class="steps">
        <li v-for="(step, i) in harness.setupSteps.value" :key="step.key" :class="{ done: step.done }">
          <span class="step-index">
            <Icon v-if="step.done" name="check" :size="12" />
            <template v-else>{{ i + 1 }}</template>
          </span>
          <span class="step-label">{{ step.label }}</span>
        </li>
      </ol>
      <button class="btn primary" type="button" @click="harness.openSetup()">
        前往设置 <Icon name="arrowRight" :size="15" />
      </button>
    </section>

    <div class="tiers rise">
      <span v-for="t in TIERS" :key="t.label" class="tier" :class="t.tone">
        <Icon :name="t.icon" :size="13" /> {{ t.label }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.empty-stage {
  margin: auto;
  width: min(760px, 100%);
  padding: 24px 4px 28px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
}

.hero {
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
}

.hero h1 {
  font-size: clamp(24px, 3vw, 30px);
  line-height: 1.3;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--text-1);
}

.lede {
  max-width: 520px;
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--text-3);
}

.slot {
  width: 100%;
}

.suggest {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.s-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 14px;
  border-radius: var(--r-pill);
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--text-2);
  font-size: 13px;
  cursor: pointer;
  transition: all var(--dur) var(--ease);
}

.s-pill:hover {
  background: var(--surface-2);
  color: var(--text-1);
}

.s-pill svg {
  color: var(--text-3);
}

.s-pill:hover svg {
  color: var(--text-1);
}

.setup {
  width: min(460px, 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 16px 18px 18px;
  border-radius: var(--r-lg);
  border: 1px solid var(--line);
  background: var(--surface);
}

.setup-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  width: 100%;
  font-size: 13.5px;
}

.setup-head .hint {
  margin-left: auto;
}

.steps {
  list-style: none;
  margin: 0;
  padding: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.steps li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 11px;
  border-radius: var(--r-md);
  background: var(--surface-2);
  font-size: 13px;
  color: var(--text-2);
}

.steps li.done {
  color: var(--text-1);
}

.step-index {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: var(--r-pill);
  flex: none;
  background: var(--surface-4);
  color: var(--text-2);
  font-size: 11px;
  font-weight: 700;
}

.done .step-index {
  color: var(--ok);
  background: var(--ok-soft);
}

.step-label {
  flex: 1;
}

.tiers {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px 16px;
}

.tier {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-3);
}

.tier.ok svg { color: var(--ok); }
.tier.warn svg { color: var(--warn); }
.tier.danger svg { color: var(--danger); }
.tier.mute svg { color: var(--text-3); }

@media (max-height: 720px) {
  .empty-stage {
    gap: 14px;
    padding: 12px 4px 16px;
  }

  .lede {
    display: none;
  }

  .tiers {
    display: none;
  }
}
</style>