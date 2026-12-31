<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import { isInBiliBlackList, useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import { EventDataTypes } from '@/api/generated/model'
import { getApiVtsuruBlivechatEmoticon } from '@/api/generated/vtsuru/vtsuru'
import { fetchRoomEmoticons } from '@/api/bili-extra'
import * as constants from '@/apps/obs/components/blivechat/constants'
import MessageRender from '@/apps/obs/components/blivechat/MessageRender.vue'
import { getRichContent } from '@/apps/obs/components/blivechat/richContent'
import * as pronunciation from '@/apps/obs/components/blivechat/utils/pronunciation'
import * as trie from '@/apps/obs/components/blivechat/utils/trie'
import { useDanmujiConfig } from '@/apps/obs/composables/useDanmujiConfig'
import { registerObsWidgetDebug } from '@/domains/obs-widgets/api'
import { useGoogleFont } from '@/shared/fonts/googleFonts'
import { type DanmujiConfig } from '@/shared/danmujiConfig'
import { buildDanmujiCss } from '@/shared/danmujiStyle'
import type { AuthInfo } from '@/shared/services/DanmakuClients/OpenLiveClient'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { GuidUtils } from '@/shared/utils'
import { getDeletedSuperChatIds } from '@/shared/utils/danmakuWindowEvents'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'

export type { DanmujiConfig }

const props = withDefaults(
  defineProps<{
    active?: boolean
    visible?: boolean
    preview?: boolean
    config?: DanmujiConfig
    customCss?: string
    openLiveAuth?: AuthInfo
  }>(),
  {
    active: true,
    visible: true,
    preview: false,
  },
)

const emit = defineEmits<{
  (e: 'ready'): void
}>()

const isOBS = computed(() => {
  return typeof window !== 'undefined' && window.obsstudio !== undefined
})

const accountInfo = useAccount()
const effectiveConfig = useDanmujiConfig(props)
useGoogleFont(computed(() => effectiveConfig.value.style.fontFamily || undefined))
const effectiveCss = computed(() => props.customCss ?? buildDanmujiCss(effectiveConfig.value.style))
const messageRender = ref<InstanceType<typeof MessageRender> | null>(null)
const danmakuClient = useDanmakuClient()
let client: Awaited<ReturnType<typeof danmakuClient.initOpenlive>> | null = null
let disposed = false
let messageSeq = 0
const pronunciationConverter = new pronunciation.PronunciationConverter()

function nextMessageId(prefix: string, uid?: number | string): string {
  messageSeq += 1
  return uid === undefined ? `${prefix}-${Date.now()}-${messageSeq}` : `${prefix}-${Date.now()}-${uid}-${messageSeq}`
}

watch(
  () => effectiveConfig.value.giftUsernamePronunciation,
  (dict) => {
    if (dict === pronunciation.DICT_PINYIN || dict === pronunciation.DICT_KANA) {
      void pronunciationConverter.loadDict(dict)
    }
  },
  { immediate: true },
)

const textEmoticons = ref<{ keyword: string; url: string }[]>([])

// 表情词典树计算
const emoticonsTrie = computed(() => {
  const res = new trie.Trie<{ keyword: string; url: string }>()
  for (const emoticons of [effectiveConfig.value.emoticons, textEmoticons.value]) {
    for (const emoticon of emoticons) {
      if (emoticon.keyword !== '' && emoticon.url !== '') {
        res.set(emoticon.keyword, emoticon)
      }
    }
  }
  return res
})

// 屏蔽关键词列表与词典树计算
const blockKeywordList = computed(() =>
  (effectiveConfig.value.blockKeywords || '')
    .split('\n')
    .map((k) => k.trim())
    .filter(Boolean)
    .toSorted((a, b) => b.length - a.length),
)

const blockKeywordsTrie = computed(() => {
  const res = new trie.Trie<boolean>()
  for (const keyword of blockKeywordList.value) {
    res.set(keyword, true)
  }
  return res
})

function sanitizeBlockedContent(content: string): string | null {
  if (!blockKeywordList.value.length) return content
  if (effectiveConfig.value.maskBlockedKeywords) {
    let masked = content
    for (const kw of blockKeywordList.value) {
      if (!kw) continue
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      masked = masked.replace(new RegExp(escaped, 'gi'), '*'.repeat(Math.min(6, Math.max(1, kw.length))))
    }
    return masked
  }
  for (let i = 0; i < content.length; i++) {
    const remainContent = content.substring(i)
    if (blockKeywordsTrie.value.lazyMatch(remainContent) !== null) {
      return null
    }
  }
  return content
}

// 屏蔽用户名单计算
const blockUsersSet = computed(() => {
  const text = effectiveConfig.value.blockUsers || ''
  const list = text
    .split('\n')
    .map((u) => u.trim())
    .filter(Boolean)
  return new Set(list)
})

/**
 * 设置自定义CSS
 */
function setCss(css: string) {
  messageRender.value?.setCss(css)
}

/**
 * 清空已显示与缓冲的消息
 */
function clearMessages() {
  messageRender.value?.clearMessages()
}

/**
 * 处理弹幕消息
 */
async function onAddText(event: EventModel, _command: unknown) {
  if (!effectiveConfig.value.showDanmaku || !filterTextMessage(event)) {
    return
  }

  const sanitizedMsg = sanitizeBlockedContent(event.msg)
  if (sanitizedMsg === null) return
  const effectiveEvent = sanitizedMsg === event.msg ? event : { ...event, msg: sanitizedMsg }

  const richContent = await getRichContent(effectiveEvent, emoticonsTrie.value)
  // 合并要放在异步调用后面，因为异步调用后可能有新的消息，会漏合并
  if (mergeSimilarText(effectiveEvent.msg)) {
    return
  }

  const message = {
    id: nextMessageId('msg', event.uid),
    type: constants.MESSAGE_TYPE_TEXT,
    avatarUrl: event.uface,
    time: new Date(),
    authorName: event.uname,
    authorType: getAuthorType(event.open_id, event.guard_level),
    content: effectiveEvent.msg,
    richContent,
    contentParts: richContent,
    privilegeType: event.guard_level,
    medalName: event.fans_medal_name ?? '',
    medalLevel: event.fans_medal_level ?? 0,
    medalWearing: Boolean(event.fans_medal_wearing_status),
    repeated: 1,
    translation: '',
  }
  messageRender.value?.addMessage(message)
}

/**
 * 处理礼物消息
 */
function onAddGift(event: EventModel, _command: unknown) {
  if (!effectiveConfig.value.showGift || !filterByAuthor(event)) {
    return
  }

  const price = (event.price * event.num) / 1000
  // 价格过滤
  if (price < (effectiveConfig.value.minGiftPrice ?? 0)) {
    return
  }

  // 尝试合并相似礼物
  if (mergeSimilarGift(event.uname, price, !event.price ? price : 0, event.msg, event.num)) {
    return
  }

  const message = {
    id: nextMessageId('gift', event.uid),
    type: constants.MESSAGE_TYPE_GIFT,
    avatarUrl: event.uface,
    time: new Date(),
    authorName: event.uname,
    authorNamePronunciation: getPronunciation(event.uname),
    price,
    giftName: event.msg,
    num: event.num,
  }
  messageRender.value?.addMessage(message)
}

/**
 * 处理舰长上舰消息
 */
function onAddMember(event: EventModel, _command: unknown) {
  if (!effectiveConfig.value.showGift || !filterNewMemberMessage(event)) {
    return
  }

  const message = {
    id: nextMessageId(String(event.type), event.uid),
    type: constants.MESSAGE_TYPE_MEMBER,
    avatarUrl: event.uface,
    time: new Date(),
    authorName: event.uname,
    authorNamePronunciation: getPronunciation(event.uname),
    privilegeType: event.guard_level,
    title: `新${constants.getShowGuardLevelText(event.guard_level) || '大航海'}`,
  }
  messageRender.value?.addMessage(message)
}

/**
 * 处理醒目留言消息
 */
function onAddSuperChat(event: EventModel, _command: unknown) {
  if (!effectiveConfig.value.showGift || !filterSuperChatMessage(event)) {
    return
  }

  if (event.price < (effectiveConfig.value.minGiftPrice ?? 0)) {
    return
  }

  const sanitized = sanitizeBlockedContent(event.msg.trim())
  if (sanitized === null) return

  const message = {
    id: event.id === undefined ? nextMessageId(String(event.type), event.uid) : String(event.id),
    type: constants.MESSAGE_TYPE_SUPER_CHAT,
    avatarUrl: event.uface,
    authorName: event.uname,
    authorNamePronunciation: getPronunciation(event.uname),
    price: event.price,
    time: new Date(),
    content: sanitized,
    translation: '',
  }
  messageRender.value?.addMessage(message)
}

/**
 * 处理SC撤回
 */
function onDelSuperChat(event: EventModel, _command: unknown) {
  const messageIdsToDelete = getDeletedSuperChatIds(event)
  if (messageIdsToDelete.size > 0) {
    console.log(`正在删除SC，ID: ${[...messageIdsToDelete].join(', ')}`)
    messageIdsToDelete.forEach((id) => messageRender.value?.deleteMessage(id))
  } else {
    console.warn('收到删除SC事件但无法确定要删除的消息ID', event)
  }
}

/**
 * 获取用户类型：0-普通用户，1-舰长，3-主播
 */
function getAuthorType(open_id: string, guard_level: number): number {
  const anchor = client?.authInfo?.anchor_info as { uid?: number; open_id?: string } | undefined
  if (anchor && (anchor.open_id === open_id || (anchor.uid != null && String(anchor.uid) === open_id))) {
    return 3 // 主播
  } else if (guard_level !== 0) {
    return 1 // 舰长
  } else {
    return 0 // 普通用户
  }
}

/**
 * 获取名称发音
 */
function getPronunciation(text: string): string {
  const dict = effectiveConfig.value.giftUsernamePronunciation
  if (!pronunciationConverter || (dict !== pronunciation.DICT_PINYIN && dict !== pronunciation.DICT_KANA)) {
    return ''
  }
  return pronunciationConverter.getPronunciation(text)
}

/**
 * 过滤SC消息
 */
function filterSuperChatMessage(data: EventModel): boolean {
  return filterByAuthor(data)
}

/**
 * 过滤新舰长消息
 */
function filterNewMemberMessage(data: EventModel): boolean {
  return filterByAuthor(data)
}

/** 本地屏蔽名单按用户名/UID；B 站黑名单按 OUId（缺 ouid 时由 uid/open_id 派生） */
function filterByAuthor(event: EventModel): boolean {
  if (event.uname && blockUsersSet.value.has(event.uname)) return false
  if (event.uid != null && blockUsersSet.value.has(String(event.uid))) return false
  const ouid = event.ouid || GuidUtils.toOuid(event.uid, event.open_id ?? '')
  return !isInBiliBlackList(ouid)
}

/**
 * 过滤弹幕消息
 */
function filterTextMessage(data: EventModel): boolean {
  // 舰长等级过滤
  if (effectiveConfig.value.blockLevel > 0 && data.guard_level < effectiveConfig.value.blockLevel) {
    return false
  }
  // 粉丝牌等级过滤
  else if (effectiveConfig.value.blockMedalLevel > 0 && data.fans_medal_level < effectiveConfig.value.blockMedalLevel) {
    return false
  }
  return filterByAuthor(data)
}

/**
 * 合并相似文本
 */
function mergeSimilarText(content: string): boolean {
  if (!effectiveConfig.value.mergeSimilarDanmaku || !messageRender.value) {
    return false
  }
  return messageRender.value.mergeSimilarText(content)
}

/**
 * 合并相似礼物
 */
function mergeSimilarGift(
  authorName: string,
  price: number,
  freePrice: number,
  giftName: string,
  num: number,
): boolean {
  if (!effectiveConfig.value.mergeGift || !messageRender.value) {
    return false
  }
  return messageRender.value.mergeSimilarGift(authorName, price, freePrice, giftName, num)
}

/**
 * 用于测试与仿真，手动触发消息添加
 * @param rawEventData 测试用的 EventModel 部分数据和可选的 data 负载
 */
async function testAddMessage(rawEventData: Partial<EventModel> & { type: EventDataTypes; data?: any }) {
  const event: EventModel = {
    type: rawEventData.type,
    uname: rawEventData.uname ?? '测试用户',
    uface: rawEventData.uface ?? '',
    uid: rawEventData.uid ?? 1000,
    open_id: rawEventData.open_id ?? 'test_open_id',
    msg: rawEventData.msg ?? '',
    time: rawEventData.time ?? Date.now() / 1000,
    num: rawEventData.num ?? 1,
    price: rawEventData.price ?? 0,
    guard_level: rawEventData.guard_level ?? 0,
    fans_medal_level: rawEventData.fans_medal_level ?? 0,
    fans_medal_name: rawEventData.fans_medal_name ?? '',
    fans_medal_wearing_status: rawEventData.fans_medal_wearing_status ?? false,
    emoji: rawEventData.emoji,
    ouid: rawEventData.ouid ?? '',
    ...(rawEventData.data ? { data: rawEventData.data } : {}),
  }

  switch (event.type) {
    case EventDataTypes.Message:
      await onAddText(event, null)
      break
    case EventDataTypes.Gift:
      onAddGift(event, null)
      break
    case EventDataTypes.Guard:
      onAddMember(event, null)
      break
    case EventDataTypes.SC:
      onAddSuperChat(event, null)
      break
    case EventDataTypes.SCDel:
      onDelSuperChat(event, null)
      break
    default:
      console.warn('Unsupported test event type:', event.type)
  }
}

/**
 * 添加系统通知消息
 */
function addSystemNotice(message: string) {
  if (!messageRender.value) return

  const systemContentParts = [
    {
      type: constants.CONTENT_TYPE_TEXT,
      text: message,
    },
  ]

  const systemMessage = {
    id: nextMessageId('system'),
    type: constants.MESSAGE_TYPE_TEXT,
    avatarUrl: '',
    time: new Date(),
    authorName: '系统通知',
    authorType: 2, // 使用特殊类型标识系统消息
    content: message,
    richContent: systemContentParts,
    contentParts: systemContentParts,
    privilegeType: 0,
    repeated: 1,
    translation: '',
    isSystem: true, // 添加标记以便在UI中特殊处理
  }

  messageRender.value.addMessage(systemMessage)
}

defineExpose({
  setCss,
  testAddMessage,
  pushTestEvent: testAddMessage,
  clearMessages,
})

onMounted(async () => {
  // 渲染器就绪通知
  nextTick(() => {
    emit('ready')
  })

  if (!props.preview) {
    unregisterWidgetDebug = registerObsWidgetDebug({
      module: 'danmuji',
      rootSelector: '[data-vtsuru-widget="danmuji"]',
      getMode: () => 'preset',
      getIsPreview: () => Boolean(typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('previewToken')),
      getCssIssues: () => [],
    })
  }

  // 加载通用静态表情包 + 房间专属表情包
  try {
    const result = await getApiVtsuruBlivechatEmoticon()
    if (result.code === 200 && Array.isArray(result.data)) {
      textEmoticons.value = result.data
    }
  } catch (error) {
    console.error('加载表情包失败:', error)
  }

  const roomId = Number(accountInfo.value?.biliRoomId || 0)
  if (roomId > 0) {
    void fetchRoomEmoticons(roomId)
      .then((res) => {
        if (!res?.room) return
        const extras = Object.entries(res.room).map(([keyword, url]) => ({ keyword, url }))
        if (extras.length > 0) {
          textEmoticons.value = [...textEmoticons.value, ...extras]
        }
      })
      .catch(() => {})
  }

  // 预览模式：不建立真实弹幕连接、不拉取远端配置、不发系统消息、不轮询
  if (props.preview || disposed) {
    return
  }

  // 真实弹幕客户端连接
  client = danmakuClient.connected ? danmakuClient : await danmakuClient.initOpenlive(props.openLiveAuth)
  if (disposed) return
  client.onEvent('danmaku', onAddText)
  client.onEvent('gift', onAddGift)
  client.onEvent('sc', onAddSuperChat)
  client.onEvent('guard', onAddMember)
  client.onEvent('scDel', onDelSuperChat)
  addSystemNotice('加载完成')
})

let unregisterWidgetDebug: (() => void) | null = null

onUnmounted(() => {
  disposed = true
  unregisterWidgetDebug?.()
  unregisterWidgetDebug = null
  if (client) {
    client.offEvent('danmaku', onAddText)
    client.offEvent('gift', onAddGift)
    client.offEvent('sc', onAddSuperChat)
    client.offEvent('guard', onAddMember)
    client.offEvent('scDel', onDelSuperChat)
  }
})
</script>

<template>
  <Alert
    v-if="!preview && isOBS && !$route?.query?.token"
    variant="destructive"
  >
    <AlertDescription>缺少访问凭证，请重新从控制台复制 OBS 源链接</AlertDescription>
  </Alert>
  <div
    v-else
    class="size-full"
    data-vtsuru-widget="danmuji"
    data-vtsuru-part="root"
  >
    <MessageRender
      ref="messageRender"
      :custom-css="effectiveCss"
      :max-number="effectiveConfig.maxNumber"
      :appearance="effectiveConfig.style"
      :show-gift-name="effectiveConfig.showGiftName"
      :preview="preview"
      style="height: 100%; width: 100%"
    />
  </div>
</template>
