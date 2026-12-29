---
title: EventFetcher 7×24 云端与自托管部署
description: 通过雨云云应用、OBS 浏览器源、Docker 或 Zeabur / Koyeb 部署 EventFetcher，实现全天候直播间事件采集与 CookieCloud 凭据同步。
category: getting-started
order: 3
badge: 7×24
tags:
  - EventFetcher
  - 雨云
  - 云应用
  - CookieCloud
  - Docker
  - OBS 浏览器源
  - Zeabur
  - Koyeb
  - 环境变量
  - 虚空上舰
manageRoute: manage-index
manageLabel: 获取 Token 与身份码
updatedAt: '2026-12-29'
---

**EventFetcher**（开源仓库：[VtsuruEventFetcher.Net](https://github.com/Megghy/VtsuruEventFetcher.Net)）用于持续监听 B站直播间的弹幕、礼物、醒目留言（SC）与大航海事件并同步至 VTsuru，支撑历史记录查询、CSV 导出、积分商城、点歌与统计看板。

如果你希望在电脑关机或未开播期间也能全天候记录「虚空上舰」等事件，可通过下文任一云端或自托管方式运行 EventFetcher。

<DocCallout type="danger" title="同一账号切勿同时运行多个采集实例">
  桌面客户端、雨云云应用、Docker、OBS 浏览器源等采集方式互斥。同时为同一个 VTsuru 账号开启多个采集实例会导致重复连接或事件记录重复；切换方案前请先停用原有采集端。
</DocCallout>

## 部署方案对比

| 方案 | 7×24 采集（记录虚空上舰） | 成本 | Cookie 直连 | 适用场景 |
| :--- | :--- | :--- | :--- | :--- |
| **[桌面客户端](/docs/getting-started/client-guide)** | 需电脑开机 | 免费 | 支持（扫码 / CookieCloud） | 常规主播，同时需要推流码开播、透明浮窗、自动操作与 VTS 联动 |
| **雨云云应用（推荐云端）** | 支持 | 约 4–5 元/月 | 支持（CookieCloud） | 希望低成本、免运维实现全天候采集的主播或公会 |
| **OBS 浏览器源 / 网页挂机** | 仅开启 OBS / 网页时 | 免费 | 不支持（仅开放平台） | 只在开播时段采集、不想安装任何本地程序 |
| **Docker 部署** | 支持 | 自有服务器 / NAS | 支持 | 已有 VPS / NAS 且熟悉 Docker 的用户或公会技术人员 |
| **Zeabur / Koyeb** | 支持（免费额度受限） | 免费起 / 约 5 美元/月 | 支持 | 已有对应海外托管平台账号或信用卡的用户 |

<DocCallout type="info" title="服务器地域建议">
  自托管或选择云应用地域时，优先选择可稳定连接 B站服务器的地区（<strong>国内、香港、台湾、日本</strong>等），欧美节点可能出现频繁断连。
</DocCallout>

## 连接模式、环境变量与配置文件

独立版 EventFetcher 支持两种连接直播间的方式：

* **开放平台模式（默认，不配置 Cookie）**：使用你在控制面板绑定的身份码通过 B站开放平台连接。B站开放平台不提供观众真实 UID，因此仅能记录昵称与头像，无法获取观众 UID 或跳转个人空间。
* **Cookie 直连模式（推荐搭配 CookieCloud）**：使用 B站账号 Cookie 直接连接直播间，完整覆盖开放平台能力并可获取观众真实 UID。**用于提供 Cookie 的 B站账号不需要是绑定的主播账号**。

### 支持的环境变量

| 环境变量 | 是否必填 | 说明 |
| :--- | :--- | :--- |
| `VTSURU_TOKEN` | 必填 | 在控制面板（`/manage`）复制的个人 Token；支持同时监听多个直播间，多个 Token 使用英文逗号 `,` 分隔 |
| `COOKIE_CLOUD` | 可选（推荐） | CookieCloud 凭据，格式为 `KEY@PASSWORD`（用户 Key + `@` + 端到端加密密码） |
| `COOKIE_CLOUD_HOST` | 可选 | 自定义 CookieCloud 服务端地址（独立版未填写时默认 `https://cookie.suki.club/`） |
| `BILI_COOKIE` | 可选（不推荐） | 直接填写明文 B站 Cookie；由于 Cookie 会刷新过期且无法自动更新，建议使用 CookieCloud 替代 |
| `PORT` | 可选 | 监听 HTTP 健康检查端口（访问返回 `VTsuruEventFetcher`），供云平台探活使用 |

### 配置文件（`config.json`）

本地运行模式下，可在程序同目录放置 `config.json`（**环境变量优先级高于配置文件**）：

```json
{
  "Token": "",
  "CookieCloudKey": "",
  "CookieCloudPassword": "",
  "CookieCloudHost": "",
  "Cookie": ""
}
```

## CookieCloud 配置指南

[CookieCloud](https://github.com/easychen/CookieCloud) 是开源的浏览器 Cookie 同步扩展，采用**端到端 AES 加密**将浏览器登录态同步至中转服务端，服务端与 VTsuru 均无法读取明文 Cookie。无论使用 [桌面客户端](/docs/getting-started/client-guide) 还是云端自托管 EventFetcher，均推荐使用它保持 B站凭据长期有效。

<DocSteps>
  <DocStep title="登录 B站并安装浏览器扩展" badge="Chrome / Edge">
    先在常用浏览器中登录用于采集的 B站账号（不要求是主播本人账号），随后安装 CookieCloud 扩展：<a href="https://chrome.google.com/webstore/detail/cookiecloud/ffjiejobkoibkjlhjnlgmcnnigeelbdl" target="_blank" rel="noopener noreferrer">Chrome 商店</a> 或 <a href="https://microsoftedge.microsoft.com/addons/detail/cookiecloud/bffenpfpjikaeocaihdonmgnjjdpjkeo" target="_blank" rel="noopener noreferrer">Edge 扩展商店</a>，并将扩展图标固定到地址栏右侧。
  </DocStep>
  <DocStep title="填写扩展配置并保存" badge="端到端加密">
    点击扩展图标，按下方参数填写后点击右下角「保存」；务必妥善记录 <strong>用户 KEY</strong> 与 <strong>端到端加密密码</strong>。
  </DocStep>
  <DocStep title="填入采集端" badge="同步生效">
    在桌面客户端「账号与凭据」分别填入 <code>Key</code>、<code>Password</code> 与 <code>Host</code>；在雨云、Docker 等独立版部署中，将环境变量 <code>COOKIE_CLOUD</code> 设为 <code>KEY@PASSWORD</code>。
  </DocStep>
</DocSteps>

| 扩展配置项 | 推荐值 | 说明 |
| :--- | :--- | :--- |
| 工作模式 | 保持默认 | 上传至服务器 |
| 服务器地址 | `https://cookie.vtsuru.live` 或 `https://cookie.suki.club` | 桌面客户端默认 `https://cookie.vtsuru.live`，独立版 EventFetcher 默认 `https://cookie.suki.club`；也可填自建地址，需确保扩展与采集端指向同一服务端 |
| 用户 KEY（`KEY`） | 自动生成 | 与加密密码一同保存 |
| 端到端加密密码（`PASSWORD`） | 点击自动生成 | 请勿泄露给他人 |
| 同步时间间隔 | `5` | 单位分钟，按需设置 |
| 是否同步 Local Storage | **否** | 仅需同步 Cookie 即可 |
| 同步域名关键词 | `bilibili.com` | 仅同步 B站域名下的 Cookie |
| 黑名单 | 留空 | 无需修改 |

<DocCallout type="warning" title="凭据安全提示">
  请勿将用户 KEY 或端到端加密密码分享给陌生人。如怀疑密钥泄露，请立即在 CookieCloud 浏览器扩展中重新生成密钥并更新对应部署配置。
</DocCallout>

## 方式一：雨云云应用部署（推荐 7×24）

通过雨云云应用可在云端 7×24 小时托管 EventFetcher，无需自行维护服务器，单直播间费用约 **4–5 元/月**（按实际流量略有波动，如单间约 4.25 雨点/月，1 元 = 1 雨点）。

<DocSteps>
  <DocStep title="打开应用详情页并注册登录" badge="官方应用模板">
    前往 <a href="https://app.rainyun.com/apps/rca/store/6248?ref=12089" target="_blank" rel="noopener noreferrer">雨云 VTsuruEventFetcher 应用页面</a> 注册并登录账号。
  </DocStep>
  <DocStep title="直接在应用详情内创建实例" badge="免预建项目">
    点击「立即安装」，直接在应用详情页面内创建新实例即可，<strong>无需提前前往项目管理页单独新建实例再添加应用</strong>。节点优先选择国内地域；<strong>如果国内容量不足，可以直接切换选择香港节点</strong>，同样能够稳定连接 B站。
  </DocStep>
  <DocStep title="填写 Token 与 CookieCloud 并调整资源" badge="支持多主播">
    在安装选项中填入从控制面板获取的 <code>VTsuru Token</code>（多直播间用英文逗号分隔）以及可选的 <code>CookieCloud</code>（格式 <code>KEY@PASSWORD</code>）。默认资源约可同时采集 10–20 个直播间（视弹幕量而定）；如需承载更多直播间，可将 CPU 限制提升至 1–2 核、内存提升至 512 MB。
  </DocStep>
  <DocStep title="查看日志确认在线" badge="验收">
    安装完成后进入项目详情查看运行日志，确认出现已连接 VTsuru 服务器与对应直播间记录后，返回本站控制面板（<code>/manage</code>）即可看到采集状态变为在线。
  </DocStep>
</DocSteps>

## 方式二：作为 OBS 浏览器源（免费 / 极简）

如果只需要在开播打开 OBS 期间采集弹幕，可直接添加一个浏览器源，无需安装任何本地或云端程序：

<DocSteps>
  <DocStep title="复制个人 Token" badge="必需">
    前往控制面板（<code>/manage</code>），点击 Token 右侧查看按钮并复制。
  </DocStep>
  <DocStep title="在 OBS 中添加浏览器源" badge="上屏或隐藏">
    在 OBS 新建「浏览器」来源，URL 填入 <code>https://vtsuru.live/obs/web-fetcher?token=你的Token</code>（如需查看房间号与重连次数，可在末尾追加 <code>&amp;hud=1</code>），并<strong>取消勾选</strong>「不可见时关闭源」。
  </DocStep>
  <DocStep title="确认绿点并按需隐藏" badge="生效">
    画面出现<strong>绿色圆点</strong>即表示连接正常（红色表示未连接）。确认连上后可将此来源隐藏或移至画布外，不影响后台采集。
  </DocStep>
</DocSteps>

<DocCallout type="tip" title="也可直接用浏览器标签页挂机">
  上述链接同样可以在普通电脑浏览器中直接打开保持运行；注意浏览器源方式不支持 Cookie 直连，且关闭 OBS 或网页后即停止采集，无法记录下播后的虚空上舰。
</DocCallout>

## 方式三：Docker 部署（自有服务器 / NAS）

官方镜像地址为 `ghcr.io/megghy/vtsuru-event-fetcher:latest`，适合自有 VPS、家庭服务器或 NAS 长期运行：

```bash
# 1. 开放平台模式（无需 B站 Cookie）
docker run -d \
  --name vtsuru-fetcher \
  --restart unless-stopped \
  -e VTSURU_TOKEN="你的Token" \
  ghcr.io/megghy/vtsuru-event-fetcher:latest

# 2. CookieCloud 直连模式（推荐）
docker run -d \
  --name vtsuru-fetcher \
  --restart unless-stopped \
  -e VTSURU_TOKEN="你的Token" \
  -e COOKIE_CLOUD="你的KEY@你的PASSWORD" \
  ghcr.io/megghy/vtsuru-event-fetcher:latest
```

* 同时采集多个直播间时，将 `VTSURU_TOKEN` 设为多个 Token 用英文逗号分隔即可。
* 若使用自建 CookieCloud 服务，额外追加 `-e COOKIE_CLOUD_HOST="https://你的域名"`。
* 执行 `docker logs -f vtsuru-fetcher` 检查日志，看到已连接 VTsuru 服务器与直播间即启动成功。

## 方式四：Zeabur 与 Koyeb 托管部署

### Zeabur 一键模板

可使用社区维护的一键模板（由 `@w2lyforever` 提供）：[zeabur.com/templates/2QHBXD](https://zeabur.com/templates/2QHBXD)。注册登录后点击右上角 **Deploy**，填入 `VTSURU_TOKEN` 与可选的 CookieCloud 凭据并确认即可。

> Zeabur 免费试用额度仅支持运行约 24 小时后销毁，如需长期 7×24 运行请升级其付费套餐（约 5 美元/月）或改用雨云云应用。

### Koyeb 部署

Koyeb 提供免费套餐（部分账号可能触发 1 美元海外信用卡预授权验证并退还），适合熟悉海外托管平台的用户：

1. 注册登录 [Koyeb](https://app.koyeb.com/auth/signup)，点击 **Create App** 并选择 **Docker**。
2. 镜像填入 `ghcr.io/megghy/vtsuru-event-fetcher:latest`。
3. 在 **Environment variables** 添加 `VTSURU_TOKEN`，按需添加 `COOKIE_CLOUD`（格式 `KEY@PASSWORD`）或 `BILI_COOKIE`；如需 HTTP 健康检查，添加 `PORT=3000` 并将 **Health checks** 的 Protocol 设为 `HTTP`。
4. 地区若遇到 Frankfurt 异常可切换至 `wdc` 等可用区域，点击 **Deploy** 完成部署。

<DocCallout type="warning" title="Koyeb 更新容器时切勿直接 Redeploy">
  Koyeb 直接 Redeploy 时旧容器连接可能不会立即断开，容易触发重复连接判定。如需更新镜像，请前往 <strong>Settings → Danger Zone</strong> 先执行 <strong>Pause</strong>，待停止后再点击 <strong>Resume</strong>。
</DocCallout>

## 旧版 Windows 本地服务（不再推荐）

早期通过 [VtsuruEventFetcher.Net Releases](https://github.com/Megghy/VtsuruEventFetcher.Net/releases) 下载压缩包并运行 `注册服务.bat` 将程序注册为 Windows 后台服务的方案，现已由功能更完整且免装运行库的 [VTsuru 桌面客户端](/docs/getting-started/client-guide) 取代，不再推荐新用户使用。

若确有 Windows 无界面后台服务需求，需注意：

* 需安装对应版本的 `.NET` 运行环境（最新源码目标框架为 `.NET 11`），解压后不可随意移动目录（移动前须卸载并重新注册服务）。
* 首次运行后会生成 `config.json`；每次修改 Token 或 CookieCloud 配置后，均需以管理员权限重新启动服务。

<DocActionBar
  title="前往控制面板获取 Token"
  description="在管理面板完成 B站账号绑定、填写身份码并复制个人 Token，即可开始部署。"
  route-name="manage-index"
  button-text="打开管理面板"
/>
