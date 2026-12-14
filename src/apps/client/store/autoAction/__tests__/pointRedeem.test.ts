import { describe, expect, it } from 'vitest'

import { matchPointRedeemRule } from '../flowEngine'
import { createActionStep, createDefaultRule } from '../migration'
import { resolveAudioPlayUrl } from '../modules/audioPlayer'
import { normalizePointRedeemEvent } from '../modules/pointRedeem'
import { ActionType, TriggerType, type AutoActionRule } from '../types'

function makePointRule(partial?: Partial<AutoActionRule['triggerConfig']>): AutoActionRule {
  const rule = createDefaultRule(TriggerType.POINT_REDEEM)
  rule.id = 'p-1'
  rule.name = '积分兑换测试'
  rule.triggerConfig = { ...partial }
  const step = createActionStep(ActionType.PLAY_AUDIO)
  step.config = { audioSource: 'https://example.com/sfx.mp3', audioVolume: 0.8 }
  rule.steps = [step]
  return rule
}

describe('pointRedeem module', () => {
  it('能兼容 PascalCase 和 camelCase Hub 载荷规范化', () => {
    const order = normalizePointRedeemEvent({
      OrderId: 101,
      GoodsId: 22,
      GoodsName: '拍桌音效',
      Count: 2,
      Point: 50,
      BuyerName: '测试观众',
      BuyerUid: 123456,
      SelectedSubItems: ['默认款 x2'],
      Remark: '响一点',
    })
    expect(order.orderId).toBe(101)
    expect(order.goodsId).toBe(22)
    expect(order.goodsName).toBe('拍桌音效')
    expect(order.isFree).toBe(false)
    expect(order.subItems).toBe('默认款 x2')
  })

  it('按商品 ID、关键词和免费开关过滤', () => {
    const paidOrder = normalizePointRedeemEvent({
      goodsId: 10,
      goodsName: '变声惩罚券',
      point: 100,
    })
    const freeOrder = normalizePointRedeemEvent({
      goodsId: 11,
      goodsName: '舰长月度壁纸',
      point: 0,
    })

    expect(matchPointRedeemRule(makePointRule({ pointGoodsIds: [10] }), paidOrder)).toBe(true)
    expect(matchPointRedeemRule(makePointRule({ pointGoodsIds: [99] }), paidOrder)).toBe(false)
    expect(matchPointRedeemRule(makePointRule({ pointGoodsNameKeywords: ['惩罚'] }), paidOrder)).toBe(true)
    expect(matchPointRedeemRule(makePointRule({ pointGoodsNameKeywords: ['音效'] }), paidOrder)).toBe(false)
    expect(matchPointRedeemRule(makePointRule({ pointIncludeFree: false }), freeOrder)).toBe(false)
    expect(matchPointRedeemRule(makePointRule({ pointIncludeFree: true }), freeOrder)).toBe(true)
  })
})

describe('audioPlayer module', () => {
  it('透传远程与虚拟协议 URL', async () => {
    expect(await resolveAudioPlayUrl('https://cdn.example.com/sound.mp3')).toBe('https://cdn.example.com/sound.mp3')
    expect(await resolveAudioPlayUrl('blob:http://localhost/123')).toBe('blob:http://localhost/123')
  })

  it('空音频路径抛出错误', async () => {
    await expect(resolveAudioPlayUrl('   ')).rejects.toThrow('未配置音效文件或 URL')
  })
})
