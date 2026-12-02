<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { Promotion } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { appMessage } from '@/utils/appMessage'
import { getMailSettings, testMailSetting, updateMailSettings } from '@/api/admin'

const { t } = useI18n()

const loading = ref(false)
const saving = ref(false)
const testing = ref(false)
const passwordSet = ref(false)

const form = reactive({
  enabled: false,
  host: '',
  port: 465,
  username: '',
  password: '',
  sender: '',
  auth: true,
  ssl: true,
  starttls: false,
  webBaseUrl: '',
})

const testTo = ref('')

async function load() {
  loading.value = true
  try {
    const setting = await getMailSettings()
    form.enabled = setting.enabled
    form.host = setting.host || ''
    form.port = setting.port ?? 465
    form.username = setting.username || ''
    form.password = ''
    form.sender = setting.sender || ''
    form.auth = setting.auth
    form.ssl = setting.ssl
    form.starttls = setting.starttls
    form.webBaseUrl = setting.webBaseUrl || ''
    passwordSet.value = setting.passwordSet
  } finally {
    loading.value = false
  }
}

function buildPayload() {
  return {
    enabled: form.enabled,
    host: form.host.trim() || undefined,
    port: form.port,
    username: form.username.trim() || undefined,
    // 留空不修改已保存的密码
    password: form.password || undefined,
    sender: form.sender.trim() || undefined,
    auth: form.auth,
    ssl: form.ssl,
    starttls: form.starttls,
    webBaseUrl: form.webBaseUrl.trim() || undefined,
  }
}

async function handleSave() {
  saving.value = true
  try {
    const setting = await updateMailSettings(buildPayload())
    passwordSet.value = setting.passwordSet
    form.password = ''
    appMessage.success(t('mailSettings.saved'))
  } finally {
    saving.value = false
  }
}

/** 测试邮件使用已保存的配置，避免未保存的错误参数被误判为配置问题 */
async function handleTest() {
  if (!testTo.value.trim()) {
    appMessage.warning(t('mailSettings.testRequired'))
    return
  }
  testing.value = true
  try {
    await testMailSetting(testTo.value.trim())
    appMessage.success(t('mailSettings.testSuccess'))
  } finally {
    testing.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="page-container" v-loading="loading">
    <div class="page-header">
      <h2>{{ t('mailSettings.title') }}</h2>
    </div>
    <p class="page-desc">{{ t('mailSettings.desc') }}</p>

    <el-card class="settings-card" shadow="never">
      <el-form label-width="180px" label-position="left">
        <el-form-item :label="t('mailSettings.enabled')">
          <el-switch v-model="form.enabled" />
          <div class="field-tip">{{ t('mailSettings.enabledTip') }}</div>
        </el-form-item>

        <el-divider content-position="left">{{ t('mailSettings.smtpSection') }}</el-divider>

        <el-form-item :label="t('mailSettings.host')">
          <el-input v-model="form.host" :placeholder="t('mailSettings.hostPlaceholder')" maxlength="255" />
        </el-form-item>
        <el-form-item :label="t('mailSettings.port')">
          <el-input-number v-model="form.port" :min="1" :max="65535" controls-position="right" />
          <div class="field-tip">{{ t('mailSettings.portTip') }}</div>
        </el-form-item>
        <el-form-item :label="t('mailSettings.username')">
          <el-input v-model="form.username" :placeholder="t('mailSettings.usernamePlaceholder')" maxlength="255" />
        </el-form-item>
        <el-form-item :label="t('mailSettings.password')">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            autocomplete="new-password"
            maxlength="255"
            :placeholder="passwordSet ? t('mailSettings.passwordPlaceholderSet') : t('mailSettings.passwordPlaceholderUnset')"
          />
        </el-form-item>
        <el-form-item :label="t('mailSettings.sender')">
          <el-input v-model="form.sender" :placeholder="t('mailSettings.senderPlaceholder')" maxlength="255" />
          <div class="field-tip">{{ t('mailSettings.senderTip') }}</div>
        </el-form-item>

        <el-form-item :label="t('mailSettings.security')">
          <div class="switch-row">
            <span class="switch-item">
              <el-switch v-model="form.auth" />
              <span>{{ t('mailSettings.auth') }}</span>
            </span>
            <span class="switch-item">
              <el-switch v-model="form.ssl" />
              <span>{{ t('mailSettings.ssl') }}</span>
            </span>
            <span class="switch-item">
              <el-switch v-model="form.starttls" />
              <span>{{ t('mailSettings.starttls') }}</span>
            </span>
          </div>
          <div class="field-tip">{{ t('mailSettings.securityTip') }}</div>
        </el-form-item>

        <el-divider content-position="left">{{ t('mailSettings.linkSection') }}</el-divider>

        <el-form-item :label="t('mailSettings.webBaseUrl')">
          <el-input
            v-model="form.webBaseUrl"
            :placeholder="t('mailSettings.webBaseUrlPlaceholder')"
            maxlength="255"
          />
          <div class="field-tip">{{ t('mailSettings.webBaseUrlTip') }}</div>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :loading="saving" @click="handleSave">
            {{ t('common.save') }}
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card class="settings-card test-card" shadow="never">
      <template #header>{{ t('mailSettings.testTitle') }}</template>
      <p class="test-desc">{{ t('mailSettings.testDesc') }}</p>
      <div class="test-row">
        <el-input v-model="testTo" :placeholder="t('mailSettings.testPlaceholder')" maxlength="100" />
        <el-button :icon="Promotion" :loading="testing" @click="handleTest">
          {{ t('mailSettings.testButton') }}
        </el-button>
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.page-desc {
  margin: -4px 0 16px;
  font-size: 13px;
  color: var(--app-text-secondary);
}

.settings-card {
  max-width: 720px;
  border-radius: 8px;
}

.test-card {
  margin-top: 16px;
}

.field-tip {
  width: 100%;
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--app-text-secondary);
}

.switch-row {
  display: flex;
  align-items: center;
  gap: 24px;
}

.switch-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--app-text-primary);
}

.test-desc {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}

.test-row {
  display: flex;
  gap: 8px;
}
</style>
