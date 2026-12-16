<script setup lang="ts">
import { onMounted, reactive } from 'vue'
import { harness } from '../../store/harness'
import Icon from '../IconGlyph.vue'

const loginForm = reactive({
  baseUrl: 'http://localhost:8000',
  username: '',
  password: '',
})

async function submitLogin(): Promise<void> {
  const ok = await harness.login({ ...loginForm })
  if (ok) {
    loginForm.password = ''
    harness.openSettings('model')
  }
}

onMounted(() => {
  const auth = harness.auth.value
  if (auth.baseUrl) loginForm.baseUrl = auth.baseUrl
  if (auth.username) loginForm.username = auth.username
})
</script>

<template>
  <div class="account-section">
    <template v-if="harness.auth.value.loggedIn">
      <div class="s-block-title">详细信息</div>
      <div class="srow">
        <div class="srow-text">
          <b>当前账号</b>
          <span class="hint">业务鉴权走后端 Sa-Token，密码不落盘</span>
        </div>
        <div class="s-identity">
          <span class="s-avatar">{{ (harness.auth.value.username ?? '?').slice(0, 1).toUpperCase() }}</span>
          <div class="s-id-main">
            <b class="truncate">{{ harness.auth.value.username }}</b>
            <span class="hint mono truncate">{{ harness.auth.value.baseUrl }}</span>
          </div>
        </div>
      </div>
      <div class="srow">
        <div class="srow-text">
          <b>后端地址</b>
          <span class="hint">任务、项目与审批数据都来自这个 ProTask 后端</span>
        </div>
        <span class="chip static mono truncate">{{ harness.auth.value.baseUrl }}</span>
      </div>
      <div class="srow">
        <div class="srow-text">
          <b>凭据存储</b>
          <span class="hint">token 经系统安全存储加密保存，不保存密码</span>
        </div>
        <span class="badge ok"><Icon name="lock" :size="12" /> 已加密</span>
      </div>
      <div class="srow">
        <div class="srow-text">
          <b>有效期</b>
          <span class="hint">token 有效期 30 天且无刷新端点，失效时会提示重新登录</span>
        </div>
        <span class="chip static">30 天</span>
      </div>
      <div class="srow">
        <div class="srow-text">
          <b>模型密钥</b>
          <span class="hint">与账号分开保存，模型流量不经 ProTask 后端</span>
        </div>
        <button class="btn" type="button" @click="harness.openSettings('model')">
          <Icon name="spark" :size="14" /> 模型与密钥
        </button>
      </div>
      <div class="srow">
        <div class="srow-text">
          <b>退出登录</b>
          <span class="hint">清除本机 token，会话存档与审计记录保留</span>
        </div>
        <button class="btn danger" type="button" @click="harness.logout()">
          <Icon name="logout" :size="15" /> 退出登录
        </button>
      </div>
    </template>

    <template v-else>
      <form class="s-login" @submit.prevent="submitLogin">
        <p class="hint">密码仅用于本次登录换取 token，不会保存，也不会发送给模型端点。</p>
        <div class="field">
          <label for="pt-base">后端地址</label>
          <input
            id="pt-base"
            v-model="loginForm.baseUrl"
            class="input mono"
            placeholder="http://localhost:8000"
            required
          />
        </div>
        <div class="field">
          <label for="pt-user">用户名</label>
          <input id="pt-user" v-model="loginForm.username" class="input" autocomplete="username" required />
        </div>
        <div class="field">
          <label for="pt-pass">密码</label>
          <input
            id="pt-pass"
            v-model="loginForm.password"
            class="input"
            type="password"
            autocomplete="current-password"
            required
          />
        </div>
        <button class="btn primary block" type="submit" :disabled="harness.authBusy.value">
          <Icon
            :name="harness.authBusy.value ? 'spinner' : 'arrowRight'"
            :class="{ spin: harness.authBusy.value }"
            :size="15"
          />
          {{ harness.authBusy.value ? '登录中…' : '登录 ProTask' }}
        </button>
      </form>
      <div class="s-note">
        <Icon name="lock" :size="15" />
        <div>
          <b>登录后会自动进入「模型与密钥」</b>
          <p class="hint">Harness 需要你自带模型密钥（BYOK）才能开始对话，密钥只保存在本机。</p>
        </div>
      </div>
    </template>

    <div v-if="harness.authError.value" class="alert error">
      <Icon name="alert" :size="14" />
      <span>{{ harness.authError.value }}</span>
    </div>
  </div>
</template>

<style scoped>
.account-section {
  display: flex;
  flex-direction: column;
}

.account-section .alert {
  margin-top: 14px;
}

.s-identity {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.s-avatar {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: var(--r-pill);
  flex: none;
  background: #409eff;
  color: #ffffff;
  font-size: 15px;
  font-weight: 700;
}

.s-id-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.s-id-main b {
  font-size: 14px;
  color: var(--text-1);
}

.s-login {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(420px, 100%);
  padding: 18px 0 4px;
}
</style>