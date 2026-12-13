import { describe, expect, it, vi } from 'vitest'

import type { ResponsePointGoodModel } from '@/api/client-types'
import { GoodsPreviewKind, GoodsSalePhase, GoodsStatus, GoodsTypes, GuardLevel, VirtualKeySelectionMode } from '@/api/generated/model'

vi.mock('@/shared/services/fileUpload', () => ({
  FileStore: { Goods: 'Goods' },
  uploadFiles: vi.fn(async () => []),
  UploadStage: { Preparing: 'preparing', Uploading: 'uploading' },
}))

vi.mock('@/shared/ui/image-upload', () => ({
  fromRemoteImageList: (list: unknown[]) => list.filter(Boolean).map(() => ({ url: 'https://img.test/a.png' })),
  getPendingUploadFiles: () => [],
}))

vi.mock('@/shared/utils', () => ({
  toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

vi.mock('@/shared/utils/imageWatermark', () => ({
  addVtsuruLiveWatermark: vi.fn(async (file: File) => file),
}))

import { buildGoodsSubmitPayload, buildPreviewGoods, initGoodsDraft, validateGoodsDraft } from '../goodsFormHelpers'

function makeResponseGoods(overrides?: Partial<ResponsePointGoodModel>): ResponsePointGoodModel {
  return {
    id: 10,
    name: '测试礼盒',
    description: 'desc',
    price: 200,
    originalPrice: 200,
    count: 50,
    tags: ['旧标签'],
    images: [],
    previews: [],
    status: GoodsStatus.Normal,
    type: GoodsTypes.Virtual,
    content: '虚拟内容',
    collectUrl: undefined,
    embedCollectUrl: false,
    isPinned: false,
    isAllowRebuy: false,
    maxBuyCount: 0,
    createAt: 0,
    isOnDiscount: false,
    salePhase: GoodsSalePhase.Active,
    canFreeBuy: true,
    hasGuardFreePrivilege: false,
    allowGuardLevel: GuardLevel.Jianzhang,
    grantOnly: false,
    showGrantOnlyInShop: false,
    setting: {
      allowGuardLevel: GuardLevel.Jianzhang,
      allowGuardFreeMinLevel: GuardLevel.None,
      grantOnly: false,
      showGrantOnlyInShop: false,
    },
    virtualKeys: [],
    keySelectionMode: VirtualKeySelectionMode.None,
    soldCount: 5,
    purchasedCount: 1,
    hasPurchased: true,
    canPurchase: true,
    subItems: [
      {
        id: 101,
        name: '款式A',
        price: 150,
        originalPrice: 150,
        count: 5,
        tags: ['陈旧子标签'],
        type: GoodsTypes.Physical,
        collectUrl: 'https://stale.example',
        embedCollectUrl: true,
        isAllowRebuy: true,
        maxBuyCount: 3,
        canFreeBuy: true,
        allowGuardLevel: GuardLevel.Jianzhang,
        setting: {
          allowGuardLevel: GuardLevel.Jianzhang,
          allowGuardFreeMinLevel: GuardLevel.None,
        },
      } as any,
    ],
    ...overrides,
  }
}

describe('goodsFormHelpers', () => {
  it('initGoodsDraft 与 buildGoodsSubmitPayload 剥离服务端从主商品继承的陈旧子项字段', async () => {
    const item = makeResponseGoods()
    const draft = initGoodsDraft(item, false)
    const draftSub = draft.model.goods.subItems?.[0] as unknown as Record<string, unknown>

    expect(draftSub.id).toBe(101)
    expect(draftSub.name).toBe('款式A')
    expect(draftSub.stock).toBe(5)
    expect('type' in draftSub).toBe(false)
    expect('tags' in draftSub).toBe(false)
    expect('collectUrl' in draftSub).toBe(false)
    expect('setting' in draftSub).toBe(false)
    expect('canFreeBuy' in draftSub).toBe(false)
    expect('allowGuardLevel' in draftSub).toBe(false)

    // 运行时即便被意外附加继承字段，提交载荷构建也应再次剥离
    draftSub.type = GoodsTypes.Physical
    draftSub.tags = ['污染']
    const payload = await buildGoodsSubmitPayload({
      model: draft.model,
      subItemCoverFiles: draft.subItemCoverFiles,
      privateAttachments: draft.privateAttachments,
      shouldWatermarkCover: false,
    })
    const sentSub = payload.subItems?.[0] as unknown as Record<string, unknown>
    expect('type' in sentSub).toBe(false)
    expect('tags' in sentSub).toBe(false)
    expect(sentSub.setting).toBeUndefined()
  })

  it('initGoodsDraft 与 buildGoodsSubmitPayload 保留显式覆写的款式交付与大航海门槛', async () => {
    const item = makeResponseGoods({
      subItems: [
        {
          id: 102,
          name: '专属款式',
          price: 300,
          originalPrice: 300,
          count: 3,
          tags: [],
          type: GoodsTypes.Virtual,
          collectUrl: null,
          embedCollectUrl: false,
          isAllowRebuy: true,
          maxBuyCount: 2,
          canFreeBuy: false,
          allowGuardLevel: GuardLevel.Zongdu,
          content: '款式独立网盘链接 {key}',
          virtualKeys: ['SUB-KEY-1'],
          keySelectionMode: VirtualKeySelectionMode.Sequential,
          setting: {
            allowGuardLevel: GuardLevel.Zongdu,
            allowGuardFreeMinLevel: GuardLevel.None,
            grantOnly: false,
            showGrantOnlyInShop: false,
          },
          previews: [],
        },
      ],
    })
    const draft = initGoodsDraft(item, false)
    const draftSub = draft.model.goods.subItems?.[0]
    expect(draftSub?.content).toBe('款式独立网盘链接 {key}')
    expect(draftSub?.virtualKeys).toEqual(['SUB-KEY-1'])
    expect(draftSub?.keySelectionMode).toBe(VirtualKeySelectionMode.Sequential)
    expect(draftSub?.setting?.allowGuardLevel).toBe(GuardLevel.Zongdu)

    const payload = await buildGoodsSubmitPayload({
      model: draft.model,
      subItemCoverFiles: draft.subItemCoverFiles,
      privateAttachments: draft.privateAttachments,
      shouldWatermarkCover: false,
    })
    const sentSub = payload.subItems?.[0]
    expect(sentSub?.content).toBe('款式独立网盘链接 {key}')
    expect(sentSub?.virtualKeys).toEqual(['SUB-KEY-1'])
    expect(sentSub?.keySelectionMode).toBe(VirtualKeySelectionMode.Sequential)
    expect(sentSub?.setting?.allowGuardLevel).toBe(GuardLevel.Zongdu)
  })

  it('initGoodsDraft 仅在非复制模式直接收集实体商品时预设同意隐私协议', () => {
    expect(initGoodsDraft(makeResponseGoods({ type: GoodsTypes.Virtual }), false).isAllowedPrivacyPolicy).toBe(false)
    expect(
      initGoodsDraft(makeResponseGoods({ type: GoodsTypes.Physical, collectUrl: 'https://form.test' }), false)
        .isAllowedPrivacyPolicy,
    ).toBe(false)
    expect(
      initGoodsDraft(makeResponseGoods({ type: GoodsTypes.Physical, collectUrl: undefined }), false)
        .isAllowedPrivacyPolicy,
    ).toBe(true)
    expect(
      initGoodsDraft(makeResponseGoods({ type: GoodsTypes.Physical, collectUrl: undefined }), true)
        .isAllowedPrivacyPolicy,
    ).toBe(false)
  })

  it('validateGoodsDraft 当禁止重复兑换时忽略 maxBuyCount<=0，允许重购时严格校验', () => {
    const draft = initGoodsDraft(makeResponseGoods({ isAllowRebuy: false, maxBuyCount: 0 }), false)
    draft.model.goods.subItems = []
    expect(validateGoodsDraft(draft.model, false)).toBeNull()

    draft.model.goods.isAllowRebuy = true
    expect(validateGoodsDraft(draft.model, false)?.fieldId).toBe('goods-max-buy-count')
  })

  it('buildGoodsSubmitPayload 按当前类型剥离跨类型交付字段且不修改原草稿', async () => {
    const base = initGoodsDraft(makeResponseGoods({ type: GoodsTypes.Virtual }), false)
    base.model.goods.collectUrl = 'https://external.example/form'
    base.model.goods.embedCollectUrl = true
    base.model.goods.content = '虚拟激活码 {key}'
    base.model.goods.keySelectionMode = VirtualKeySelectionMode.Random
    base.model.goods.virtualKeys = ['K1', 'K2']
    base.model.goods.serviceConfig = { fields: [], rules: '规则', paused: false }
    base.privateAttachments = [{ id: 88, name: 'guide.pdf', size: 1024 }]

    base.model.goods.type = GoodsTypes.Physical
    const physicalPayload = await buildGoodsSubmitPayload({
      model: base.model,
      subItemCoverFiles: base.subItemCoverFiles,
      privateAttachments: base.privateAttachments,
      shouldWatermarkCover: false,
    })
    expect(physicalPayload.collectUrl).toBe('https://external.example/form')
    expect(physicalPayload.embedCollectUrl).toBe(true)
    expect(physicalPayload.content).toBeUndefined()
    expect(physicalPayload.virtualKeys).toEqual([])
    expect(physicalPayload.keySelectionMode).toBe(VirtualKeySelectionMode.None)
    expect(physicalPayload.setting.privateFileIds).toEqual([])
    expect(physicalPayload.serviceConfig).toBeUndefined()

    // 切回虚拟类型时原有草稿应完好保留并正常序列化
    base.model.goods.type = GoodsTypes.Virtual
    const virtualPayload = await buildGoodsSubmitPayload({
      model: base.model,
      subItemCoverFiles: base.subItemCoverFiles,
      privateAttachments: base.privateAttachments,
      shouldWatermarkCover: false,
    })
    expect(virtualPayload.content).toBe('虚拟激活码 {key}')
    expect(virtualPayload.virtualKeys).toEqual(['K1', 'K2'])
    expect(virtualPayload.keySelectionMode).toBe(VirtualKeySelectionMode.Random)
    expect(virtualPayload.setting.privateFileIds).toEqual([88])
    expect(virtualPayload.collectUrl).toBeUndefined()
    expect(virtualPayload.embedCollectUrl).toBeUndefined()
    expect(virtualPayload.serviceConfig).toBeUndefined()

    base.model.goods.type = GoodsTypes.Service
    const servicePayload = await buildGoodsSubmitPayload({
      model: base.model,
      subItemCoverFiles: base.subItemCoverFiles,
      privateAttachments: base.privateAttachments,
      shouldWatermarkCover: false,
    })
    expect(servicePayload.serviceConfig).toEqual({ fields: [], rules: '规则', paused: false })
    expect(servicePayload.collectUrl).toBeUndefined()
    expect(servicePayload.content).toBeUndefined()
    expect(servicePayload.setting.privateFileIds).toEqual([])
    // 原草稿对象不应被序列化逻辑污染
    expect(base.model.goods.content).toBe('虚拟激活码 {key}')
    expect(base.privateAttachments).toHaveLength(1)
  })

  it('仅限定向发放模式下跳过商城自助兑换校验，支持公开展示开关且预览卡片不可兑换', async () => {
    const draft = initGoodsDraft(
      makeResponseGoods({
        price: 520902,
        discountPrice: 100,
        isAllowRebuy: true,
        maxBuyCount: 0,
        setting: {
          grantOnly: true,
          showGrantOnlyInShop: true,
          guardFreeMonths: [
            { year: 2026, month: 12 },
            { year: 2026, month: 12 },
          ],
          allowGuardLevel: GuardLevel.Jianzhang,
          allowGuardFreeMinLevel: GuardLevel.None,
        },
      }),
      false,
    )
    draft.model.goods.subItems = []

    expect(validateGoodsDraft(draft.model, false)).toBeNull()

    const preview = buildPreviewGoods(draft.model)
    expect(preview.grantOnly).toBe(true)
    expect(preview.showGrantOnlyInShop).toBe(true)
    expect(preview.canFreeBuy).toBe(false)
    expect(preview.hasGuardFreePrivilege).toBe(false)
    expect(preview.allowGuardLevel).toBe(GuardLevel.None)
    expect(preview.isOnDiscount).toBe(false)
    expect(preview.canPurchase).toBe(false)

    // 关闭 grantOnly 后提交载荷应归一清理 showGrantOnlyInShop
    draft.model.goods.setting.grantOnly = false
    const payload = await buildGoodsSubmitPayload({
      model: draft.model,
      subItemCoverFiles: {},
      privateAttachments: [],
      shouldWatermarkCover: false,
    })
    expect(payload.setting.grantOnly).toBe(false)
    expect(payload.setting.showGrantOnlyInShop).toBe(false)
  })

  it('initGoodsDraft、buildGoodsSubmitPayload 与 buildPreviewGoods 正确保留商品及多款式预览列表', async () => {
    const item = makeResponseGoods({
      previews: [
        {
          kind: GoodsPreviewKind.Audio,
          title: '耳语试听',
          file: { id: 901, name: 'whisper', path: 'https://cdn.test/whisper.m4a', size: 1024, store: 'goods' },
          durationSec: 25,
        },
        {
          kind: GoodsPreviewKind.Bilibili,
          title: 'B站PV',
          bvid: 'BV1xx411c7mD',
          page: 2,
          startTime: 18,
          durationSec: 60,
        },
      ],
      subItems: [
        {
          ...(makeResponseGoods().subItems![0]),
          previews: [
            {
              kind: GoodsPreviewKind.Audio,
              title: '款式A专属试听',
              file: { id: 902, name: 'sub-a', path: 'https://cdn.test/sub-a.m4a', size: 512, store: 'goods' },
              durationSec: 15,
            },
          ],
        },
      ],
    })

    const draft = initGoodsDraft(item, false)
    expect(draft.previews).toHaveLength(2)
    expect(draft.subItemPreviews[101]).toHaveLength(1)

    const previewCard = buildPreviewGoods(draft.model, draft.previews, draft.subItemPreviews)
    expect(previewCard.previews).toHaveLength(2)
    expect(previewCard.subItems?.[0]?.previews).toHaveLength(1)

    const payload = await buildGoodsSubmitPayload({
      model: draft.model,
      previews: draft.previews,
      subItemCoverFiles: draft.subItemCoverFiles,
      subItemPreviews: draft.subItemPreviews,
      privateAttachments: [],
      shouldWatermarkCover: false,
    })
    expect(payload.previews).toEqual([
      {
        kind: GoodsPreviewKind.Audio,
        title: '耳语试听',
        fileId: 901,
        bvid: null,
        page: null,
        startTime: null,
        durationSec: 25,
      },
      {
        kind: GoodsPreviewKind.Bilibili,
        title: 'B站PV',
        fileId: null,
        bvid: 'BV1xx411c7mD',
        page: 2,
        startTime: 18,
        durationSec: 60,
      },
    ])
    expect(payload.subItems?.[0]?.previews).toEqual([
      {
        kind: GoodsPreviewKind.Audio,
        title: '款式A专属试听',
        fileId: 902,
        bvid: null,
        page: null,
        startTime: null,
        durationSec: 15,
      },
    ])
  })
})
