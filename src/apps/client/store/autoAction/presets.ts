// 开箱即用的自动操作预设模板库（展示 V2 多步骤流、if/else、等待还原、随机抽签最佳实践）

import {
  createActionStep,
  createConditionStep,
  createDefaultRule,
  createRandomBranch,
  createRandomStep,
  createWaitStep,
  makeId,
} from './migration'
import type { AutoActionRule } from './types'
import { ActionType, KeywordMatchType, TriggerType } from './types'

export interface AutoActionPreset {
  id: string
  title: string
  category: '直播互动' | '大航海与 SC' | '整活特效' | '开播运维'
  description: string
  badges: string[]
  build: () => AutoActionRule
}

export const AUTO_ACTION_PRESETS: AutoActionPreset[] = [
  {
    id: 'gift-tiered-thank',
    title: '礼物分级感谢（if/else 分流 + 合并连击）',
    category: '直播互动',
    description: '高价值礼物（≥50元）同时播报音效与感谢弹幕，普通付费礼物自动 3 秒合并感谢。',
    badges: ['条件分支', '防抖合并', 'TTS'],
    build: () => {
      const rule = createDefaultRule(TriggerType.GIFT)
      rule.name = '礼物分级感谢'
      rule.description = '≥50元触发大老板感谢+语音播报，其余付费礼物合并感谢'
      rule.triggerConfig.filterMode = 'free'
      rule.policy.batching = { enabled: true, windowMs: 3000, maxUsers: 5, maxItems: 3 }

      const cond = createConditionStep('gift.totalPrice')
      cond.label = '按礼物价值分流'
      const vipDanmaku = createActionStep(ActionType.SEND_DANMAKU, TriggerType.GIFT)
      vipDanmaku.template = '老板大气！非常感谢 {{user.name}} 赠送的 {{gift.summary}}！'
      const vipTts = createActionStep(ActionType.SPEAK_TTS, TriggerType.GIFT)
      vipTts.template = '感谢 {{user.name}} 赠送的 {{gift.summary}}'

      const normalDanmaku = createActionStep(ActionType.SEND_DANMAKU, TriggerType.GIFT)
      normalDanmaku.template = '感谢 {{batch.userNames}} 赠送的 {{batch.summary}}~'

      cond.branches = [
        {
          id: makeId('br'),
          label: '高价值礼物 (≥ ¥50)',
          condition: {
            mode: 'visual',
            combinator: 'and',
            rules: [{ id: makeId('pred'), field: 'gift.totalPrice', operator: 'gte', value: 50 }],
          },
          steps: [vipDanmaku, vipTts],
        },
      ]
      cond.elseSteps = [normalDanmaku]
      rule.steps = [cond]
      return rule
    },
  },
  {
    id: 'guard-welcome-and-pm-code',
    title: '上舰感谢全套（弹幕 + 私信发码 + 无码告警）',
    category: '大航海与 SC',
    description: '有人上舰时发感谢弹幕，按库存判断自动私信发放礼品码，若码库耗尽则改发兜底私信并通知主播。',
    badges: ['多步骤', '条件分支', '礼品码'],
    build: () => {
      const rule = createDefaultRule(TriggerType.GUARD)
      rule.name = '上舰感谢与私信发码'
      rule.description = '弹幕致谢 + 私信发码，无码时自动兜底并提醒补码'
      rule.triggerConfig.consumeGiftCode = true
      rule.triggerConfig.giftCodeLowStockThreshold = 3

      const danmaku = createActionStep(ActionType.SEND_DANMAKU, TriggerType.GUARD)
      danmaku.template = '欢迎 {{user.name}} 登船成为{{guard.levelName}}！谢谢支持！'

      const pmWithCode = createActionStep(ActionType.SEND_PRIVATE_MSG, TriggerType.GUARD)
      pmWithCode.template = '感谢 {{user.name}} 开通{{guard.levelName}}！这是你的专属礼品码：{{guard.giftCode}}'

      const pmFallback = createActionStep(ActionType.SEND_PRIVATE_MSG, TriggerType.GUARD)
      pmFallback.template = '感谢 {{user.name}} 开通{{guard.levelName}}！礼品码补货中，主播下播后第一时间私信补发给你~'

      const alertHost = createActionStep(ActionType.SEND_NOTIFICATION, TriggerType.GUARD)
      alertHost.config.notificationTitle = '上舰礼品码已耗尽'
      alertHost.config.notificationToastLevel = 'error'
      alertHost.config.notificationSoundPreset = 'alert'
      alertHost.template = '{{user.name}} 开通了{{guard.levelName}}，但对应等级礼品码库存为 0，已发送兜底私信。'

      const cond = createConditionStep('guard.hasGiftCode')
      cond.label = '检查礼品码库存'
      cond.branches = [
        {
          id: makeId('br'),
          label: '有可用礼品码',
          condition: {
            mode: 'visual',
            combinator: 'and',
            rules: [{ id: makeId('pred'), field: 'guard.hasGiftCode', operator: 'is_true' }],
          },
          steps: [pmWithCode],
        },
      ]
      cond.elseSteps = [pmFallback, alertHost]

      rule.steps = [danmaku, cond]
      return rule
    },
  },
  {
    id: 'sc-highlight-combo',
    title: '高额 SC 浮窗 + 播报 + 高光切片',
    category: '大航海与 SC',
    description: '收到 ¥50 以上 SC 时推送 OBS 浮窗通知、TTS 朗读留言，并自动保存直播流高光回溯切片。',
    badges: ['多步骤', 'OBS浮窗', '切片'],
    build: () => {
      const rule = createDefaultRule(TriggerType.SUPER_CHAT)
      rule.name = '高额 SC 全套联动'
      rule.triggerConfig.scFilterMode = 'price'
      rule.triggerConfig.scMinPrice = 50

      const obsNotify = createActionStep(ActionType.OBS_NOTIFY, TriggerType.SUPER_CHAT)
      obsNotify.config.obsNotifyTitle = '收到 ¥{{sc.price}} SC'
      obsNotify.template = '{{user.name}}：{{sc.message}}'

      const tts = createActionStep(ActionType.SPEAK_TTS, TriggerType.SUPER_CHAT)
      tts.template = '感谢 {{user.name}} 的 {{sc.price}} 元醒目留言：{{sc.message}}'

      const clip = createActionStep(ActionType.SAVE_STREAM_CLIP, TriggerType.SUPER_CHAT)
      clip.config.clipDurationSeconds = 45
      clip.config.clipLabel = 'SC高光'

      rule.steps = [obsNotify, tts, clip]
      return rule
    },
  },
  {
    id: 'danmaku-random-gacha',
    title: '弹幕抽签整活（权重随机 + 5秒自动还原）',
    category: '整活特效',
    description: '观众发送「抽签」时按权重随机触发不同回复或 VTS 染色，特效 5 秒后自动还原。',
    badges: ['随机分支', '自动还原', '单人冷却'],
    build: () => {
      const rule = createDefaultRule(TriggerType.DANMAKU)
      rule.name = '弹幕幸运抽签'
      rule.triggerConfig.keywords = ['抽签', '!抽签']
      rule.triggerConfig.keywordMatchType = KeywordMatchType.Full
      rule.policy.cooldownMode = 'user'
      rule.policy.cooldownSeconds = 30

      const rand = createRandomStep()
      rand.label = '抽取签运'

      const r1 = createRandomBranch('大吉 (20%)', 20)
      const d1 = createActionStep(ActionType.SEND_DANMAKU, TriggerType.DANMAKU)
      d1.template = '@{{user.name}} 抽到了【大吉】！今天欧气满满~'
      const tint = createActionStep(ActionType.VTS_COLOR_TINT, TriggerType.DANMAKU)
      tint.config.vtsTintRainbow = true
      tint.autoRevertSeconds = 5
      r1.steps = [d1, tint]

      const r2 = createRandomBranch('中吉 (50%)', 50)
      const d2 = createActionStep(ActionType.SEND_DANMAKU, TriggerType.DANMAKU)
      d2.template = '@{{user.name}} 抽到了【中吉】，稳步前进的一天！'
      r2.steps = [d2]

      const r3 = createRandomBranch('小凶 (30%)', 30)
      const d3 = createActionStep(ActionType.SEND_DANMAKU, TriggerType.DANMAKU)
      d3.template = '@{{user.name}} 抽到了【小凶】，记得多喝热水~'
      r3.steps = [d3]

      rand.branches = [r1, r2, r3]
      rule.steps = [rand]
      return rule
    },
  },
  {
    id: 'danmaku-command-prefix',
    title: '弹幕指令前缀（提取参数回复）',
    category: '直播互动',
    description: '观众发送「!问 <内容>」时自动提取指令参数并回复，展示指令解析与单人冷却。',
    badges: ['指令前缀', '参数变量'],
    build: () => {
      const rule = createDefaultRule(TriggerType.DANMAKU)
      rule.name = '弹幕快捷指令'
      rule.triggerConfig.keywords = ['!群', '!歌单', '!直播间']
      rule.triggerConfig.keywordMatchType = KeywordMatchType.Prefix
      rule.policy.cooldownMode = 'user'
      rule.policy.cooldownSeconds = 15

      const reply = createActionStep(ActionType.SEND_DANMAKU, TriggerType.DANMAKU)
      reply.template = '@{{user.name}} 收到指令 {{cmd.name}}，相关链接请查看直播间简介~'
      rule.steps = [reply]
      return rule
    },
  },
  {
    id: 'enter-welcome-guard-branch',
    title: '入场欢迎（大航海专属 + 合并防刷屏）',
    category: '直播互动',
    description: '仅欢迎大航海或粉丝牌 ≥ 10 级观众，按身份走不同欢迎文案并防重复。',
    badges: ['条件分支', '防重复'],
    build: () => {
      const rule = createDefaultRule(TriggerType.ENTER)
      rule.name = '老粉与大航海入场欢迎'
      rule.triggerConfig.filterMode = 'medal'
      rule.triggerConfig.enterMedalMinLevel = 10
      rule.policy.preventRepeat = true
      rule.policy.cooldownMode = 'rule'
      rule.policy.cooldownSeconds = 5

      const cond = createConditionStep('user.guardLevel')
      const guardMsg = createActionStep(ActionType.SEND_DANMAKU, TriggerType.ENTER)
      guardMsg.template = '欢迎大航海老板 {{user.name}} 回家~'
      const medalMsg = createActionStep(ActionType.SEND_DANMAKU, TriggerType.ENTER)
      medalMsg.template = '欢迎 {{user.name}} 来到直播间！'

      cond.branches = [
        {
          id: makeId('br'),
          label: '大航海成员',
          condition: {
            mode: 'visual',
            combinator: 'and',
            rules: [{ id: makeId('pred'), field: 'user.guardLevel', operator: 'gt', value: 0 }],
          },
          steps: [guardMsg],
        },
      ]
      cond.elseSteps = [medalMsg]
      rule.steps = [cond]
      return rule
    },
  },
  {
    id: 'live-start-announce',
    title: '开播自动发动态 + 延迟发公告',
    category: '开播运维',
    description: '开播瞬间自动发布置顶动态，等待 15 秒后在直播间发送开播欢迎公告。',
    badges: ['开播触发', '发动态', '等待'],
    build: () => {
      const rule = createDefaultRule(TriggerType.LIVE_START)
      rule.name = '开播自动宣传'
      const pub = createActionStep(ActionType.PUBLISH_DYNAMIC, TriggerType.LIVE_START)
      pub.config.dynamicPinOnPublish = true
      pub.config.dynamicRecordAsLivePost = true
      pub.template = '开播啦！今晚直播主题：{{live.title}}，快来直播间玩~'

      const wait = createWaitStep(15)

      const danmaku = createActionStep(ActionType.SEND_DANMAKU, TriggerType.LIVE_START)
      danmaku.template = '直播正式开始啦！欢迎大家来到直播间~'

      rule.steps = [pub, wait, danmaku]
      return rule
    },
  },
  {
    id: 'live-end-cleanup',
    title: '下播自动清理开播动态 + 通知提醒',
    category: '开播运维',
    description: '下播后自动删除本次开播发布的动态并弹出桌面提示。',
    badges: ['下播触发', '删动态'],
    build: () => {
      const rule = createDefaultRule(TriggerType.LIVE_END)
      rule.name = '下播清理开播动态'
      const del = createActionStep(ActionType.DELETE_LIVE_DYNAMIC, TriggerType.LIVE_END)
      const notify = createActionStep(ActionType.SEND_NOTIFICATION, TriggerType.LIVE_END)
      notify.config.notificationTitle = '下播收尾完成'
      notify.template = '已自动清理本次开播动态，辛苦啦！'
      rule.steps = [del, notify]
      return rule
    },
  },
  {
    id: 'checkin-early-bird',
    title: '签到成功回复（开播 30 分钟早鸟分支）',
    category: '直播互动',
    description: '开播 30 分钟内签到走早鸟专属文案，其余时间走常规签到回复。',
    badges: ['签到', '条件分支'],
    build: () => {
      const rule = createDefaultRule(TriggerType.CHECK_IN_SUCCESS)
      rule.name = '签到回复（含早鸟分支）'
      const cond = createConditionStep('live.elapsedMinutes')
      const earlyMsg = createActionStep(ActionType.SEND_DANMAKU, TriggerType.CHECK_IN_SUCCESS)
      earlyMsg.template = '恭喜 {{user.name}} 完成早鸟签到！获得 {{checkin.points}} 积分，连签 {{checkin.consecutiveDays}} 天！'
      const normalMsg = createActionStep(ActionType.SEND_DANMAKU, TriggerType.CHECK_IN_SUCCESS)
      normalMsg.template = '@{{user.name}} 签到成功，获得 {{checkin.points}} 积分，连签 {{checkin.consecutiveDays}} 天'

      cond.branches = [
        {
          id: makeId('br'),
          label: '开播 30 分钟内早鸟',
          condition: {
            mode: 'visual',
            combinator: 'and',
            rules: [
              { id: makeId('pred'), field: 'live.isLive', operator: 'is_true' },
              { id: makeId('pred'), field: 'live.elapsedMinutes', operator: 'lte', value: 30 },
            ],
          },
          steps: [earlyMsg],
        },
      ]
      cond.elseSteps = [normalMsg]
      rule.steps = [cond]
      return rule
    },
  },
]

export const PRESET_CATEGORIES: Array<{ id: AutoActionPreset['category']; label: string }> = [
  { id: '直播互动', label: '直播互动' },
  { id: '大航海与 SC', label: '大航海与 SC' },
  { id: '整活特效', label: '整活特效' },
  { id: '开播运维', label: '开播运维' },
]

export function instantiatePreset(presetId: string): AutoActionRule | null {
  const preset = AUTO_ACTION_PRESETS.find((p) => p.id === presetId)
  return preset ? preset.build() : null
}
