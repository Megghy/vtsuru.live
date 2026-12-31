// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ViolationTypes } from '@/api/generated/model'
import * as queryApi from '@/api/query'
import { useQuestionBox } from '@/domains/question-box/useQuestionBox'
import { createMockQuestion } from '@/test/testUtils'

describe('useQuestionBox store', () => {
  let store: ReturnType<typeof useQuestionBox>

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useQuestionBox()
  })

  describe('过滤与检索', () => {
    it('支持仅查看未回复提问 (onlyUnreplied)', () => {
      store.recieveQuestions = [
        createMockQuestion({ id: 1, answer: { message: '已回复', createdAt: 1700000000 } }),
        createMockQuestion({ id: 2, answer: undefined }),
        createMockQuestion({ id: 3, answer: { message: '也回复了', createdAt: 1700000000 } }),
      ]

      store.onlyUnreplied = true
      expect(store.recieveQuestionsFiltered.map((q) => q.id)).toEqual([2])

      store.onlyUnreplied = false
      expect(store.recieveQuestionsFiltered.length).toBe(3)
    })

    it('支持复合筛选：未读 + 收藏 + 关键词', () => {
      store.recieveQuestions = [
        createMockQuestion({ id: 1, isReaded: false, isFavorite: true, question: { message: '今天开心吗？' } }),
        createMockQuestion({ id: 2, isReaded: true, isFavorite: true, question: { message: '今天吃什么？' } }),
        createMockQuestion({ id: 3, isReaded: false, isFavorite: false, question: { message: '今天玩游戏吗？' } }),
      ]

      store.onlyUnread = true
      store.onlyFavorite = true
      store.searchKeyword = '开心'

      expect(store.recieveQuestionsFiltered.map((q) => q.id)).toEqual([1])
    })
  })

  describe('排序功能', () => {
    it('支持按时间最新/最早排序', () => {
      store.recieveQuestions = [
        createMockQuestion({ id: 1, sendAt: 100 }),
        createMockQuestion({ id: 2, sendAt: 300 }),
        createMockQuestion({ id: 3, sendAt: 200 }),
      ]

      store.sortMode = 'newest'
      expect(store.recieveQuestionsFiltered.map((q) => q.id)).toEqual([2, 3, 1])

      store.sortMode = 'oldest'
      expect(store.recieveQuestionsFiltered.map((q) => q.id)).toEqual([1, 3, 2])
    })

    it('支持未读优先排序', () => {
      store.recieveQuestions = [
        createMockQuestion({ id: 1, isReaded: true, sendAt: 300 }),
        createMockQuestion({ id: 2, isReaded: false, sendAt: 200 }),
      ]

      store.sortMode = 'unreadFirst'
      expect(store.recieveQuestionsFiltered.map((q) => q.id)).toEqual([2, 1])
    })
  })

  describe('批量选择', () => {
    it('切换选择、全选与清空选择', () => {
      store.toggleSelect(10)
      store.toggleSelect(20)
      expect(store.selectedIds).toEqual([10, 20])

      store.toggleSelect(10)
      expect(store.selectedIds).toEqual([20])

      store.selectAll([1, 2, 3])
      expect(store.selectedIds).toContain(1)
      expect(store.selectedIds).toContain(2)
      expect(store.selectedIds).toContain(3)
      expect(store.selectedIds).toContain(20)

      store.clearSelection()
      expect(store.selectedIds).toEqual([])
    })
  })

  describe('违规类型标签字典', () => {
    it('正确解析违规枚举名称', () => {
      expect(store.getViolationString(ViolationTypes.SENSITIVE_TERM)).toBe('敏感词')
      expect(store.getViolationString(ViolationTypes.HATE)).toBe('辱骂')
      expect(store.getViolationString(ViolationTypes.ADVERTISING)).toBe('广告')
    })
  })

  describe('话题与标签 API 契约', () => {
    it('addTag 正确调用 POST add-tag', async () => {
      const postSpy = vi
        .spyOn(queryApi, 'QueryPostAPIWithParams')
        .mockResolvedValue({ code: 200, message: 'ok', data: [] })
      await store.addTag('新话题')
      expect(postSpy).toHaveBeenCalledWith(
        expect.stringContaining('add-tag'),
        expect.any(URLSearchParams),
        undefined,
        'application/json',
        undefined,
        expect.anything(),
      )
      expect((postSpy.mock.calls[0][1] as URLSearchParams).get('tag')).toBe('新话题')
    })

    it('delTag 正确调用 POST delete-tag', async () => {
      const postSpy = vi
        .spyOn(queryApi, 'QueryPostAPIWithParams')
        .mockResolvedValue({ code: 200, message: 'ok', data: [] })
      await store.delTag('旧话题')
      expect(postSpy).toHaveBeenCalledWith(
        expect.stringContaining('delete-tag'),
        expect.any(URLSearchParams),
        undefined,
        'application/json',
        undefined,
        expect.anything(),
      )
      expect((postSpy.mock.calls[0][1] as URLSearchParams).get('tag')).toBe('旧话题')
    })

    it('changeTagVisiable 正确调用 POST update-tag-visible', async () => {
      const postSpy = vi
        .spyOn(queryApi, 'QueryPostAPIWithParams')
        .mockResolvedValue({ code: 200, message: 'ok', data: [] })
      await store.changeTagVisiable('话题A', false)
      expect(postSpy).toHaveBeenCalledWith(
        expect.stringContaining('update-tag-visible'),
        expect.any(URLSearchParams),
        undefined,
        'application/json',
        undefined,
        expect.anything(),
      )
      const params = postSpy.mock.calls[0][1] as URLSearchParams
      expect(params.get('tag')).toBe('话题A')
      expect(params.get('visiable')).toBe('false')
    })

    it('reply 正确调用 POST reply 且字段为 message', async () => {
      const postSpy = vi
        .spyOn(queryApi, 'QueryPostAPIWithParams')
        .mockResolvedValue({ code: 200, message: 'ok', data: {} })
      store.recieveQuestions = [createMockQuestion({ id: 101, answer: undefined })]
      await store.reply(101, '感谢提问！')
      expect(postSpy).toHaveBeenCalledTimes(1)
      const body = postSpy.mock.calls[0]?.[2]
      expect(body).toBeInstanceOf(FormData)
      expect((body as FormData).get('id')).toBe('101')
      expect((body as FormData).get('message')).toBe('感谢提问！')
      expect(store.recieveQuestions.find((q) => q.id === 101)?.answer?.message).toBe('感谢提问！')
    })
  })

  describe('公开状态', () => {
    it('批量公开跳过提问者未同意的条目', async () => {
      const postSpy = vi
        .spyOn(queryApi, 'QueryPostAPIWithParams')
        .mockResolvedValue({ code: 200, message: 'ok', data: { affected: 2, skipped: 0 } })
      store.recieveQuestions = [
        createMockQuestion({ id: 1, isPublic: false, senderAllowsPublic: true }),
        createMockQuestion({ id: 2, isPublic: false, senderAllowsPublic: false }),
        createMockQuestion({ id: 3, isPublic: false }),
      ]
      store.selectedIds = [1, 2, 3]

      await store.batchSetPublic(true)

      expect(postSpy).toHaveBeenCalledTimes(1)
      expect(postSpy).toHaveBeenCalledWith(
        expect.stringContaining('batch'),
        expect.anything(),
        expect.objectContaining({ ids: [1, 3], action: 'public' }),
        'application/json',
        expect.anything(),
        expect.anything(),
      )
      expect(store.recieveQuestions.find((q) => q.id === 1)?.isPublic).toBe(true)
      expect(store.recieveQuestions.find((q) => q.id === 2)?.isPublic).toBe(false)
      expect(store.recieveQuestions.find((q) => q.id === 3)?.isPublic).toBe(true)
    })

    it('未带 force 时拒绝公开提问者未同意的条目', async () => {
      const getSpy = vi.spyOn(queryApi, 'QueryGetAPI').mockResolvedValue({ code: 200, message: 'ok', data: [] })
      const question = createMockQuestion({ id: 9, isPublic: false, senderAllowsPublic: false })

      await store.setPublic(question, true)

      expect(getSpy).not.toHaveBeenCalled()
      expect(question.isPublic).toBe(false)
    })
  })
})
