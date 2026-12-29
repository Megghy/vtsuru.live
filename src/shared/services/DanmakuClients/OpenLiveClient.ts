import { createDanmakuSocket } from '@vtsuru/danmaku'
import { clearTimeout, setTimeout } from 'worker-timers'

import type { AppStartData } from '@/api/generated/model'
import { EventDataTypes } from '@/api/generated/model'
import {
  getApiOpenLiveHeartbeatInternal,
  postApiOpenLiveHeartbeat,
  postApiOpenLiveStart,
} from '@/api/generated/open-live/open-live'
import { GuidUtils } from '@/shared/utils'
import { getUserErrorMessage } from '@/shared/utils/userError'

import BaseDanmakuClient from './BaseDanmakuClient'
import { parseMysteryBoxSource, type MysteryBoxPayloadFields } from './DanmakuEventEmitter'

const OPEN_LIVE_HEARTBEAT_INTERVAL_MS = 15_000
const OPEN_LIVE_HEARTBEAT_RETRY_MS = 3_000

export default class OpenLiveClient extends BaseDanmakuClient {
  public serverUrl: string = ''
  constructor(auth?: AuthInfo) {
    super()
    this.authInfo = auth
  }

  public type = 'openlive' as const

  private heartbeatTimer: ReturnType<typeof setTimeout> | undefined
  private heartbeatController: AbortController | undefined
  private heartbeatGeneration = 0
  private consecutiveHeartbeatFailures = 0

  public authInfo: AuthInfo | undefined
  public roomAuthInfo: AppStartData | undefined

  public async Start(): Promise<{ success: boolean; message: string }> {
    const wasConnected = this.state === 'connected'
    const result = await super.Start()
    if (result.success && !wasConnected && this.state === 'connected') {
      this.startHeartbeat()
    } else if (!result.success && this.state === 'disconnected') {
      this.roomAuthInfo = undefined
    }
    return result
  }

  public Stop() {
    this.stopHeartbeat()
    super.Stop()
    this.roomAuthInfo = undefined
  }

  protected async initClient(signal: AbortSignal): Promise<{ success: boolean; message: string }> {
    const auth = await this.getAuthInfo(signal)
    if (signal.aborted) return { success: false, message: '弹幕客户端启动已取消' }

    if (!auth.data) return { success: false, message: auth.message }
    const { anchor_info, websocket_info } = auth.data
    const authBody = JSON.parse(websocket_info.auth_body) as Record<string, unknown>
    let result = { success: false, message: '没有可用的 WebSocket 节点' }
    for (const address of new Set(websocket_info.wss_link)) {
      if (signal.aborted) break
      if (!/^wss:\/\/[^/\s]+/i.test(address)) continue
      this.serverUrl = address
      try {
        result = await this.connectNode(address, anchor_info.room_id, authBody, signal)
      } catch (error) {
        result = { success: false, message: error instanceof Error ? error.message : String(error) }
      }
      if (result.success) {
        this.roomAuthInfo = auth.data
        return result
      }
    }
    return result
  }

  private connectNode(address: string, roomId: number, authBody: Record<string, unknown>, signal: AbortSignal) {
      const chatClient = createDanmakuSocket({
        type: 'openlive',
        roomId,
        authBody,
        address,
      })
      chatClient.addEventListener('msg', ({ data }) => {
        switch ((data as any)?.cmd) {
          case 'LIVE_OPEN_PLATFORM_DM':
            this.onDanmaku(data)
            break
          case 'LIVE_OPEN_PLATFORM_SEND_GIFT':
            this.onGift(data)
            break
          case 'LIVE_OPEN_PLATFORM_GUARD':
            this.onGuard(data)
            break
          case 'LIVE_OPEN_PLATFORM_SUPER_CHAT':
            this.onSC(data)
            break
          case 'LIVE_OPEN_PLATFORM_LIVE_ROOM_ENTER':
            this.onEnter(data)
            break
          case 'LIVE_OPEN_PLATFORM_LIKE':
            this.onLike(data)
            break
          case 'LIVE_OPEN_PLATFORM_SUPER_CHAT_DEL':
            this.onScDel(data)
            break
        }
      })
      chatClient.addEventListener('live', () => {
        console.log(`[${this.type}] 已连接房间: ${roomId}`)
      })

      return super.initClientInner(chatClient, signal)
  }

  private async getAuthInfo(signal: AbortSignal): Promise<{
    data: AppStartData | null
    message: string
  }> {
    try {
      const data = await postApiOpenLiveStart(this.authInfo?.Code ? (this.authInfo as any) : undefined, {
        signal,
        timeoutMs: 15_000,
      })
      if (data.code == 200) {
        console.log(`[${this.type}] 已获取场次信息`)
        return {
          data: data.data,
          message: '',
        }
      } else {
        return {
          data: null,
          message: data.message,
        }
      }
    } catch (err) {
      return {
        data: null,
        message: getUserErrorMessage(err, '无法连接开放平台服务'),
      }
    }
  }

  protected override reportConnectionLoss(reason: string) {
    this.stopHeartbeat()
    super.reportConnectionLoss(reason)
  }

  private startHeartbeat() {
    this.stopHeartbeat()
    const generation = ++this.heartbeatGeneration
    this.scheduleHeartbeat(generation)
  }

  private stopHeartbeat() {
    this.consecutiveHeartbeatFailures = 0
    ++this.heartbeatGeneration
    if (this.heartbeatTimer !== undefined) clearTimeout(this.heartbeatTimer)
    this.heartbeatTimer = undefined
    this.heartbeatController?.abort()
    this.heartbeatController = undefined
  }

  private scheduleHeartbeat(generation: number, delay = OPEN_LIVE_HEARTBEAT_INTERVAL_MS) {
    if (!this.isHeartbeatActive(generation) || this.heartbeatTimer !== undefined || this.heartbeatController) return
    this.heartbeatTimer = setTimeout(() => {
      this.heartbeatTimer = undefined
      void this.sendHeartbeat(generation)
    }, delay)
  }

  private async sendHeartbeat(generation: number) {
    if (!this.isHeartbeatActive(generation)) return

    const controller = new AbortController()
    this.heartbeatController = controller
    let delay = OPEN_LIVE_HEARTBEAT_INTERVAL_MS

    try {
      const options = { signal: controller.signal, timeoutMs: 10_000 }
      const data = await (this.authInfo?.Code
        ? postApiOpenLiveHeartbeat(this.authInfo as any, options)
        : getApiOpenLiveHeartbeatInternal(options))

      if (!this.isHeartbeatActive(generation)) return
      if (data.code !== 200) this.reportConnectionLoss(`心跳失败: ${data.message}`)
      else this.consecutiveHeartbeatFailures = 0
    } catch (error) {
      if (this.isHeartbeatActive(generation) && !controller.signal.aborted) {
        const reason = `心跳请求异常: ${error instanceof Error ? error.message : String(error)}`
        if (++this.consecutiveHeartbeatFailures === 1) {
          console.warn(`[${this.type}] ${reason}，3 秒后重试`)
          delay = OPEN_LIVE_HEARTBEAT_RETRY_MS
        } else {
          this.reportConnectionLoss(reason)
        }
      }
    } finally {
      if (this.heartbeatController === controller) this.heartbeatController = undefined
      this.scheduleHeartbeat(generation, delay)
    }
  }

  private isHeartbeatActive(generation: number) {
    return generation === this.heartbeatGeneration && this.state === 'connected'
  }

  public onDanmaku(command: any) {
    const data = command.data as DanmakuInfo
    this.emitParsedEvent(
      'danmaku',
      data,
      {
        type: EventDataTypes.Message,
        uname: data.uname,
        uid: data.uid,
        msg: data.msg,
        price: 0,
        num: 0,
        time: data.timestamp,
        guard_level: data.guard_level,
        fans_medal_level: data.fans_medal_level,
        fans_medal_name: data.fans_medal_name,
        fans_medal_wearing_status: data.fans_medal_wearing_status,
        emoji: data.dm_type == 1 ? data.emoji_img_url : undefined,
        uface: data.uface,
        open_id: data.open_id,
        ouid: GuidUtils.toOuid(data.uid, data.open_id),
      },
      command,
    )
  }

  public onGift(command: any) {
    const data = command.data as GiftInfo & MysteryBoxPayloadFields
    const price = (data.price * data.gift_num) / 1000
    const { mysteryBoxName, mysteryBoxPrice } = parseMysteryBoxSource(data)
    this.emitParsedEvent(
      'gift',
      data,
      {
        type: EventDataTypes.Gift,
        uname: data.uname,
        uid: data.uid,
        msg: data.gift_name,
        price: data.paid ? price : -price,
        num: data.gift_num,
        time: data.timestamp,
        guard_level: data.guard_level,
        fans_medal_level: data.fans_medal_level,
        fans_medal_name: data.fans_medal_name,
        fans_medal_wearing_status: data.fans_medal_wearing_status,
        uface: data.uface,
        open_id: data.open_id,
        ouid: GuidUtils.toOuid(data.uid, data.open_id),
        gift_icon: data.gift_icon,
        mystery_box_name: mysteryBoxName,
        mystery_box_price: mysteryBoxPrice,
      },
      command,
    )
  }

  public onSC(command: any) {
    const data = command.data as SCInfo
    this.emitParsedEvent(
      'sc',
      data,
      {
        id: data.message_id,
        type: EventDataTypes.SC,
        uname: data.uname,
        uid: data.uid,
        msg: data.message,
        price: data.rmb,
        num: 1,
        time: data.timestamp,
        guard_level: data.guard_level,
        fans_medal_level: data.fans_medal_level,
        fans_medal_name: data.fans_medal_name,
        fans_medal_wearing_status: data.fans_medal_wearing_status,
        uface: data.uface,
        open_id: data.open_id,
        ouid: GuidUtils.toOuid(data.uid, data.open_id),
      },
      command,
    )
  }

  public onGuard(command: any) {
    const data = command.data as GuardInfo
    this.emitParsedEvent(
      'guard',
      data,
      {
        type: EventDataTypes.Guard,
        uname: data.user_info.uname,
        uid: data.user_info.uid,
        msg: data.guard_level == 1 ? '总督' : data.guard_level == 2 ? '提督' : data.guard_level == 3 ? '舰长' : '',
        price: data.price / 1000,
        num: data.guard_num,
        time: data.timestamp,
        guard_level: data.guard_level,
        fans_medal_level: data.fans_medal_level,
        fans_medal_name: data.fans_medal_name,
        fans_medal_wearing_status: data.fans_medal_wearing_status,
        uface: data.user_info.uface,
        open_id: data.user_info.open_id,
        ouid: GuidUtils.toOuid(data.user_info.uid, data.user_info.open_id),
      },
      command,
    )
  }

  public onEnter(command: any): void {
    const data = command.data as EnterInfo
    this.emitParsedEvent(
      'enter',
      data,
      {
        type: EventDataTypes.Enter,
        uname: data.uname,
        msg: '',
        price: 0,
        num: 0,
        time: data.timestamp,
        guard_level: 0,
        fans_medal_level: 0,
        fans_medal_name: '',
        fans_medal_wearing_status: false,
        uface: data.uface,
        open_id: data.open_id,
        uid: 0,
        ouid: data.open_id,
      },
      command,
    )
  }

  public onLike(command: any): void {
    const data = command.data as LikeInfo
    this.emitParsedEvent(
      'like',
      data,
      {
        type: EventDataTypes.Like,
        uname: data.uname,
        uid: data.uid,
        msg: data.like_text,
        price: 0,
        num: data.like_count,
        time: data.timestamp,
        guard_level: data.guard_level,
        fans_medal_level: data.fans_medal_level,
        fans_medal_name: data.fans_medal_name,
        fans_medal_wearing_status: data.fans_medal_wearing_status,
        uface: data.uface,
        open_id: data.open_id,
        ouid: GuidUtils.toOuid(data.uid, data.open_id),
      },
      command,
    )
  }

  public onScDel(command: any): void {
    const data = command.data as SCDelInfo
    this.emitParsedEvent(
      'scDel',
      data,
      {
        type: EventDataTypes.SCDel,
        uname: '',
        msg: JSON.stringify(data.message_ids),
        price: 0,
        num: 0,
        time: Date.now(),
        guard_level: 0,
        fans_medal_level: 0,
        fans_medal_name: '',
        fans_medal_wearing_status: false,
        uface: '',
        open_id: '',
        uid: 0,
        ouid: '',
      },
      command,
    )
  }
}

export interface DanmakuInfo {
  room_id: number
  uid: number
  open_id: string
  uname: string
  msg: string
  msg_id: string
  fans_medal_level: number
  fans_medal_name: string
  fans_medal_wearing_status: boolean
  guard_level: number
  timestamp: number
  uface: string
  emoji_img_url: string
  dm_type: number
}
export interface GiftInfo {
  room_id: number
  uid: number
  open_id: string
  uname: string
  uface: string
  gift_id: number
  gift_name: string
  gift_num: number
  price: number
  paid: boolean
  fans_medal_level: number
  fans_medal_name: string
  fans_medal_wearing_status: boolean
  guard_level: number
  timestamp: number
  msg_id: string
  anchor_info: {
    uid: number
    uname: string
    uface: string
  }
  gift_icon: string
  combo_gift: boolean
  combo_info: {
    combo_base_num: number
    combo_count: number
    combo_id: string
    combo_timeout: number
  }
}
export interface SCInfo {
  room_id: number // 直播间id
  uid: number // 购买用户UID
  open_id: string
  uname: string // 购买的用户昵称
  uface: string // 购买用户头像
  message_id: number // 留言id(风控场景下撤回留言需要)
  message: string // 留言内容
  msg_id: string // 消息唯一id
  rmb: number // 支付金额(元)
  timestamp: number // 赠送时间秒级
  start_time: number // 生效开始时间
  end_time: number // 生效结束时间
  guard_level: number // 对应房间大航海登记    (新增)
  fans_medal_level: number // 对应房间勋章信息  (新增)
  fans_medal_name: string // 对应房间勋章名字  (新增)
  fans_medal_wearing_status: boolean // 该房间粉丝勋章佩戴情况   (新增)
}
export interface GuardInfo {
  user_info: {
    uid: number // 用户uid
    open_id: string
    uname: string // 用户昵称
    uface: string // 用户头像
  }
  guard_level: number // 对应的大航海等级 1总督 2提督 3舰长
  guard_num: number
  price: number // 购买金额(1000=1元)
  guard_unit: string // (个月)
  fans_medal_level: number // 粉丝勋章等级
  fans_medal_name: string // 粉丝勋章名
  fans_medal_wearing_status: boolean // 该房间粉丝勋章佩戴情况
  timestamp: number
  room_id: number
  msg_id: string // 消息唯一id
}
export interface EnterInfo {
  open_id: string
  uname: string
  uface: string
  timestamp: number
  room_id: number
}
export interface LikeInfo {
  uid: number
  open_id: string
  uname: string
  uface: string
  timestamp: number
  like_text: string
  like_count: number
  fans_medal_wearing_status: boolean
  guard_level: number
  fans_medal_name: string
  fans_medal_level: number
  msg_id: string
  room_id: number
}
export interface SCDelInfo {
  room_id: number
  message_ids: number[] // 被删除的 SC 的 message_id
  msg_id: string // 删除操作的消息 ID
}
export interface AuthInfo {
  Timestamp: string
  Code: string
  Mid: string
  Caller: string
  CodeSign: string
}
