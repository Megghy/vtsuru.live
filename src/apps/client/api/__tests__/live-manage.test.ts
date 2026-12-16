import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  buildBiliFaceAuthUrl,
  resolveStartLiveFaceAuth,
  startLive,
  StartLiveErrorCode,
  type StartLiveResponse,
} from '../live-manage'

vi.mock('@/shared/config', () => ({
  isDev: false,
  isTauri: () => true,
}))

const fetchMock = vi.fn(async (url: string) => {
  const urlStr = String(url)
  if (urlStr.includes('/x/report/click/now')) {
    return {
      ok: true,
      json: async () => ({ code: 0, data: { now: 1730000000 } }),
    }
  }
  if (urlStr.includes('/room/v1/Room/startLive')) {
    return {
      ok: true,
      json: async () => ({
        code: StartLiveErrorCode.NEED_FACE_AUTH,
        msg: '目标分区需要人脸认证',
        message: '目标分区需要人脸认证',
        data: {
          qr: 'https://www.bilibili.com/blackboard/live/face-auth-middle.html?source_event=400&mid=123456',
          need_face_auth: true,
        },
      }),
    }
  }
  return {
    ok: true,
    json: async () => ({ code: -404, message: 'Not Found' }),
  }
})

vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: (...args: Parameters<typeof fetchMock>) => fetchMock(...args),
}))

vi.mock('@tauri-apps/plugin-log', () => ({
  info: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
  debug: vi.fn(),
}))

vi.mock('../../store/useBiliCookie', () => ({
  useBiliCookie: () => ({
    getBiliCookie: vi.fn(async () => 'DedeUserID=123456; bili_jct=test_csrf_token; SESSDATA=test_sess;'),
    uId: 123456,
  }),
}))

function createResponse(partial: Partial<StartLiveResponse>): StartLiveResponse {
  return {
    code: 0,
    msg: '',
    message: '',
    ...partial,
  }
}

describe('live-manage 开播与人脸认证处理', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    fetchMock.mockClear()
  })

  it('60024 返回网页认证链接时，应按二维码内容而非图片渲染并保留外部打开链接', () => {
    const qrUrl = 'https://www.bilibili.com/blackboard/live/face-auth-middle.html?source_event=400&mid=423857403'
    const challenge = resolveStartLiveFaceAuth(
      createResponse({
        code: StartLiveErrorCode.NEED_FACE_AUTH,
        message: '目标分区需要人脸认证',
        data: {
          qr: qrUrl,
          need_face_auth: true,
        } as StartLiveResponse['data'],
      }),
    )

    expect(challenge).toEqual({
      required: true,
      qrContent: qrUrl,
      isImageSrc: false,
      externalUrl: qrUrl,
      isFallbackUrl: false,
      reason: '目标分区需要人脸认证',
    })
  })

  it('60024 / 60043 未返回 data.qr 时，应结合主播 UID 回退拼接官方人脸认证中转页', () => {
    const challenge60024 = resolveStartLiveFaceAuth(
      createResponse({
        code: StartLiveErrorCode.NEED_FACE_AUTH,
        message: '目标分区需要人脸认证',
        data: { qr: '', need_face_auth: true } as StartLiveResponse['data'],
      }),
      423857403,
    )
    expect(challenge60024).toEqual({
      required: true,
      qrContent: buildBiliFaceAuthUrl(423857403),
      isImageSrc: false,
      externalUrl: 'https://www.bilibili.com/blackboard/live/face-auth-middle.html?source_event=400&mid=423857403',
      isFallbackUrl: true,
      reason: '目标分区需要人脸认证',
    })

    const challenge60043 = resolveStartLiveFaceAuth(
      createResponse({
        code: StartLiveErrorCode.FACE_AUTH_RISK,
        message: '请先完成人脸认证',
      }),
      '423857403',
    )
    expect(challenge60043?.required).toBe(true)
    expect(challenge60043?.isFallbackUrl).toBe(true)
    expect(challenge60043?.qrContent).toContain('mid=423857403')
  })

  it('其他错误码携带 need_face_auth 或人脸提示文案时，同样应触发人脸认证弹窗', () => {
    const byFlag = resolveStartLiveFaceAuth(
      createResponse({
        code: 60099,
        message: '风险校验未通过',
        data: { need_face_auth: true } as StartLiveResponse['data'],
      }),
      123456,
    )
    expect(byFlag?.required).toBe(true)
    expect(byFlag?.isFallbackUrl).toBe(true)

    const byMessage = resolveStartLiveFaceAuth(
      createResponse({
        code: 60098,
        message: '当前账号需完成刷脸认证后开播',
      }),
    )
    expect(byMessage).toEqual({
      required: true,
      qrContent: '',
      isImageSrc: false,
      externalUrl: null,
      isFallbackUrl: false,
      reason: '当前账号需完成刷脸认证后开播',
    })
  })

  it('data.qr 为图片地址或 data URI 时，应识别为图片源且不作为网页打开', () => {
    const byDataUri = resolveStartLiveFaceAuth(
      createResponse({
        code: StartLiveErrorCode.NEED_FACE_AUTH,
        data: { qr: 'data:image/png;base64,iVBORw0KGgo=', need_face_auth: true } as StartLiveResponse['data'],
      }),
    )
    expect(byDataUri?.isImageSrc).toBe(true)
    expect(byDataUri?.externalUrl).toBeNull()

    const byPngUrl = resolveStartLiveFaceAuth(
      createResponse({
        code: StartLiveErrorCode.NEED_FACE_AUTH,
        data: { qr: 'https://i0.hdslb.com/bfs/live/face-qr.png?t=1', need_face_auth: true } as StartLiveResponse['data'],
      }),
    )
    expect(byPngUrl?.isImageSrc).toBe(true)
    expect(byPngUrl?.externalUrl).toBeNull()
  })

  it('正常开播或非人脸错误码不应误触发人脸认证弹窗', () => {
    const normalSuccess = resolveStartLiveFaceAuth(
      createResponse({
        code: StartLiveErrorCode.SUCCESS,
        data: {
          need_face_auth: false,
          rtmp: { addr: 'rtmp://live-push.bilivideo.com/live-bvc/', code: '?stream', new_link: '', provider: '' },
        } as StartLiveResponse['data'],
      }),
    )
    expect(normalSuccess).toBeNull()

    const areaError = resolveStartLiveFaceAuth(
      createResponse({
        code: 60009,
        message: '分区不存在',
      }),
    )
    expect(areaError).toBeNull()

    // code=0 但无推流地址且 need_face_auth=true 时应触发
    const zeroWithFaceAuth = resolveStartLiveFaceAuth(
      createResponse({
        code: StartLiveErrorCode.SUCCESS,
        data: { need_face_auth: true } as StartLiveResponse['data'],
      }),
      123456,
    )
    expect(zeroWithFaceAuth?.required).toBe(true)

    // code=0 且无推流地址，need_face_auth 缺失但返回人脸认证中转链接时仍应触发
    const zeroWithFaceAuthQr = resolveStartLiveFaceAuth(
      createResponse({
        code: StartLiveErrorCode.SUCCESS,
        data: {
          qr: 'https://www.bilibili.com/blackboard/live/face-auth-middle.html?source_event=400&mid=123456',
        } as StartLiveResponse['data'],
      }),
    )
    expect(zeroWithFaceAuthQr?.required).toBe(true)

    // 非人脸错误码携带无关二维码链接时不应误判为人脸认证
    const nonFaceAuthQr = resolveStartLiveFaceAuth(
      createResponse({
        code: 60099,
        message: '请先绑定手机号',
        data: {
          qr: 'https://passport.bilibili.com/bind-phone?token=abc',
        } as StartLiveResponse['data'],
      }),
    )
    expect(nonFaceAuthQr).toBeNull()
  })

  it('startLive 应将传入的 version 与 build 一并参与签名请求', async () => {
    const res = await startLive({
      roomId: 21452505,
      areaV2: 371,
      platform: 'pc_link',
      version: '7.35.0.9971',
      build: 9971,
    })

    expect(res.code).toBe(StartLiveErrorCode.NEED_FACE_AUTH)
    const startCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/room/v1/Room/startLive'))
    expect(startCall).toBeDefined()
    const parsedUrl = new URL(String(startCall![0]))
    expect(parsedUrl.searchParams.get('version')).toBe('7.35.0.9971')
    expect(parsedUrl.searchParams.get('build')).toBe('9971')
    expect(parsedUrl.searchParams.get('sign')).toMatch(/^[0-9a-f]{32}$/)
  })
})
