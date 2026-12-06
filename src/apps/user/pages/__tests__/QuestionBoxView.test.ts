import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getApiQaGetPublic: vi.fn(),
  getApiQaGetTags: vi.fn(),
}))

vi.mock('@/api/generated/qa/qa', () => ({
  getApiQaGetPublic: mocks.getApiQaGetPublic,
  getApiQaGetTags: mocks.getApiQaGetTags,
}))

vi.mock('@/shared/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/utils')>()
  return {
    ...actual,
    useMessage: () => ({
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
      info: vi.fn(),
    }),
  }
})

import QuestionBoxView from '../QuestionBoxView.vue'

describe('QuestionBoxView', () => {
  it('接口返回 data 为空时不抛出 map 异常', async () => {
    mocks.getApiQaGetPublic.mockResolvedValue({ code: 200, message: 'OK', data: undefined })
    mocks.getApiQaGetTags.mockResolvedValue({ code: 200, message: 'OK', data: null })

    const wrapper = mount(QuestionBoxView, {
      props: {
        userInfo: { id: 1001, name: 'TestUser', extra: {} } as never,
      },
      global: {
        stubs: {
          QuestionComposer: true,
          PublicQuestionFeed: true,
          LocalQuestionDrawer: true,
        },
      },
    })

    await flushPromises()
    expect(wrapper.exists()).toBe(true)
  })
})
