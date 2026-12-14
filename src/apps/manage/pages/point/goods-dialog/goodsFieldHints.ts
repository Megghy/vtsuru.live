import type { GoodsHintItem } from './GoodsHintList.vue'

export const GOODS_TYPE_HINTS: readonly GoodsHintItem[] = [
  {
    label: '虚拟礼物',
    description: '兑换后自动展示文本内容（如网盘链接），可选配自动核销卡密与私有附件下载',
  },
  {
    label: '实体礼物',
    description: '需要寄送的实物周边，支持本站直接收集或兑换后通过站外表单收集收货信息',
  },
  {
    label: '服务礼物',
    description: '兑换时先收集观众需求（约稿、音声/视频定制、连麦预约等），再在订单中安排履约',
  },
]

export const KEY_SELECTION_MODE_HINTS: readonly GoodsHintItem[] = [
  {
    label: '不使用密钥',
    description: '所有观众兑换后看到同一份固定交付内容，不分配独立卡密',
  },
  {
    label: '随机分配',
    description: '每次兑换从可用卡密池中随机抽取并核销一个，适合盲盒或无顺序要求的兑换码',
  },
  {
    label: '顺序分配',
    description: '按卡密添加顺序依次发放并核销，适合按编号或批次核对的激活码',
  },
]

export const COLLECT_MODE_HINTS: readonly GoodsHintItem[] = [
  {
    label: '通过本站直接收集',
    description: '观众兑换时直接在本站填写收货信息，主播可在订单管理中统一查看与导出',
  },
  {
    label: '使用站外链接收集',
    description: '兑换后引导观众前往腾讯文档、问卷星等外部表单填写，本站不保存收货地址',
  },
]

export const GUARD_FREE_MIN_LEVEL_HINTS: readonly GoodsHintItem[] = [
  {
    label: '不限',
    description: '满足所选月份条件的舰长、提督、总督均可免积分兑换',
  },
  {
    label: '舰长 / 提督 / 总督',
    description: '需当前在舰等级达到所选等级及以上才可享受免费兑换',
  },
]

export const GUARD_THRESHOLD_HINTS: readonly GoodsHintItem[] = [
  {
    label: '不限',
    description: '所有观众均可兑换（若开启舰长免费，符合条件者免积分，其余观众正常消耗积分）',
  },
  {
    label: '舰长及以上 / 提督及以上 / 仅总督',
    description: '仅达到对应大航海等级的观众有资格兑换，未达门槛无法下单',
  },
]

export const SERVICE_FIELD_TYPE_HINTS: readonly GoodsHintItem[] = [
  {
    label: '短文本 / 长文本',
    description: '单行简短信息或多行详细需求描述',
  },
  {
    label: '单选 / 多选',
    description: '从下方配置的可选项中勾选一项或多项',
  },
  {
    label: '链接 / 日期 / 数字',
    description: '按对应格式填写参考网址、期望日期或数值',
  },
]
