import type { SyncFanMedalItem } from '@vtsuru/api/generated'

import {
  appSignBiliParams,
  biliFetchRaw,
  biliGetJson,
  biliPostFormJson,
  encWbi,
  extractCookieValue,
  readBiliResponseData,
} from './biliHttp'

export interface BiliAreaOption {
  id: number
  name: string
  parentId: number
  parentName: string
}

export interface BiliStartLiveResult {
  ok: boolean
  needFaceAuth?: boolean
  changed?: boolean
  faceAuthQrUrl?: string
  rtmpAddr?: string
  rtmpCode?: string
  message: string
}

export async function fetchBiliLiveAreas(cookie?: string): Promise<BiliAreaOption[]> {
  const data = await biliGetJson<
    Array<{ id: number; name: string; list: Array<{ id: string | number; name: string }> }>
  >('https://api.live.bilibili.com/room/v1/Area/getList', cookie)
  const result: BiliAreaOption[] = []
  for (const parent of data ?? []) {
    for (const sub of parent.list ?? []) {
      result.push({
        id: Number(sub.id),
        name: `${parent.name} · ${sub.name}`,
        parentId: parent.id,
        parentName: parent.name,
      })
    }
  }
  return result
}

export async function startBiliLive(
  cookie: string,
  roomId: number,
  areaV2: number,
): Promise<BiliStartLiveResult> {
  const csrf = extractCookieValue(cookie, 'bili_jct')
  const ver = await biliGetJson<{ curr_version?: string; build?: number }>(
    'https://api.live.bilibili.com/xlive/app-blink/v1/live/GetWebLiveVersion',
    cookie,
  ).catch(() => ({ curr_version: '7.18.0', build: 8291 }))

  const signed = appSignBiliParams({
    room_id: roomId,
    platform: 'pc_link',
    area_v2: areaV2,
    backup_stream: 0,
    csrf_token: csrf,
    csrf,
    build: ver?.build ?? 8291,
    version: ver?.curr_version ?? '7.18.0',
    ts: Math.floor(Date.now() / 1000),
  })

  const raw = await biliFetchRaw('https://api.live.bilibili.com/room/v1/Room/startLive', {
    method: 'POST',
    cookie,
    bodyForm: signed,
  })
  const resp = raw.json as {
    code?: number
    message?: string
    data?: {
      qr?: string
      change?: number
      need_face_auth?: boolean
      rtmp?: { addr?: string; code?: string }
    }
  }
  if (resp?.code === 60024 || resp?.data?.need_face_auth) {
    return {
      ok: false,
      needFaceAuth: true,
      faceAuthQrUrl: resp.data?.qr,
      message: '需要扫码完成开播人脸认证',
    }
  }
  if (resp?.code !== 0) {
    return { ok: false, message: resp?.message || `开播失败 (${resp?.code ?? raw.status})` }
  }
  return {
    ok: true,
    changed: resp.data?.change === undefined ? undefined : resp.data.change !== 0,
    rtmpAddr: resp.data?.rtmp?.addr,
    rtmpCode: resp.data?.rtmp?.code,
    message: '开播成功',
  }
}

export async function stopBiliLive(cookie: string, roomId: number): Promise<void> {
  await biliPostFormJson('https://api.live.bilibili.com/room/v1/Room/stopLive', cookie, {
    room_id: roomId,
    platform: 'pc_link',
  })
}

export async function updateBiliRoomInfo(
  cookie: string,
  roomId: number,
  patch: { title?: string; areaId?: number },
): Promise<void> {
  await biliPostFormJson('https://api.live.bilibili.com/room/v1/Room/update', cookie, {
    room_id: roomId,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.areaId !== undefined ? { area_id: patch.areaId } : {}),
  })
}

export async function updateBiliRoomNews(
  cookie: string,
  roomId: number,
  uid: number,
  content: string,
): Promise<void> {
  await biliPostFormJson(
    'https://api.live.bilibili.com/xlive/app-blink/v1/index/updateRoomNews',
    cookie,
    {
      room_id: roomId,
      uid,
      content,
    },
  )
}

export interface BiliSilentUserItem {
  id: number
  uid: number
  uname: string
  blockTimeText: string
  adminName: string
}

export async function fetchSilentUsers(
  cookie: string,
  roomId: number,
): Promise<BiliSilentUserItem[]> {
  const data = await biliGetJson<{
    data?: Array<{
      id: number
      uid: number
      tname?: string
      name?: string
      ctime?: string
      admin_name?: string
    }>
  }>('https://api.live.bilibili.com/xlive/web-ucenter/v1/banned/GetSilentUserList', cookie, {
    room_id: roomId,
    ps: 20,
    visit_id: '',
  })
  return (data?.data ?? []).map((item) => ({
    id: item.id,
    uid: item.uid,
    uname: item.tname || item.name || String(item.uid),
    blockTimeText: item.ctime || '',
    adminName: item.admin_name || '主播',
  }))
}

export async function banLiveRoomUser(
  cookie: string,
  roomId: number,
  uid: number,
  hour = 1,
): Promise<void> {
  await biliPostFormJson(
    'https://api.live.bilibili.com/xlive/web-ucenter/v1/banned/AddSilentUser',
    cookie,
    {
      room_id: roomId,
      tuid: uid,
      hour,
      msg: '',
      mobile_app: 'web',
    },
  )
}

export async function unbanLiveRoomUser(
  cookie: string,
  roomId: number,
  blockId: number,
): Promise<void> {
  await biliPostFormJson(
    'https://api.live.bilibili.com/xlive/web-ucenter/v1/banned/DelSilentUser',
    cookie,
    {
      room_id: roomId,
      id: blockId,
    },
  )
}

export async function fetchRoomAdmins(
  cookie: string,
  roomId: number,
): Promise<Array<{ uid: number; uname: string; ctime: string }>> {
  const data = await biliGetJson<{
    data?: Array<{ uid: number; uname: string; ctime?: string }>
  }>('https://api.live.bilibili.com/xlive/app-ucenter/v1/roomAdmin/get_by_anchor', cookie, {
    room_id: roomId,
    page: 1,
    page_size: 50,
  })
  return (data?.data ?? []).map((item) => ({
    uid: item.uid,
    uname: item.uname,
    ctime: item.ctime || '',
  }))
}

export async function addRoomAdmin(cookie: string, uid: number): Promise<void> {
  await biliPostFormJson(
    'https://api.live.bilibili.com/xlive/app-ucenter/v1/roomAdmin/appoint',
    cookie,
    {
      admin: uid,
    },
  )
}

export async function removeRoomAdmin(cookie: string, uid: number): Promise<void> {
  await biliPostFormJson(
    'https://api.live.bilibili.com/xlive/app-ucenter/v1/roomAdmin/dismiss',
    cookie,
    {
      uid,
    },
  )
}

export async function setRoomSilentMode(
  cookie: string,
  roomId: number,
  type: 'off' | 'level' | 'medal' | 'member',
  level = 0,
): Promise<void> {
  await biliPostFormJson(
    'https://api.live.bilibili.com/xlive/web-ucenter/v1/banned/SilentRoom',
    cookie,
    {
      room_id: roomId,
      type,
      level,
      minute: 0,
    },
  )
}

export async function fetchShieldKeywords(cookie: string, roomId: number): Promise<string[]> {
  const data = await biliGetJson<{ keyword_list?: Array<{ keyword: string }> }>(
    'https://api.live.bilibili.com/xlive/web-ucenter/v1/banned/GetShieldKeywordList',
    cookie,
    { room_id: roomId },
  )
  return (data?.keyword_list ?? []).map((item) => item.keyword)
}

export async function addShieldKeyword(
  cookie: string,
  roomId: number,
  keyword: string,
): Promise<void> {
  await biliPostFormJson(
    'https://api.live.bilibili.com/xlive/web-ucenter/v1/banned/AddShieldKeyword',
    cookie,
    {
      room_id: roomId,
      keyword,
    },
  )
}

export async function deleteShieldKeyword(
  cookie: string,
  roomId: number,
  keyword: string,
): Promise<void> {
  await biliPostFormJson(
    'https://api.live.bilibili.com/xlive/web-ucenter/v1/banned/DelShieldKeyword',
    cookie,
    {
      room_id: roomId,
      keyword,
    },
  )
}

export const BILI_DYNAMIC_IMAGE_LIMIT = 9

interface DynamicImage {
  image_url?: string
  image_width?: number
  image_height?: number
  img_size?: number
}

const dynamicHeaders = { Referer: 'https://t.bilibili.com/', Origin: 'https://t.bilibili.com' }

async function uploadDynamicImage(cookie: string, csrf: string, file: File) {
  const form = new FormData()
  form.append('file_up', file)
  form.append('biz', 'new_dyn')
  form.append('category', 'daily')
  form.append('csrf', csrf)
  const result = await biliFetchRaw('https://api.bilibili.com/x/dynamic/feed/draw/upload_bfs', {
    method: 'POST',
    cookie,
    headers: dynamicHeaders,
    bodyMultipart: form,
  })
  const image = readBiliResponseData<DynamicImage>(result)
  if (!image?.image_url) throw new Error('上传成功但未返回图片地址')
  return {
    img_src: image.image_url,
    img_width: image.image_width ?? 0,
    img_height: image.image_height ?? 0,
    img_size: image.img_size ?? Math.round(file.size / 1024),
  }
}

export async function publishBiliDynamic(
  cookie: string,
  content: string,
  files: readonly File[] = [],
  onProgress?: (uploaded: number, total: number) => void,
): Promise<string> {
  const text = content.trim()
  if (!text && files.length === 0) throw new Error('请输入动态正文或添加图片')
  if (
    files.length > BILI_DYNAMIC_IMAGE_LIMIT ||
    files.some((file) => !file.type.startsWith('image/'))
  ) {
    throw new Error(`每条动态最多支持 ${BILI_DYNAMIC_IMAGE_LIMIT} 张图片`)
  }
  const csrf = extractCookieValue(cookie, 'bili_jct')
  const pics: Awaited<ReturnType<typeof uploadDynamicImage>>[] = []
  onProgress?.(0, files.length)
  for (const file of files) {
    pics.push(await uploadDynamicImage(cookie, csrf, file))
    onProgress?.(pics.length, files.length)
  }
  const res = await biliFetchRaw('https://api.bilibili.com/x/dynamic/feed/create/dyn', {
    method: 'POST',
    cookie,
    query: { csrf },
    headers: dynamicHeaders,
    bodyJson: {
      dyn_req: {
        content: { contents: [{ raw_text: text, type: 1, biz_id: '' }] },
        scene: pics.length ? 2 : 1,
        attach_card: null,
        upload_id: `${Date.now()}`,
        meta: { app_meta: { from: 'create.dynamic.web', mobi_app: 'web' } },
        ...(pics.length ? { pics } : {}),
      },
    },
  })
  const data = readBiliResponseData<{ dyn_id_str?: string; dyn_id?: string | number }>(res)
  const id = String(data?.dyn_id_str ?? data?.dyn_id ?? '')
  if (!id) throw new Error('动态发布成功但未返回动态 ID，请到近期动态确认')
  return id
}

export function publishBiliTextDynamic(cookie: string, content: string): Promise<string> {
  return publishBiliDynamic(cookie, content)
}

export async function deleteBiliDynamic(cookie: string, dynId: string): Promise<void> {
  const csrf = extractCookieValue(cookie, 'bili_jct')
  const res = await biliFetchRaw(
    `https://api.bilibili.com/x/dynamic/feed/operate/remove?csrf=${encodeURIComponent(csrf)}`,
    {
      method: 'POST',
      cookie,
      bodyJson: { dyn_id_str: dynId, dyn_type: 1, rid_str: dynId },
    },
  )
  const payload = res.json as { code?: number; message?: string }
  if (payload?.code !== 0) {
    throw new Error(payload?.message || '删除动态失败')
  }
}

export async function toggleTopBiliDynamic(
  cookie: string,
  dynId: string,
  top: boolean,
): Promise<void> {
  const csrf = extractCookieValue(cookie, 'bili_jct')
  const endpoint = top
    ? 'https://api.bilibili.com/x/dynamic/feed/space/set_top'
    : 'https://api.bilibili.com/x/dynamic/feed/space/rm_top'
  const res = await biliFetchRaw(`${endpoint}?csrf=${encodeURIComponent(csrf)}`, {
    method: 'POST',
    cookie,
    bodyJson: { dyn_str: dynId },
  })
  const payload = res.json as { code?: number; message?: string }
  if (payload?.code !== 0) {
    throw new Error(payload?.message || '置顶状态更新失败')
  }
}

export async function fetchMyRecentDynamics(
  cookie: string,
  hostMid: number,
): Promise<Array<{ id: string; text: string; pubTime: string; isTop: boolean; images: string[] }>> {
  const query = await encWbi({ host_mid: hostMid, timezone_offset: -480 }, cookie)
  const data = await biliGetJson<{
    items?: Array<{
      id_str?: string
      modules?: {
        module_tag?: { text?: string }
        module_author?: { pub_time?: string }
        module_dynamic?: {
          desc?: { text?: string }
          major?: {
            draw?: { items?: Array<{ src?: string }> }
            opus?: { summary?: { text?: string }; pics?: Array<{ url?: string }> }
            archive?: { title?: string }
          }
        }
      }
    }>
  }>('https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space', cookie, query)
  return (data?.items ?? []).flatMap((item) => {
    if (!item.id_str) return []
    const dynamic = item.modules?.module_dynamic
    const major = dynamic?.major
    const images =
      major?.draw?.items?.map(({ src }) => src) ?? major?.opus?.pics?.map(({ url }) => url) ?? []
    return [
      {
        id: item.id_str,
        text: dynamic?.desc?.text || major?.opus?.summary?.text || major?.archive?.title || '',
        pubTime: item.modules?.module_author?.pub_time ?? '',
        isTop: item.modules?.module_tag?.text?.includes('置顶') ?? false,
        images: images.flatMap((src) =>
          src && /^https?:\/\//i.test(src) ? [src.replace(/^http:/i, 'https:')] : [],
        ),
      },
    ]
  })
}

interface TianxuanStatus {
  id?: number
  status?: number
  danmu?: string
}

export async function checkTianxuanStatus(cookie: string, roomId: number) {
  return biliGetJson<TianxuanStatus | null>(
    'https://api.live.bilibili.com/xlive/lottery-interface/v1/Anchor/Check',
    cookie,
    { roomid: roomId },
    { timeoutMs: 3500 },
  )
}

export async function createTianxuanLottery(
  cookie: string,
  params: {
    roomId: number
    danmaku: string
    awardName: string
    awardNum: number
    time: number
    requireType: number
    requireValue: number
    giftId?: number
    giftNum?: number
  },
): Promise<unknown> {
  return biliPostFormJson(
    'https://api.live.bilibili.com/xlive/lottery-interface/v1/Anchor/Create',
    cookie,
    {
      roomid: params.roomId,
      danmu: params.danmaku,
      award_name: params.awardName,
      award_num: params.awardNum,
      time: params.time,
      require_type: params.requireType,
      require_value: params.requireValue,
      gift_id: params.giftId ?? 0,
      gift_num: params.giftNum ?? 0,
    },
  )
}

export interface BiliFollowerItem {
  mid: number
  uname: string
  face: string
  sign: string
  attribute: number
  mtime: number
}

export async function fetchBiliFollowers(
  cookie: string,
  vmid: number,
  pn = 1,
  ps = 50,
): Promise<{ total: number; list: BiliFollowerItem[] }> {
  const query = await encWbi({ vmid, pn, ps, order: 'desc' }, cookie)
  const data = await biliGetJson<{
    total?: number
    list?: Array<{
      mid: number
      uname: string
      face: string
      sign: string
      attribute: number
      mtime: number
    }>
  }>('https://api.bilibili.com/x/relation/followers', cookie, query)
  return {
    total: data?.total ?? 0,
    list: data?.list ?? [],
  }
}

export interface BiliRelationStats {
  follower: number
  following: number
}

export function fetchBiliRelationStats(mid: number): Promise<BiliRelationStats> {
  return biliGetJson('https://api.bilibili.com/x/relation/stat', undefined, { vmid: mid })
}

export async function modifyBiliRelation(cookie: string, fid: number, act: 1 | 2): Promise<void> {
  await biliPostFormJson('https://api.bilibili.com/x/relation/modify', cookie, {
    fid,
    act,
    re_src: 11,
  })
}

export interface AnchorGuardMember {
  uid: number
  username: string
  face: string
  guardLevel: number
  medalLevel: number
  expiresAt: number | null
  accompanyDays: number
}

interface RawAnchorGuard {
  uid?: number
  username?: string
  uname?: string
  face?: string
  guard_level?: number
  medal_info?: { medal_level?: number }
  accompany?: number
  expired_time?: string | number
  expire_time?: string | number
  end_time?: string | number
  uinfo?: {
    uid?: number
    base?: { name?: string; face?: string }
    guard?: { level?: number; expired_str?: string }
    medal?: { level?: number }
  }
}

function parseGuardExpiry(raw: string | number | undefined): number | null {
  if (!raw) return null
  const value = Number(raw)
  if (Number.isFinite(value)) {
    if (value >= 1_000_000_000_000) return Math.floor(value / 1000)
    return value > 1_000_000_000 ? Math.floor(value) : null
  }
  const text = String(raw).trim().replaceAll('/', '-')
  const shanghaiDate = /^(\d{4}-\d{1,2}-\d{1,2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?$/.exec(text)
  const iso = shanghaiDate
    ? `${shanghaiDate[1]
        ?.split('-')
        .map((part) => part.padStart(2, '0'))
        .join('-')}T${shanghaiDate[2] ?? '00:00:00'}+08:00`
    : text
  const expiry = Date.parse(iso)
  return Number.isFinite(expiry) ? Math.floor(expiry / 1000) : null
}

function normalizeAnchorGuard(item: RawAnchorGuard): AnchorGuardMember {
  const user = item.uinfo
  return {
    uid: Number(user?.uid ?? item.uid ?? 0),
    username: user?.base?.name ?? item.username ?? item.uname ?? '',
    face: (user?.base?.face ?? item.face ?? '').replace(/^http:\/\//i, 'https://'),
    guardLevel: Number(user?.guard?.level ?? item.guard_level ?? 3),
    medalLevel: Number(user?.medal?.level ?? item.medal_info?.medal_level ?? 0),
    expiresAt:
      parseGuardExpiry(item.expired_time ?? item.expire_time ?? item.end_time) ??
      parseGuardExpiry(user?.guard?.expired_str),
    accompanyDays: Number(item.accompany ?? 0),
  }
}

export async function fetchAnchorGuardList(
  cookie: string,
  roomId: number,
  ruid: number,
  page = 1,
): Promise<{ total: number; list: AnchorGuardMember[]; nextPage?: number }> {
  const data = await biliGetJson<{
    info?: { num?: number; now?: number; page?: number }
    top3?: RawAnchorGuard[]
    list?: RawAnchorGuard[]
  }>('https://api.live.bilibili.com/xlive/app-room/v2/guardTab/topListNew', cookie, {
    roomid: roomId,
    ruid,
    page,
    page_size: 30,
  })
  const merged = [...(page === 1 ? (data?.top3 ?? []) : []), ...(data?.list ?? [])]
  const hasMore = page < (data?.info?.page ?? 1) && merged.length > 0
  return {
    total: data?.info?.num ?? merged.length,
    list: merged
      .map(normalizeAnchorGuard)
      .filter(({ uid }) => Number.isSafeInteger(uid) && uid > 0),
    nextPage: hasMore ? page + 1 : undefined,
  }
}

export interface FanMedalMember extends SyncFanMedalItem {
  face: string
}

export async function fetchFanMedalMembers(cookie: string, mid: number, page: number) {
  const pageSize = 30
  const data = await biliGetJson<{
    item?: Array<{
      uid: number
      name?: string
      uname?: string
      face?: string
      level?: number
      score?: number
      guard_level?: number
      uinfo_medal?: { level?: number; score?: number; guard_level?: number; is_light?: number }
    }>
    num?: number
  }>('https://api.live.bilibili.com/xlive/general-interface/v1/rank/getFansMembersRank', cookie, {
    ruid: mid,
    page,
    page_size: pageSize,
  })
  const raw = data?.item ?? []
  const total = data?.num ?? raw.length
  return {
    total,
    nextPage: raw.length > 0 && page * pageSize < total && page < 10 ? page + 1 : undefined,
    list: raw
      .map((entry): FanMedalMember => ({
        uid: Number(entry.uid),
        uname: entry.name ?? entry.uname ?? '',
        face: (entry.face ?? '').replace(/^http:\/\//i, 'https://'),
        medalLevel: Number(entry.level ?? entry.uinfo_medal?.level ?? 0),
        intimacy: Number(entry.score ?? entry.uinfo_medal?.score ?? 0),
        guardLevel: Number(entry.guard_level ?? entry.uinfo_medal?.guard_level ?? 0),
        isLighted: Boolean(entry.uinfo_medal?.is_light ?? 1),
      }))
      .filter(({ uid }) => Number.isSafeInteger(uid) && uid > 0),
  }
}
