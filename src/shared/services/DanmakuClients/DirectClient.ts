import type { LiveEventMap } from '@laplace.live/ws/browser'
import { createDanmakuSocket } from '@vtsuru/danmaku'

import { EventDataTypes, GuardLevel } from '@/api/generated/model'
import { AVATAR_URL } from '@/shared/config'
import { updateOfficialStats } from '@/shared/services/officialLiveStats'
import { GuidUtils } from '@/shared/utils'
import { getUserErrorMessage } from '@/shared/utils/userError'

import { parseMysteryBoxSource, type MysteryBoxPayloadFields } from './DanmakuEventEmitter'
import BaseDanmakuClient from './BaseDanmakuClient'
import { decodeInteractWord } from './interactWord'
import type { InteractionData } from './interactWord'
import { decodeSendGiftV2 } from './sendGiftV2'

export interface DirectClientAuthInfo {
  token: string
  roomId: number
  tokenUserId: number
  buvid: string
  addresses?: string[]
  refreshAuth?: () => Promise<Omit<DirectClientAuthInfo, 'refreshAuth'> | null>
}

function httpsAvatar(face: string | null | undefined, uid: number): string {
  return face?.replace('http://', 'https://') || `${AVATAR_URL}${uid}`
}

type DirectCommand<T extends keyof LiveEventMap> = LiveEventMap[T] extends { data: infer TCommand } ? TCommand : never
/**
 * 直播间弹幕客户端, 只能在vtsuru.client环境使用
 *
 */
export default class DirectClient extends BaseDanmakuClient {
  public serverUrl: string = 'wss://broadcastlv.chat.bilibili.com/sub'

  constructor(auth: DirectClientAuthInfo) {
    super()
    this.authInfo = auth
  }

  public type = 'direct' as const

  public readonly authInfo: DirectClientAuthInfo

  protected async initClient(signal: AbortSignal): Promise<{ success: boolean; message: string }> {
    const addresses = this.authInfo.addresses?.length ? this.authInfo.addresses : [this.serverUrl]
    let result = { success: false, message: '弹幕客户端启动已取消' }
    for (const address of addresses) {
      if (signal.aborted) break
      this.serverUrl = address
      try {
        result = await this.connectNode(address, signal)
      } catch (error) {
        result = { success: false, message: getUserErrorMessage(error, '直连弹幕服务器失败') }
      }
      if (result.success) break
    }
    return result
  }

  private connectNode(address: string, signal: AbortSignal) {
      const chatClient = createDanmakuSocket({
        type: 'direct',
        roomId: this.authInfo.roomId,
        token: this.authInfo.token,
        buvid: this.authInfo.buvid,
        uid: this.authInfo.tokenUserId,
        address,
      })

      chatClient.addEventListener('live', () => {
        console.log(`[direct] 已连接房间: ${this.authInfo.roomId}`)
      })
      chatClient.addEventListener('DANMU_MSG', ({ data }) => this.onDanmaku(data))
      chatClient.addEventListener('SEND_GIFT', ({ data }) => this.onGift(data))
      chatClient.addEventListener('SEND_GIFT_V2', ({ data }) => this.onGiftV2(data))
      chatClient.addEventListener('GUARD_BUY', ({ data }) => this.onGuard(data))
      chatClient.addEventListener('SUPER_CHAT_MESSAGE', ({ data }) => this.onSC(data))
      chatClient.addEventListener('SUPER_CHAT_MESSAGE_DELETE', ({ data }) => this.onScDel(data))
      chatClient.addEventListener('INTERACT_WORD', ({ data }) => this.onEnter(data))
      chatClient.addEventListener('INTERACT_WORD_V2', ({ data }) =>
        this.emitInteraction(decodeInteractWord(data.data.pb), data),
      )
      chatClient.addEventListener('LIKE_INFO_V3_CLICK', ({ data }) => this.onLike(data))
      chatClient.addEventListener('LIKE_INFO_V3_UPDATE', ({ data }) => this.onLikeUpdate(data))
      chatClient.addEventListener('ONLINE_RANK_COUNT', ({ data }) => this.onOnlineRankCount(data))
      chatClient.addEventListener('WATCHED_CHANGE', ({ data }) => this.onWatchedChange(data))
      chatClient.addEventListener('heartbeat', ({ data }) => this.onHeartbeat(data))

      return super.initClientInner(chatClient, signal)
  }

  public onDanmaku(command: DirectCommand<'DANMU_MSG'>): void {
    const info = command.info
    const uid = info[2][0]
    const user = info[0][15].user
    const emote = info[0][13]
    this.emitParsedEvent(
      'danmaku',
      info,
      {
        type: EventDataTypes.Message,
        uname: info[2][1] || user?.base?.name || '',
        uid,
        msg: info[1],
        price: 0,
        num: 1,
        time: Date.now(),
        guard_level: info[7],
        fans_medal_level: user?.medal?.level ?? 0,
        fans_medal_name: user?.medal?.name ?? '',
        fans_medal_wearing_status: user?.medal?.is_light === 1,
        emoji: typeof emote === 'object' ? emote.url.replace('http://', 'https://') : '',
        uface: httpsAvatar(user?.base?.face, uid),
        open_id: '',
        ouid: GuidUtils.numToGuid(uid),
      },
      command,
    )
  }

  public onGift(command: DirectCommand<'SEND_GIFT'>): void {
    const data = command.data as DirectCommand<'SEND_GIFT'>['data'] & MysteryBoxPayloadFields
    const uinfoMedal = data.sender_uinfo?.medal
    const medalInfo = data.medal_info || undefined
    const isCurrentRoomMedal =
      !data.receive_user_info?.uid || !medalInfo?.target_id || medalInfo.target_id === data.receive_user_info.uid
    const medalLevel = uinfoMedal?.level ?? (isCurrentRoomMedal ? medalInfo?.medal_level : 0) ?? 0
    const medalName = uinfoMedal?.name ?? (isCurrentRoomMedal ? medalInfo?.medal_name : '') ?? ''
    const medalWearing = uinfoMedal
      ? uinfoMedal.is_light === 1
      : isCurrentRoomMedal && medalInfo !== undefined && (medalInfo.medal_level > 0 || medalInfo.medal_name !== '')
    const { mysteryBoxName, mysteryBoxPrice } = parseMysteryBoxSource(data)
    this.emitGift(
      {
        uid: data.uid,
        uname: data.uname,
        face: data.face,
        guardLevel: data.guard_level,
        medalLevel,
        medalName,
        medalWearing,
        giftName: data.giftName,
        giftNum: data.num,
        price: data.total_coin / 1000,
        time: data.timestamp ? data.timestamp * 1000 : Date.now(),
        mysteryBoxName,
        mysteryBoxPrice,
      },
      data,
      command,
    )
  }

  public onGiftV2(command: DirectCommand<'SEND_GIFT_V2'>): void {
    const data = decodeSendGiftV2(command.data.pb)
    for (const gift of data.gifts) {
      this.emitGift(
        {
          uid: data.uid,
          uname: data.uname,
          face: data.face,
          guardLevel: data.guardLevel,
          medalLevel: data.medal?.level ?? 0,
          medalName: data.medal?.name ?? '',
          medalWearing: data.medal ? (data.medal.isLight ?? data.medal.name !== '') : false,
          giftName: gift.name,
          giftNum: gift.num,
          price: (gift.price * gift.num) / 1000,
          time: gift.timestamp ? gift.timestamp * 1000 : Date.now(),
          mysteryBoxName: data.mysteryBox?.name,
          mysteryBoxPrice: data.mysteryBox ? data.mysteryBox.price / 1000 : undefined,
        },
        gift,
        command,
      )
    }
  }

  private emitGift(data: DirectGiftData, rawData: unknown, command: unknown): void {
    this.emitParsedEvent(
      'gift',
      rawData,
      {
        type: EventDataTypes.Gift,
        uname: data.uname,
        uid: data.uid,
        msg: data.giftName,
        price: data.price,
        num: data.giftNum,
        time: data.time,
        guard_level: data.guardLevel,
        fans_medal_level: data.medalLevel,
        fans_medal_name: data.medalName,
        fans_medal_wearing_status: data.medalWearing,
        uface: httpsAvatar(data.face, data.uid),
        open_id: '',
        ouid: GuidUtils.numToGuid(data.uid),
        mystery_box_name: data.mysteryBoxName,
        mystery_box_price: data.mysteryBoxPrice,
      },
      command,
    )
  }

  public onSC(command: DirectCommand<'SUPER_CHAT_MESSAGE'>): void {
    const data = command.data
    this.emitParsedEvent(
      'sc',
      data,
      {
        id: data.id,
        type: EventDataTypes.SC,
        uname: data.user_info.uname,
        uid: data.uid,
        msg: data.message,
        price: data.price,
        num: 1,
        time: Date.now(),
        guard_level: data.user_info.guard_level,
        fans_medal_level: data.medal_info?.medal_level ?? 0,
        fans_medal_name: data.medal_info?.medal_name ?? '',
        fans_medal_wearing_status: data.medal_info !== null && data.medal_info !== undefined,
        uface: httpsAvatar(data.user_info?.face, data.uid),
        open_id: '',
        ouid: GuidUtils.numToGuid(data.uid),
      },
      command,
    )
  }

  public onGuard(command: any): void {
    const data = command.data
    this.emitParsedEvent(
      'guard',
      data,
      {
        type: EventDataTypes.Guard,
        uname: data.username,
        uid: data.uid,
        msg: data.gift_name,
        price: data.price / 1000,
        num: data.num,
        time: Date.now(),
        guard_level: data.guard_level,
        fans_medal_level: 0,
        fans_medal_name: '',
        fans_medal_wearing_status: false,
        uface: AVATAR_URL + data.uid,
        open_id: '',
        ouid: GuidUtils.numToGuid(data.uid),
      },
      command,
    )
  }

  public onEnter(command: DirectCommand<'INTERACT_WORD'>): void {
    const data = command.data
    this.emitInteraction(
      {
        uid: data.uid,
        uname: data.uname || data.uinfo?.base?.name || '',
        msgType: data.msg_type,
        timestamp: data.timestamp,
        privilegeType: data.privilege_type,
        fansMedal: data.fans_medal
          ? {
              medalLevel: data.fans_medal.medal_level,
              medalName: data.fans_medal.medal_name,
              isLighted: data.fans_medal.is_lighted,
            }
          : undefined,
        avatar: data.uinfo?.base?.face,
      },
      command,
    )
  }

  private emitInteraction(data: InteractionData, command: unknown): void {
    const event =
      data.msgType === 1
        ? { name: 'enter' as const, type: EventDataTypes.Enter, msg: '' }
        : data.msgType === 2 || data.msgType === 4 || data.msgType === 5
          ? { name: 'follow' as const, type: EventDataTypes.Follow, msg: '关注了主播' }
          : undefined
    if (!event) return

    const model = {
      type: event.type,
      uname: data.uname,
      uid: data.uid,
      msg: event.msg,
      price: 0,
      num: 1,
      time: data.timestamp ? data.timestamp * 1000 : Date.now(),
      guard_level: data.privilegeType || GuardLevel.None,
      fans_medal_level: data.fansMedal?.medalLevel || 0,
      fans_medal_name: data.fansMedal?.medalName || '',
      fans_medal_wearing_status: data.fansMedal?.isLighted === 1,
      uface: data.avatar?.replace('http://', 'https://') || `${AVATAR_URL}${data.uid}`,
      open_id: '',
      ouid: GuidUtils.numToGuid(data.uid),
    }

    this.emitParsedEvent(event.name, data, model, command)
  }

  public onLike(command: DirectCommand<'LIKE_INFO_V3_CLICK'>): void {
    const data = command.data
    this.emitParsedEvent(
      'like',
      data,
      {
        type: EventDataTypes.Like,
        uname: data.uname || data.uinfo?.base?.name || '',
        uid: data.uid,
        msg: '为直播间点赞',
        price: 0,
        num: 1,
        time: Date.now(),
        guard_level: data.uinfo?.guard?.level ?? 0,
        fans_medal_level: data.fans_medal?.medal_level ?? 0,
        fans_medal_name: data.fans_medal?.medal_name ?? '',
        fans_medal_wearing_status: data.fans_medal?.is_lighted === 1,
        uface: httpsAvatar(data.uinfo?.base?.face, data.uid),
        open_id: '',
        ouid: GuidUtils.numToGuid(data.uid),
      },
      command,
    )
  }

  public onLikeUpdate(command: DirectCommand<'LIKE_INFO_V3_UPDATE'>): void {
    if (typeof command.data?.click_count === 'number') {
      updateOfficialStats({ totalLikes: command.data.click_count })
    }
  }

  public onOnlineRankCount(command: DirectCommand<'ONLINE_RANK_COUNT'>): void {
    const count = command.data.online_count ?? command.data.count
    const countText = command.data.online_count_text ?? command.data.count_text
    updateOfficialStats({
      onlineRank: typeof count === 'number' ? count : null,
      onlineRankText: countText || null,
    })
  }

  public onWatchedChange(command: DirectCommand<'WATCHED_CHANGE'>): void {
    if (typeof command.data?.num === 'number') {
      updateOfficialStats({
        watchedCount: command.data.num,
        watchedText: command.data.text_large || command.data.text_small || null,
      })
    }
  }

  public onHeartbeat(popularity: number): void {
    if (typeof popularity === 'number' && popularity > 0) {
      updateOfficialStats({ popularity })
    }
  }

  public onScDel(command: DirectCommand<'SUPER_CHAT_MESSAGE_DELETE'>): void {
    const data = command.data
    this.emitParsedEvent(
      'scDel',
      data,
      {
        type: EventDataTypes.SCDel,
        uname: '',
        uid: 0,
        msg: JSON.stringify(data.ids),
        price: 0,
        num: 1,
        time: Date.now(),
        guard_level: 0,
        fans_medal_level: 0,
        fans_medal_name: '',
        fans_medal_wearing_status: false,
        uface: '',
        open_id: '',
        ouid: '',
      },
      command,
    )
  }
}

interface DirectGiftData {
  uid: number
  uname: string
  face: string
  guardLevel: number
  medalLevel: number
  medalName: string
  medalWearing: boolean
  giftName: string
  giftNum: number
  price: number
  time: number
  mysteryBoxName?: string
  mysteryBoxPrice?: number
}
