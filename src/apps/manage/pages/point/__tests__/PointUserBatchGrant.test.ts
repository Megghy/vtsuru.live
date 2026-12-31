import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

const {
  fetchPointUsersMock,
  batchAdjustByFilterMock,
  postBatchAdjustMock,
  fetchLiveAudienceMock,
  fetchActiveGuardsMock,
  getFanListMock,
  getLivesMock,
  toastSuccessMock,
  toastWarningMock,
  toastErrorMock,
} = vi.hoisted(() => ({
  fetchPointUsersMock: vi.fn(),
  batchAdjustByFilterMock: vi.fn(),
  postBatchAdjustMock: vi.fn(),
  fetchLiveAudienceMock: vi.fn(),
  fetchActiveGuardsMock: vi.fn(),
  getFanListMock: vi.fn(),
  getLivesMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastWarningMock: vi.fn(),
  toastErrorMock: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
}))

vi.mock('@/api/account', () => ({
  useAccount: () => ref({ id: 100, name: '测试主播', settings: { point: {} } }),
}))

vi.mock('@/api/point-batch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/point-batch')>()
  return {
    ...actual,
    fetchPointUsers: fetchPointUsersMock,
    batchAdjustPointsByFilter: batchAdjustByFilterMock,
    fetchLiveAudience: fetchLiveAudienceMock,
  }
})

vi.mock('@/api/point-grants', () => ({
  fetchActiveGuardMembers: fetchActiveGuardsMock,
}))

vi.mock('@/api/fanProfile', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/fanProfile')>()
  return {
    ...actual,
    getFanList: getFanListMock,
  }
})

vi.mock('@/api/generated/live/live', () => ({
  getApiLiveGetAll: getLivesMock,
}))

vi.mock('@/api/generated/point/point', () => ({
  getApiPointGetAllUsers: vi.fn(),
  postApiPointBatchAdjustPoints: postBatchAdjustMock,
  postApiPointBatchDeleteUser: vi.fn(),
  postApiPointDeleteUser: vi.fn(),
  postApiPointGivePoint: vi.fn(),
  postApiPointReset: vi.fn(),
  postApiPointSeasonReset: vi.fn(),
}))

vi.mock('@/shared/storage/persist', () => ({
  usePersistedStorage: (_key: string, defaultVal: any) => ref(defaultVal),
}))

vi.mock('@/shared/utils', () => ({
  formatUserError: (prefix: string) => prefix,
  getUserErrorMessage: (_err: unknown, fallback: string) => fallback,
  objectsToCSV: () => '',
  useMessage: () => ({
    success: toastSuccessMock,
    warning: toastWarningMock,
    error: toastErrorMock,
    info: vi.fn(),
  }),
  toast: {
    success: toastSuccessMock,
    warning: toastWarningMock,
    error: toastErrorMock,
  },
}))

import {
  collectIdentityAliases,
  removeRecipientByAliases,
  upsertRecipient,
} from '@/api/point-batch'
import PointBatchGrantDialog from '../PointBatchGrantDialog.vue'
import PointUserManage from '../PointUserManage.vue'

const slotStub = { template: '<div><slot /><slot name="extra" /><slot name="trigger" /></div>' }

const stubs = {
  Card: slotStub,
  CardContent: slotStub,
  Alert: slotStub,
  AlertDescription: slotStub,
  Badge: slotStub,
  Button: {
    props: ['disabled', 'loading', 'variant', 'size'],
    emits: ['click'],
    template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
  Checkbox: {
    props: ['checked'],
    emits: ['update:checked'],
    template: '<input type="checkbox" :checked="checked" @change="$emit(\'update:checked\', !checked)" />',
  },
  Dialog: {
    props: ['open'],
    emits: ['update:open'],
    template: '<div v-if="open"><slot /></div>',
  },
  DialogContent: slotStub,
  DialogHeader: slotStub,
  DialogTitle: slotStub,
  DialogDescription: slotStub,
  DialogFooter: slotStub,
  Empty: true,
  FormField: slotStub,
  Input: {
    props: ['modelValue', 'placeholder'],
    emits: ['update:modelValue'],
    template: '<input :value="modelValue" :placeholder="placeholder" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
  NumberField: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<input type="number" :value="modelValue" @input="$emit(\'update:modelValue\', Number($event.target.value))" />',
  },
  Popconfirm: slotStub,
  Select: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<div><slot /></div>',
  },
  SelectTrigger: slotStub,
  SelectValue: slotStub,
  SelectContent: slotStub,
  SelectItem: slotStub,
  Sheet: { props: ['open'], template: '<div v-if="open"><slot /></div>' },
  SheetContent: slotStub,
  SheetHeader: slotStub,
  SheetTitle: slotStub,
  MotionContentSwap: slotStub,
  PageSkeleton: true,
  Table: slotStub,
  TableBody: slotStub,
  TableCell: slotStub,
  TableHead: slotStub,
  TableHeader: slotStub,
  TableRow: slotStub,
  Textarea: slotStub,
  SimpleTooltip: slotStub,
  BiliUserSelector: true,
  FanProfileDetailSheet: true,
  PointUserDetailCard: true,
  PointBatchGrantDialog: true,
}

describe('PointUserManage (filtered select-all & batch adjust)', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('支持选中全部筛选结果并排除单人后走按筛选批量调分接口', async () => {
    getFanListMock.mockResolvedValue({ code: 200, data: { allTags: [{ tag: '老粉', count: 5 }] } })
    fetchPointUsersMock.mockResolvedValue({
      code: 200,
      total: 42,
      data: [
        {
          isAuthed: true,
          point: 120,
          orderCount: 1,
          updateAt: Date.now(),
          guardLevel: 3,
          isActiveGuard: true,
          isStarred: true,
          relationStage: 'core',
          fanTags: ['老粉'],
          info: { id: 101, userId: 10001, name: '舰长甲', openId: '00000000-0000-0000-0000-000000000000' },
        },
        {
          isAuthed: false,
          point: 30,
          orderCount: 0,
          updateAt: Date.now(),
          guardLevel: 0,
          isActiveGuard: false,
          info: { id: -1, userId: 10002, name: '观众乙', openId: '00000000-0000-0000-0000-000000000000' },
        },
      ],
    })
    batchAdjustByFilterMock.mockImplementation(async (payload: any) => ({
      dryRun: Boolean(payload.dryRun),
      matchedCount: 41,
      eligibleCount: 41,
      insufficientCount: 0,
      totalDelta: 41 * payload.delta,
      succeededCount: payload.dryRun ? 0 : 41,
      failedCount: 0,
      errors: [],
    }))

    const wrapper = mount(PointUserManage, {
      global: {
        stubs,
        directives: { reveal: () => {} },
      },
    })
    await flushPromises()

    // 勾选第一行，出现批量选择条，点击「选中全部 42 位匹配用户」
    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    // [0] 表头全选, [1] 舰长甲, [2] 观众乙
    await checkboxes[1].trigger('change')
    await flushPromises()

    const selectAllFilteredBtn = wrapper.findAll('button').find((b) => b.text().includes('选中全部 42 位匹配用户'))
    expect(selectAllFilteredBtn).toBeTruthy()
    await selectAllFilteredBtn!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('已按当前筛选全选 42 位用户')

    // 取消勾选第二行（观众乙 -> uid:10002），应进入 excludeKeys，已选变为 41
    const checkboxesAfter = wrapper.findAll('input[type="checkbox"]')
    await checkboxesAfter[2].trigger('change')
    await flushPromises()
    expect(wrapper.text()).toContain('已按当前筛选全选 41 位用户')
    expect(wrapper.text()).toContain('已排除 1 人')

    // 打开批量调分弹窗 -> 触发 dryRun 预览
    const batchBtn = wrapper.findAll('button').find((b) => b.text().includes('批量发分 / 扣分'))
    expect(batchBtn).toBeTruthy()
    await batchBtn!.trigger('click')
    await flushPromises()

    expect(batchAdjustByFilterMock).toHaveBeenCalledWith(
      expect.objectContaining({
        dryRun: true,
        delta: 10,
        excludeKeys: ['uid:10002'],
      }),
    )

    // 点击确认批量发放 -> 触发正式执行 dryRun: false
    const confirmBtn = wrapper.findAll('button').find((b) => b.text().includes('确认批量发放'))
    expect(confirmBtn).toBeTruthy()
    await confirmBtn!.trigger('click')
    await flushPromises()

    expect(batchAdjustByFilterMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        dryRun: false,
        delta: 10,
        excludeKeys: ['uid:10002'],
      }),
    )
    expect(toastSuccessMock).toHaveBeenCalledWith('已为 41 位用户发放积分')
  })
})

describe('PointBatchGrantDialog (multi-source selection & submit)', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('支持在积分用户中勾选并汇总预计总变动后提交批量发放', async () => {
    getFanListMock.mockResolvedValue({ code: 200, data: { allTags: [] } })
    fetchPointUsersMock.mockResolvedValue({
      code: 200,
      total: 2,
      data: [
        {
          isAuthed: true,
          point: 50,
          orderCount: 0,
          updateAt: Date.now(),
          guardLevel: 2,
          isActiveGuard: true,
          info: { id: 201, userId: 20001, name: '提督甲', openId: '00000000-0000-0000-0000-000000000000' },
        },
        {
          isAuthed: true,
          point: 5,
          orderCount: 0,
          updateAt: Date.now(),
          guardLevel: 0,
          isActiveGuard: false,
          info: { id: 202, userId: 20002, name: '观众乙', openId: '00000000-0000-0000-0000-000000000000' },
        },
      ],
    })
    postBatchAdjustMock.mockResolvedValue({
      code: 200,
      data: { succeededCount: 2, failedCount: 0, errors: [] },
    })

    const wrapper = mount(PointBatchGrantDialog, {
      props: { open: true, fanTags: [] },
      global: {
        stubs: {
          ...stubs,
          ScrollArea: slotStub,
          Spin: slotStub,
          Tabs: { props: ['modelValue'], emits: ['update:modelValue'], template: '<div><slot /></div>' },
          TabsList: slotStub,
          TabsTrigger: slotStub,
          TabsContent: slotStub,
        },
      },
    })
    await flushPromises()

    const selectPageBtn = wrapper.findAll('button').find((b) => b.text().includes('全选本页'))
    expect(selectPageBtn).toBeTruthy()
    await selectPageBtn!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('已选 2 人')
    expect(wrapper.text()).toContain('+20')

    const submitBtn = wrapper.findAll('button').find((b) => b.text().includes('确认批量发放'))
    expect(submitBtn).toBeTruthy()
    await submitBtn!.trigger('click')
    await flushPromises()

    expect(postBatchAdjustMock).toHaveBeenCalledWith(
      expect.objectContaining({
        items: expect.arrayContaining([
          expect.objectContaining({ authId: 201, delta: 10 }),
          expect.objectContaining({ authId: 202, delta: 10 }),
        ]),
      }),
    )
    expect(wrapper.emitted('adjusted')).toBeTruthy()
  })

  it('跨来源别名去重合并：积分用户/粉丝档案/在舰成员指向同一人时只保留一条', () => {
    const ouid = '11111111-2222-3333-4444-555555555555'
    let map: Record<string, any> = {}
    // 1. 从积分用户添加（同时具备 authId + uId + oId）
    map = upsertRecipient(map, {
      key: 'auth:101',
      aliases: collectIdentityAliases({ authId: 101, uId: 10001, oId: ouid }),
      authId: 101,
      uId: 10001,
      oId: ouid,
      name: '舰长甲',
      currentPoint: 80,
      sourceLabel: '积分用户',
    })
    // 2. 从在舰成员再次添加同一人（仅具备 oId）
    map = upsertRecipient(map, {
      key: `oid:${ouid}`,
      aliases: collectIdentityAliases({ oId: ouid }),
      oId: ouid,
      name: '舰长甲',
      sourceLabel: '在舰成员',
    })
    // 3. 从粉丝档案再次添加同一人（具备 uId + oId）
    map = upsertRecipient(map, {
      key: 'uid:10001',
      aliases: collectIdentityAliases({ uId: 10001, oId: ouid }),
      uId: 10001,
      oId: ouid,
      name: '舰长甲',
      sourceLabel: '粉丝档案',
    })

    expect(Object.keys(map)).toEqual(['auth:101'])
    expect(map['auth:101'].aliases).toEqual(['auth:101', 'uid:10001', `oid:${ouid}`])

    // 通过在舰成员的 oId 取消勾选也能准确移除
    map = removeRecipientByAliases(map, [`oid:${ouid}`])
    expect(Object.keys(map)).toEqual([])
  })

  it('跨来源逆序桥接合并：先分别加入 oid 与 uid，再加入完整身份时合并为单条不重复', () => {
    const ouid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
    let map: Record<string, any> = {}
    // 1. 先从在舰成员加入（仅有 oId）
    map = upsertRecipient(map, {
      key: `oid:${ouid}`,
      aliases: collectIdentityAliases({ oId: ouid }),
      oId: ouid,
      name: '总督甲',
      sourceLabel: '在舰成员',
    })
    // 2. 再从粉丝档案加入（仅有 uId，未知关联）
    map = upsertRecipient(map, {
      key: 'uid:88888',
      aliases: collectIdentityAliases({ uId: 88888 }),
      uId: 88888,
      name: '总督甲',
      sourceLabel: '粉丝档案',
    })
    expect(Object.keys(map)).toHaveLength(2)

    // 3. 最后从积分用户加入完整身份（authId + uId + oId） -> 自动桥接合并两条旧记录为 1 条
    map = upsertRecipient(map, {
      key: 'auth:901',
      aliases: collectIdentityAliases({ authId: 901, uId: 88888, oId: ouid }),
      authId: 901,
      uId: 88888,
      oId: ouid,
      name: '总督甲',
      currentPoint: 500,
      sourceLabel: '积分用户',
    })
    expect(Object.keys(map)).toEqual(['auth:901'])
    expect(map['auth:901'].aliases).toEqual(expect.arrayContaining(['auth:901', 'uid:88888', `oid:${ouid}`]))
  })

  it('部分成功且存在失败项时立即清空选择以防误点重复发分', async () => {
    getFanListMock.mockResolvedValue({ code: 200, data: { allTags: [] } })
    fetchPointUsersMock.mockResolvedValue({
      code: 200,
      total: 1,
      data: [
        {
          isAuthed: true,
          point: 50,
          orderCount: 0,
          updateAt: Date.now(),
          info: { id: 301, userId: 30001, name: '观众丙', openId: '00000000-0000-0000-0000-000000000000' },
        },
      ],
    })
    postBatchAdjustMock.mockResolvedValue({
      code: 200,
      data: { succeededCount: 1, failedCount: 1, errors: ['第 2 条: 余额不足'] },
    })

    const wrapper = mount(PointBatchGrantDialog, {
      props: { open: true, fanTags: [] },
      global: {
        stubs: {
          ...stubs,
          ScrollArea: slotStub,
          Spin: slotStub,
          Tabs: { props: ['modelValue'], emits: ['update:modelValue'], template: '<div><slot /></div>' },
          TabsList: slotStub,
          TabsTrigger: slotStub,
          TabsContent: slotStub,
        },
      },
    })
    await flushPromises()

    const selectPageBtn = wrapper.findAll('button').find((b) => b.text().includes('全选本页'))
    await selectPageBtn!.trigger('click')
    await flushPromises()

    const submitBtn = wrapper.findAll('button').find((b) => b.text().includes('确认批量发放'))
    await submitBtn!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('已清空当前名单以防重复提交')
    expect(wrapper.text()).toContain('已选 0 人')
  })
})
