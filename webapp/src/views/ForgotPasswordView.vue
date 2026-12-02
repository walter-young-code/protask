<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { type FormInstance, type FormRules } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { appMessage } from '@/utils/appMessage'
import * as authApi from '@/api/auth'
import { useSiteStore } from '@/stores/site'

const { t } = useI18n()
const siteStore = useSiteStore()

const formRef = ref<FormInstance>()
const submitting = ref(false)
const sent = ref(false)
const form = reactive({ account: '' })

const rules = computed<FormRules>(() => ({
  account: [{ required: true, message: t('forgotPassword.accountRequired'), trigger: 'blur' }],
}))

/** 申请重置链接：无论账号是否存在后端都返回成功，提示文案不暴露账号状态 */
async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    await authApi.requestPasswordReset(form.account.trim())
    sent.value = true
    appMessage.success(t('forgotPassword.sent'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="auth-page">
    <el-card class="auth-card" shadow="always">
      <img :src="siteStore.logo || '/logo.svg'" alt="logo" class="auth-logo" />
      <h1 class="auth-title">{{ t('forgotPassword.title') }}</h1>
      <p class="auth-subtitle">{{ t('forgotPassword.subtitle') }}</p>
      <el-alert v-if="sent" type="success" :closable="false" :title="t('forgotPassword.sentTip')" class="sent-tip" />
      <el-form ref="formRef" :model="form" :rules="rules" size="large" @keyup.enter="handleSubmit">
        <el-form-item prop="account">
          <el-input v-model="form.account" :placeholder="t('forgotPassword.accountPlaceholder')" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" class="auth-submit" :loading="submitting" @click="handleSubmit">
            {{ t('forgotPassword.submit') }}
          </el-button>
        </el-form-item>
      </el-form>
      <div class="auth-footer">
        <router-link to="/login" class="auth-link">{{ t('forgotPassword.backToLogin') }}</router-link>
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
  width: 400px;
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

.sent-tip {
  margin-bottom: 16px;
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
