import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { describe, expect, it } from 'vitest'

import { createSpeechFilter, renderEventSpeech } from './speechRules'
import { DEFAULT_SPEECH_SETTINGS, migrateSpeechSettings } from './speechSettings'

const event: DanmakuEventModel = {
  id: 'fixture',
  kind: 'danmaku',
  roomId: 1,
  timestamp: 0,
  uid: 42,
  uname: 'Alice',
  guardLevel: 0,
  fansMedalLevel: 12,
  msg: 'B站 [doge] {name}',
}

describe('speech rules', () => {
  it('restores legacy engine preferences and keeps each hosted voice independent', () => {
    const settings = migrateSpeechSettings(
      {
        voiceType: 'grok-tts',
        provider: 'local',
        providers: {
          azure: { azureVoice: 'ja-JP-Test', azureLanguage: 'ja-JP' },
          'grok-tts': { voice: 'rex', language: 'en' },
          'qwen-tts': { voice: 'longxiaochun' },
        },
      },
      true,
    )
    expect(settings).toMatchObject({
      provider: 'grok-tts',
      hostedVoices: {
        azure: { voice: 'ja-JP-Test', language: 'ja-JP' },
        'grok-tts': { voice: 'rex', language: 'en' },
        'qwen-tts': { voice: 'longxiaochun' },
      },
    })
    expect(migrateSpeechSettings(settings).hostedVoices).toEqual(settings.hostedVoices)
    expect(
      migrateSpeechSettings(
        {
          provider: 'api',
          providers: { api: { voiceAPI: '127.0.0.1/speak?t={{text}}', useAPIDirectly: true } },
        },
        true,
      ),
    ).toMatchObject({ provider: 'custom-api', customApiUrl: 'http://127.0.0.1/speak?t={{text}}' })
  })

  it('restores Vue OpenAI settings and preserves them when reloading', () => {
    const openai = {
      baseUrl: 'https://speech.example/v1',
      apiKey: 'fixture-key',
      model: 'fixture-model',
      voice: 'custom-voice',
      format: 'pcm' as const,
    }
    const saved = migrateSpeechSettings({ voiceType: 'openai', providers: { openai } }, true)
    expect(saved).toMatchObject({ provider: 'openai', openai })
    expect(migrateSpeechSettings(saved)).toMatchObject({ provider: 'openai', openai })
  })

  it('migrates follow templates and treats follow and room entry independently', () => {
    const filter = createSpeechFilter()
    const policy = migrateSpeechSettings(
      {
        followTemplate: '欢迎 {uname} 关注',
        enabledEvents: { follow: true, enter: false },
        notificationSound: { events: ['follow'] },
      },
      true,
    )
    expect(policy.notificationSound.events).toEqual(['follow'])
    expect(filter.check({ ...event, kind: 'enter' }, policy)).toMatchObject({
      reason: '事件已关闭',
    })
    expect(filter.check({ ...event, kind: 'follow' }, policy)).toMatchObject({
      type: 'follow',
      text: '欢迎 Alice 关注',
    })
    expect(
      migrateSpeechSettings({ readFollow: false, enabledEvents: { follow: true } }).enabledEvents
        .follow,
    ).toBe(false)
  })

  it('selects conditional rules first and expands placeholders in one pass', () => {
    const result = renderEventSpeech(
      event,
      [
        { template: '普通 {msg}', conditions: [] },
        {
          template: '{uname} {message}',
          conditions: [{ field: 'fans_medal_level', op: '>=', value: 10 }],
        },
      ],
      {
        ...DEFAULT_SPEECH_SETTINGS,
        textReplacements: [{ pattern: 'B站', replacement: '哔哩哔哩', isRegex: false }],
      },
    )
    expect(result).toBe('Alice 哔哩哔哩 {name}')
  })

  it('filters by user, word, rate limit and duplicate text without blocking paid events', () => {
    const filter = createSpeechFilter()
    const cfg = { ...DEFAULT_SPEECH_SETTINGS, antiSpamInterval: 2 }
    expect(filter.check(event, { ...cfg, blacklistUsers: ['alice'] }, 0)).toMatchObject({
      reason: '用户黑名单',
    })
    expect(filter.check(event, { ...cfg, blacklistKeywords: ['b站'] }, 0)).toMatchObject({
      reason: '关键词黑名单',
    })
    expect(filter.check(event, cfg, 0)).toMatchObject({ type: 'message' })
    expect(filter.check(event, cfg, 1000)).toMatchObject({ reason: '防刷屏间隔' })
    expect(filter.check(event, cfg, 3000)).toMatchObject({ reason: '重复内容' })
    expect(filter.check({ ...event, kind: 'sc', price: 30 }, cfg, 1000)).toMatchObject({
      type: 'sc',
    })
  })

  it('applies the level-one fans club exception only to single OpenLive gifts', () => {
    const filter = createSpeechFilter()
    const gift = {
      ...event,
      kind: 'gift',
      giftName: '粉丝团灯牌',
      price: 2,
      fansMedalLevel: 1,
      num: 1,
    } as const
    const openGift = { ...gift, raw: { cmd: 'LIVE_OPEN_PLATFORM_SEND_GIFT' } }
    const policy = DEFAULT_SPEECH_SETTINGS
    expect(filter.check(gift, policy)).toMatchObject({ type: 'gift' })
    expect(filter.check({ ...gift, fansMedalLevel: undefined }, policy)).toMatchObject({
      type: 'gift',
    })
    expect(filter.check(openGift, policy)).toMatchObject({ type: 'joinFansClub' })
    expect(filter.check({ ...openGift, num: 2 }, policy)).toMatchObject({ type: 'gift' })
  })

  it('migrates both flat React and Vue template settings', () => {
    expect(
      migrateSpeechSettings({
        readSc: false,
        danmakuTemplate: '{uname} {msg}',
        blockWords: ['旧词'],
      }),
    ).toMatchObject({
      enabledEvents: { sc: false },
      templates: { message: { rules: [{ template: '{uname} {msg}' }] } },
      blacklistKeywords: ['旧词'],
    })
    const templates = {
      gift: {
        rules: [{ template: '{gift_name}', conditions: [{ field: 'price', op: '>=', value: 10 }] }],
      },
    } as const
    expect(
      migrateSpeechSettings(
        {
          templates: structuredClone(
            templates,
          ) as unknown as typeof DEFAULT_SPEECH_SETTINGS.templates,
          blacklistUsers: ['旧用户'],
        },
        true,
      ),
    ).toMatchObject({ templates, blacklistUsers: ['旧用户'], minGiftPrice: 0, combineGiftDelay: 2 })
    expect(migrateSpeechSettings({ combineGiftDelay: 0 }, true).combineGiftDelay).toBe(0)
    expect(
      migrateSpeechSettings(
        {
          notificationSound: {
            enabled: true,
            events: ['sc', 'follow', 'unknown-event'],
            volume: 0.4,
          },
        },
        true,
      ).notificationSound,
    ).toEqual({ enabled: true, events: ['sc', 'follow'], volume: 0.4 })
  })
})
