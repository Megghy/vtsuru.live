---
title: OAuth 2.0 与 OIDC 观众登录接入
description: 说明主播如何在外部网站接入 VTsuru 观众登录（Authorization Code + PKCE / RS256 OIDC）、查询大航海与积分、代执行互动操作以及配合 API Key 联动加分。
category: dev
order: 2
badge: 开发者
tags:
  - OAuth
  - OIDC
  - PKCE
  - 登录接入
  - 观众认证
manageRoute: manage-apiKeys
manageLabel: 管理 OAuth 应用
updatedAt: '2026-12-30'
---

主播外部网站（舰长专属站、互动小游戏、活动页或自定义社区）可通过 **OAuth 2.0 / OpenID Connect** 接入 VTsuru 已认证观众身份，并仅在**当前主播账号维度内**读取观众数据或代表观众执行允许的互动操作。

## 安全边界与数据隔离

- 每个 OAuth 应用归属于创建它的已认证主播（`OwnerUserId`），签发的全部令牌均强绑定 `(应用归属主播, 已认证观众)`。
- 外部网站**无法跨主播**查询观众在其他直播间的大航海、积分、签到或名片数据。
- 观众收货地址（`Address`）与主播私密粉丝备注不对外开放。
- 积分加减、发奖等管理动作请由外部网站后端凭观众 `auth_id` / `bili_uid` / `bili_open_id`，结合主播的 [个人 API Key](/docs/dev/api-and-keys) 调用 `POST /api/open/v1/points/adjust` 完成，切勿在前端暴露 API Key 或 Client Secret。

## 标准协议端点

- **OIDC Discovery**：`https://api.vtsuru.suki.club/.well-known/openid-configuration`
- **JWKS 公钥（RS256）**：`https://api.vtsuru.suki.club/.well-known/jwks.json`
- **观众授权页（Authorization Endpoint）**：`https://vtsuru.live/oauth/authorize`
- **令牌兑换（Token Endpoint）**：`POST https://api.vtsuru.suki.club/api/oauth/token`
- **令牌吊销（Revocation Endpoint）**：`POST https://api.vtsuru.suki.club/api/oauth/revoke`
- **OIDC UserInfo**：`GET https://api.vtsuru.suki.club/api/oauth/v1/userinfo`

## 客户端类型与授权流程

VTsuru 支持两类客户端，均采用 **Authorization Code** 授权码模式：

| 类型 | 适用场景 | 鉴权方式 |
| --- | --- | --- |
| 服务端应用（`confidential`） | 拥有独立后端的网站（Next.js、Nuxt、Node、Python、.NET 等） | `client_id` + `client_secret`（Basic 或表单），可选 PKCE `S256` |
| 纯前端 / SPA（`public`） | 无后端的静态站点、单页应用或客户端工具 | 仅 `client_id` + **强制 PKCE `S256`** |

### 1. 跳转至观众授权页

```text
https://vtsuru.live/oauth/authorize
  ?response_type=code
  &client_id=vta_xxxxxxxxxxxxxxxx
  &redirect_uri=https%3A%2F%2Fexample.com%2Fcallback
  &scope=openid%20profile%20bili%3Aidentity%20streamer%3Aguard%3Aread%20streamer%3Apoints%3Aread%20offline_access
  &state=random_csrf_state
  &code_challenge=BASE64URL_SHA256_VERIFIER
  &code_challenge_method=S256
```

- 若观众尚未完成 B 站认证，授权页会先引导至 `/bili-auth` 完成弹幕验证，完成后自动回跳到当前授权确认页。
- 传入 `prompt=consent` 可强制重新弹出授权确认页。

### 2. 用授权码换取令牌

```bash
curl -X POST "https://api.vtsuru.suki.club/api/oauth/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=authorization_code" \
  -d "client_id=vta_xxxxxxxxxxxxxxxx" \
  -d "client_secret=vts_sec_xxxxxxxx" \
  -d "redirect_uri=https://example.com/callback" \
  -d "code=vtc_xxxxxxxx" \
  -d "code_verifier=your_pkce_verifier"
```

成功返回标准 OAuth 2.0 / OIDC JSON：

```json
{
  "access_token": "vto_...",
  "token_type": "Bearer",
  "expires_in": 7200,
  "scope": "openid profile bili:identity streamer:guard:read streamer:points:read offline_access",
  "refresh_token": "vtr_...",
  "id_token": "eyJhbGciOiJSUzI1NiIs..."
}
```

- `code` 仅可使用一次（有效期 120 秒）；若检测到重放，系统将立即吊销该次授权签发的全部令牌。
- 申请 `offline_access` 时会返回 `refresh_token`（有效期 30 天），刷新时实行轮换（Rotation），旧刷新令牌重放会触发整条授权吊销。

## 权限范围（Scopes）

| Scope | 类别 | 说明 |
| --- | --- | --- |
| `openid` | 身份 | 签发 RS256 `id_token`，支持标准 OIDC 客户端 |
| `profile` | 身份 | 站内唯一标识（`sub` / `auth_id`）、昵称、头像、认证时间 |
| `bili:identity` | 身份 | B 站 UID（`bili_uid`）与 OpenId（`bili_open_id`） |
| `offline_access` | 会话 | 签发可轮换的 `refresh_token` |
| `streamer:guard:read` | 只读 | 在该主播处的当前大航海等级与陪伴天数 |
| `streamer:points:read` | 只读 | 在该主播处的积分余额、累计统计与积分明细 |
| `streamer:checkin:read` | 只读 | 在该主播处的今日签到状态、连签天数与历史 |
| `streamer:fancard:read` | 只读 | 观众已主动投递给该主播的粉丝名片 |
| `streamer:queue:read` | 只读 | 该主播的排队状态与观众本人排队记录 |
| `streamer:song_request:read` | 只读 | 该主播的点歌队列与观众本人点歌记录 |
| `streamer:checkin:write` | 写入 | 代表观众在该主播处执行每日签到 |
| `streamer:queue:write` | 写入 | 代表观众加入、使用优先权或取消排队 |
| `streamer:song_request:write` | 写入 | 代表观众点歌、使用优先权或取消点歌 |
| `streamer:fancard:write` | 写入 | 代表观众向该主播投递或更新粉丝名片 |

## 资源接口（`/api/oauth/v1/*`）

所有资源接口均通过请求头 `Authorization: Bearer vto_...` 鉴权，并支持跨域调用与 `X-RateLimit-*` 限流响应头。

| 方法与路径 | 所需 Scope | 说明 |
| --- | --- | --- |
| `GET /api/oauth/v1/userinfo` | `openid` 或 `profile` | 标准 OIDC 扁平用户信息，按已授权 Scope 动态附带 `bili_uid`、`guard`、`points`、`checkin` |
| `GET /api/oauth/v1/guard` | `streamer:guard:read` | 查询大航海等级与陪伴天数 |
| `GET /api/oauth/v1/points` | `streamer:points:read` | 查询积分余额与统计 |
| `GET /api/oauth/v1/points/histories` | `streamer:points:read` | 查询近期积分变动明细（`limit`、`offset`） |
| `GET /api/oauth/v1/checkin` | `streamer:checkin:read` | 查询签到状态与近期签到历史 |
| `POST /api/oauth/v1/checkin` | `streamer:checkin:write` | 执行今日签到 |
| `GET /api/oauth/v1/queue` | `streamer:queue:read` | 查询排队开关与观众排队记录 |
| `POST /api/oauth/v1/queue/join` | `streamer:queue:write` | 加入排队（`{ usePriority?, content? }`） |
| `POST /api/oauth/v1/queue/priority` | `streamer:queue:write` | 使用排队优先权 |
| `POST /api/oauth/v1/queue/cancel` | `streamer:queue:write` | 取消排队 |
| `GET /api/oauth/v1/song-requests` | `streamer:song_request:read` | 查询点歌队列与观众点歌记录 |
| `POST /api/oauth/v1/song-requests` | `streamer:song_request:write` | 提交点歌（`{ song, usePriority? }`） |
| `POST /api/oauth/v1/song-requests/priority` | `streamer:song_request:write` | 使用点歌优先权（`{ id }`） |
| `POST /api/oauth/v1/song-requests/cancel` | `streamer:song_request:write` | 取消点歌（`{ id }`） |
| `GET /api/oauth/v1/fan-card` | `streamer:fancard:read` | 查询已投递给该主播的粉丝名片 |
| `POST /api/oauth/v1/fan-card` | `streamer:fancard:write` | 向该主播投递或更新粉丝名片 |

## 配合 Auth.js / NextAuth 接入示例

```ts
export const vtsuruProvider = {
  id: 'vtsuru',
  name: 'VTsuru',
  type: 'oidc',
  issuer: 'https://api.vtsuru.suki.club',
  clientId: process.env.VTSURU_CLIENT_ID!,
  clientSecret: process.env.VTSURU_CLIENT_SECRET!,
  authorization: {
    params: {
      scope: 'openid profile bili:identity streamer:guard:read streamer:points:read',
    },
  },
}
```

## 与 Webhook / API Key 联动

- **外站操作回写积分**：外站通过 OAuth 获取观众 `auth_id` 后，由外站后端持主播 API Key（含 `write:point` 权限）调用 `POST /api/open/v1/points/adjust`，同时受 API Key 的扣分开关与单次上限保护。
- **实时感知积分与签到变更**：在「API 与实时推送 → Webhook 推送」中订阅 `guard.purchased`、`point.changed` 与 `checkin.created` 事件，即可在外站后端实时同步观众资产变化。
