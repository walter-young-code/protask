<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { type FormInstance, type FormRules } from 'element-plus'
import { Lock } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { appMessage } from '@/utils/appMessage'
import * as authApi from '@/api/auth'
import { useUserStore } from '@/stores/user'
import { useSiteStore } from '@/stores/site'
import { passwordStrengthValidator } from '@/utils/passwordStrength'
import PasswordStrengthBar from '@/components/PasswordStrengthBar.vue'

const { t } = useI18n()
const router = useRouter()
const userStore = useUserStore()
const siteStore = useSiteStore()

const formRef = ref<FormInstance>()
const submitting = ref(false)
const form = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })

const rules = computed<FormRules>(() => ({
  oldPassword: [{ required: true, message: t('password.oldRequired'), trigger: 'blur' }],
  newPassword: [
    { required: true, message: t('password.newRequired'), trigger: 'blur' },
    { min: 8, max: 50, message: t('password.lengthHint'), trigger: 'blur' },
    {
      validator: (rule: unknown, value: string, callback: (err?: Error) => void) => {
        if (value && value === form.oldPassword) {
          callback(new Error(t('password.sameAsOld')))
        } else {
          passwordStrengthValidator(rule, value, callback, t('validation.passwordStrengthHint'))
        }
      },
      trigger: 'blur',
    },
  ],
  confirmPassword: [
    {
      validator: (_rule, value: string, callback) => {
        if (!value) {
          callback(new Error(t('validation.confirmPasswordRequired')))
        } else if (value !== form.newPassword) {
          callback(new Error(t('password.confirmMismatch')))
        } else {
          callback()
        }
      },
      trigger: 'blur',
    },
  ],
}))

/** 改密成功后旧 token 全部失效，登出并回到登录页用新密码登录 */
async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    await authApi.changePassword({ oldPassword: form.oldPassword, newPassword: form.newPassword })
    appMessage.success(t('forcePassword.success'))
    await userStore.logout()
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
      <h1 class="auth-title">{{ t('forcePassword.title') }}</h1>
      <p class="auth-subtitle">{{ t('forcePassword.subtitle') }}</p>
      <el-alert type="warning" :closable="false" :title="t('forcePassword.tip')" class="force-tip" />
      <el-form ref="formRef" :model="form" :rules="rules" size="large" @keyup.enter="handleSubmit">
        <el-form-item prop="oldPassword">
          <el-input
            v-model="form.oldPassword"
            type="password"
            show-password
            :prefix-icon="Lock"
            :placeholder="t('forcePassword.oldPlaceholder')"
          />
        </el-form-item>
        <el-form-item prop="newPassword">
          <el-input
            v-model="form.newPassword"
            type="password"
            show-password
            :prefix-icon="Lock"
            :placeholder="t('password.newPlaceholder')"
          />
          <PasswordStrengthBar :password="form.newPassword" />
        </el-form-item>
        <el-form-item prop="confirmPassword">
          <el-input
            v-model="form.confirmPassword"
            type="password"
            show-password
            :prefix-icon="Lock"
            :placeholder="t('password.confirmPlaceholder')"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" class="auth-submit" :loading="submitting" @click="handleSubmit">
            {{ t('forcePassword.submit') }}
          </el-button>
        </el-form-item>
      </el-form>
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
  width: 440px;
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
  margin: 8px 0 16px;
  text-align: center;
  font-size: 13px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}

.force-tip {
  margin-bottom: 16px;
}

.auth-submit {
  width: 100%;
}
</style>
