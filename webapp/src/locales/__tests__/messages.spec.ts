import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import enUS from '../en-US'
import zhCN from '../zh-CN'

type Messages = Record<string, unknown>

/** 收集所有叶子节点 key，逐条编译以便在 CI 阶段发现 @ / | / {} 等语法错误 */
function collectKeys(messages: Messages, prefix = ''): string[] {
  return Object.entries(messages).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object') {
      return collectKeys(value as Messages, path)
    }
    return [path]
  })
}

function expectCompiles(messages: Messages) {
  const i18n = createI18n({
    legacy: false,
    locale: 'test',
    messages: { test: messages },
  } as never)
  // 仅需 t 方法：避免 vue-i18n 泛型对整棵 messages 做深度推导
  const translator = i18n.global as unknown as { t: (key: string) => string }
  for (const key of collectKeys(messages)) {
    // vue-i18n 在编译阶段才会因非法消息语法（如未转义的 @）抛错
    expect(() => translator.t(key), key).not.toThrow()
  }
}

describe('i18n messages', () => {
  it('中文文案可全部编译', () => {
    expectCompiles(zhCN as Messages)
  })

  it('英文文案可全部编译', () => {
    expectCompiles(enUS as Messages)
  })

  it('未转义的 @ 会被编译报错（守护用例）', () => {
    const i18n = createI18n({
      legacy: false,
      locale: 'test',
      messages: { test: { bad: 'mail noreply@example.com' } },
    } as never)
    const translator = i18n.global as unknown as { t: (key: string) => string }
    expect(() => translator.t('bad')).toThrow()
  })
})
