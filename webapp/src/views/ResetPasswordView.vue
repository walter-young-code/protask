<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { type FormInstance, type FormRules } from 'element-plus'
import { Loading } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { appMessage } from '@/utils/appMessage'
import * as authApi from '@/api/auth'
import { useSiteStore } from '@/stores/site'
import { passwordStrengthValidator } from '@/utils/passwordStrength'
import PasswordStrengthBar from '@/components/PasswordStrengthBar.vue'
import type { PasswordResetTokenVO } from '@/types'

const { t } = useI18n()
const siteStore = useSiteStore()
const route = useRoute()
const router = useRouter()

const token = computed(() => {
  const value = route.query.token
  return typeof value === 'string' ? value : ''
})

/** 链接状态：校验中 / 有效 / 已使用 / 已过期 / 无效 */
const checking = ref(true)
const tokenState = ref<PasswordResetTokenVO | null>(null)
const submitting = ref(false)

const formRef = ref<FormInstance>()
const form = reactive({ newPassword: '', confirmPassword: '' })

const rules = computed<FormRules>(() => ({
  newPassword: [
    { required: true, message: t('validation.passwordRequired'), trigger: 'blur' },
    { min: 8, max: 50, message: t('validation.passwordLength'), trigger: 'blur' },
    {
      validator: (rule: unknown, value: string, callback: (err?: Error) => void) =>
        passwordStrengthValidator(rule, value, callback, t('validation.passwordStrengthHint')),
      trigger: 'blur',
    },
  ],
  confirmPassword: [
    {
      validator: (_rule, value: string, callback) => {
        if (!value) {
          callback(new Error(t('validation.confirmPasswordRequired')))
        } else if (value !== form.newPassword) {
          callback(new Error(t('validation.passwordMismatch')))
        } else {
          callback()
        }
      },
      trigger: 'blur',
    },
  ],
}))

/** 链接状态文案（后端返回 status） */
const stateMessage = computed(() => {
  const status = tokenState.value?.status
  if (status === 'used') return t('resetPassword.usedLink')
  if (status === 'expired') return t('resetPassword.expiredLink')
  return t('resetPassword.invalidLink')
})

onMounted(async () => {
  if (!token.value) {
    checking.value = false
    tokenState.value = { valid: false, status: 'invalid' }
    return
  }
  try {
    tokenState.value = await authApi.validatePasswordResetToken(token.value)
  } catch {
    tokenState.value = { valid: false, status: 'invalid' }
  } finally {
    checking.value = false
  }
})

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    await authApi.confirmPasswordReset(token.value, form.newPassword)
    appMessage.success(t('resetPassword.success'))
    router.push({ name: 'login' })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="auth-page">
    <el-card class="auth-card" shadow="always">
      <img :src="siteStore.logo || '/logo.svg'" alt="logo" class="auth-logo" />
      <h1 class="auth-title">{{ t('resetPassword.title') }}</h1>
      <p class="auth-subtitle">{{ t('resetPassword.subtitle') }}</p>

      <div v-if="checking" class="state-wrap">
        <el-icon class="is-loading"><Loading /></el-icon>
      </div>
      <template v-else-if="tokenState?.valid">
        <el-form ref="formRef" :model="form" :rules="rules" size="large" @keyup.enter="handleSubmit">
          <el-form-item prop="newPassword">
            <el-input
              v-model="form.newPassword"
              type="password"
              show-password
              :placeholder="t('resetPassword.newPlaceholder')"
            />
            <PasswordStrengthBar :password="form.newPassword" />
          </el-form-item>
          <el-form-item prop="confirmPassword">
            <el-input
              v-model="form.confirmPassword"
              type="password"
              show-password
              :placeholder="t('resetPassword.confirmPlaceholder')"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" class="auth-submit" :loading="submitting" @click="handleSubmit">
              {{ t('resetPassword.submit') }}
            </el-button>
          </el-form-item>
        </el-form>
      </template>
      <el-alert v-else type="error" :closable="false" :title="stateMessage" />

      <div class="auth-footer">
        <router-link to="/login" class="auth-link">{{ t('resetPassword.backToLogin') }}</router-link>
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.auth-page {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  background: linear-gradient(135deg, #409eff 0%, #1d3a8f 100%);
}

html.dark .auth-page {
  background: linear-gradient(135deg, #1a2332 0%, #0f1724 100%);
}

.auth-card {
  width: 420px;
  padding: 12px 8px;
  border-radius: 8px;
}

.auth-logo {
  display: block;
  width: 56px;
  height: 56px;
  margin: 0 auto 10px;
}

.auth-title {
  text-align: center;
  font-size: 24px;
  color: var(--app-text-primary);
}

.auth-subtitle {
  margin: 8px 0 20px;
  text-align: center;
  font-size: 13px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}

.state-wrap {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}

.auth-submit {
  width: 100%;
}

.auth-footer {
  margin-top: 8px;
  text-align: center;
  font-size: 13px;
  color: var(--app-text-secondary);
}

.auth-link {
  color: var(--el-color-primary);
}
</style>
