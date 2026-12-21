import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  currentApiUrl: 'https://api.vtsuru.suki.club/',
  queryGetCalls: [] as Array<{ endpoint: string; params: URLSearchParams }>,
  queryPostCalls: [] as Array<{ endpoint: string; params: URLSearchParams }>,
}))

vi.mock('@/shared/config/api', () => ({
  getCurrentAPIUrl: () => state.currentApiUrl,
}))

vi.mock('../query', () => ({
  QueryGetAPI: vi.fn(async (endpoint: string, params: URLSearchParams) => {
    state.queryGetCalls.push({ endpoint, params })
    return { code: 200, message: 'ok', data: null }
  }),
  QueryDeleteAPI: vi.fn(),
  QueryPatchAPI: vi.fn(),
  QueryPostAPIWithParams: vi.fn(async (endpoint: string, params: URLSearchParams) => {
    state.queryPostCalls.push({ endpoint, params })
    return { code: 200, message: 'ok', data: null }
  }),
}))

import { vtsuruMutator } from '../orval-mutator'

describe('vtsuruMutator dynamic endpoint resolution', () => {
  beforeEach(() => {
    state.currentApiUrl = 'https://api.vtsuru.suki.club/'
    state.queryGetCalls = []
    state.queryPostCalls = []
  })

  it('每次调用按当前 getCurrentAPIUrl() 动态解析而非绑定静态 BASE_URL', async () => {
    await vtsuruMutator('/api/queue/get-active?id=42', { method: 'GET' })
    expect(state.queryGetCalls[0].endpoint).toBe('https://api.vtsuru.suki.club/api/queue/get-active')
    expect(state.queryGetCalls[0].params).toBeInstanceOf(URLSearchParams)
    expect(state.queryGetCalls[0].params.toString()).toBe('id=42')

    // 运行期切换至备用节点后，无需重新加载模块即命中新域名
    state.currentApiUrl = 'https://failover-api.vtsuru.suki.club/'
    await vtsuruMutator('/api/queue/get-active?id=42', { method: 'GET' })
    expect(state.queryGetCalls[1].endpoint).toBe('https://failover-api.vtsuru.suki.club/api/queue/get-active')
    expect(state.queryGetCalls[1].params.toString()).toBe('id=42')
  })

  it('保留重复查询参数而不覆盖为最后一个值', async () => {
    await vtsuruMutator('/api/notification/read?id=n1&id=n2&id=n3', { method: 'POST' })
    expect(state.queryPostCalls[0].endpoint).toBe('https://api.vtsuru.suki.club/api/notification/read')
    expect(state.queryPostCalls[0].params.getAll('id')).toEqual(['n1', 'n2', 'n3'])

    await vtsuruMutator('/api/following/states?ids=101&ids=202', { method: 'GET' })
    expect(state.queryGetCalls[0].endpoint).toBe('https://api.vtsuru.suki.club/api/following/states')
    expect(state.queryGetCalls[0].params.getAll('ids')).toEqual(['101', '202'])
  })
})
