---
title: 桌面客户端与事件采集指南
description: 安装并配置 VTsuru 桌面客户端，了解开放平台与直接连接模式差异、B站扫码与 CookieCloud 凭据同步，以及本地事件采集与后台运行设置。
category: getting-started
order: 2
badge: 推荐
tags:
  - 桌面客户端
  - EventFetcher
  - 事件采集
  - 开放平台
  - 直接连接
  - CookieCloud
  - 推流码
  - 透明浮窗
  - 粉丝查看
manageRoute: client-index
manageLabel: 预览客户端界面
updatedAt: '2026-12-29'
---

网页端已覆盖绝大多数 OBS 组件与个人主页能力；涉及**稳定后台采集事件、获取推流码开播、单屏游戏置顶透明浮窗、自动回复与感谢、本地语音转写、直连 VTube Studio 或本机 OBS** 等需要系统级权限的场景，推荐使用基于 Tauri 的 VTsuru 桌面客户端。

<DocActionBar
  title="下载 VTsuru 桌面客户端"
  description="自动识别 Windows / macOS / Linux，提供国内加速节点高速直连与 SHA-256 校验。"
  route-name="client-download"
  button-text="前往下载页面"
/>

## 适用场景与特点

相比纯网页端或早期独立部署的控制台版 EventFetcher，桌面客户端直接在主播本机运行：

* **免折腾部署**：下载安装并登录 VTsuru 账号即可使用，支持软件内自动检查与更新，无需配置服务器或环境变量。
* **灵活登录 B站凭据**：支持 B站 App 扫码登录与 CookieCloud 云端同步；用于事件采集和自动发弹幕的账号**不要求必须是绑定的主播账号**（仅开播关播、修改标题分区、禁言与房管操作需要主播或房管权限）。
* **功能一体化**：除事件采集外，内置自动操作、弹幕签到、置顶透明弹幕/礼物浮窗、推流码开播管理、VTS 联动与本地语音转写。
* **运行前提**：采集与自动操作依赖本地进程，如果需要 24 小时持续记录非直播时段事件（如虚空上舰），需保持电脑开机并让客户端在系统托盘后台运行；若希望电脑关机也持续采集，可改用 [EventFetcher 7×24 云端与自托管部署](/docs/getting-started/event-fetcher-deploy)（如雨云云应用或 Docker，注意勿与桌面客户端同时开启采集）。

## 安装与首次上手

<DocSteps>
  <DocStep title="下载并安装客户端" badge="推荐国内直连">
    前往站内 <a href="/download">下载页面</a> 获取对应系统的安装包（Windows 推荐 <code>.exe</code> / <code>.msi</code>，macOS 按芯片选择 Apple Silicon 或 Intel <code>.dmg</code>，Linux 提供 <code>.AppImage</code> / <code>.deb</code> / <code>.rpm</code>）。如需对照原包，也可从 <a href="https://github.com/Megghy/vtsuru-fetcher-client/releases" target="_blank" rel="noopener noreferrer">GitHub Releases</a> 获取。
  </DocStep>
  <DocStep title="登录 VTsuru 账号" badge="同步配置">
    启动客户端后登录你的 VTsuru 账号，客户端将自动关联你已绑定的 B站直播间与云端配置。
  </DocStep>
  <DocStep title="按需绑定 B站凭据" badge="直连 / 自动回复">
    若仅需基础弹幕采集，可直接以「开放平台」模式运行；如需<strong>直接连接弹幕流、发送自动回复/上舰私信、获取推流码开播或房管场控</strong>，请前往客户端左侧「账号与凭据」（<code>/client/accounts</code>）扫码登录或配置 CookieCloud。
  </DocStep>
</DocSteps>

## 核心能力导航

1. **事件采集（EventFetcher）**：持续监听弹幕、礼物、醒目留言、大航海、关注与入场事件并同步至云端，驱动站内数据分析、积分商城与互动玩法。
2. **[自动操作与流程编排](/docs/client/auto-action)**：基于事件触发自动回复、礼物/SC 感谢、上舰私信发礼品码、弹幕签到、定时播报及 OBS / VTS 多步联动。
3. **[开播管理、透明浮窗与多账号池](/docs/client/live-and-windows)**：无需运行官方直播姬即可获取推流码用 OBS 开播；提供防捕捉置顶透明弹幕窗与礼物排行窗（类似弹幕姬），并支持托管多个 B站辅助账号分流发言。
4. **[VTS 联动与本地语音转写](/docs/client/vts-and-transcription)**：直连本机 VTube Studio 热键与表情，并在本机执行麦克风语音转写推送至 OBS 字幕条。
5. **[本地 RPC 桥接](/docs/dev/client-rpc)与粉丝查看**：在 `127.0.0.1:19304` 为网页端 OBS 场景编辑器与自定义页面提供本地连接；内置「粉丝查看」按粉丝量排序筛选关注者与大航海/粉丝牌记录。

## B站账号登录与 CookieCloud 同步

B站主凭据、自动化多账号池与网易云音乐凭据已统一收敛至客户端 **账号与凭据（`/client/accounts`）** 页面。所有第三方平台 Cookie 均保存在本机，不会明文上传至 VTsuru 服务端。

### 方式一：B站扫码登录

在「账号与凭据 → 主播主凭据」中点击扫码登录，使用 B站手机 App 扫描二维码即可自动保存并校验凭据有效性。

### 方式二：CookieCloud 云端同步

如果你已在浏览器使用 CookieCloud 维护 B站登录态（浏览器扩展安装与详细配置见 [CookieCloud 配置指南](/docs/getting-started/event-fetcher-deploy#cookiecloud-配置指南)），可在同一页面的 **Cookie Cloud 配置** 卡片中填写以下参数并保存：

| 配置项 | 说明 |
| :--- | :--- |
| `Key` | CookieCloud 插件生成的用户 Key |
| `Password` | CookieCloud 端对端加密密码 |
| `Host`（可选） | CookieCloud 服务端地址，默认 `https://cookie.vtsuru.live`，可替换为自建地址 |

保存后可使用卡片下方的「从云端同步 Cookie」和「检查 Cookie 状态」手动验证，或在页面顶部点击「一键巡检所有凭据」批量检测主号与多账号池状态。

<DocCallout type="info" title="CookieCloud 与扫码登录的覆盖关系">
  配置并启用 CookieCloud 后，原有扫码登录保存的主凭据将被覆盖。若需切回纯扫码登录，先在卡片中点击「清除配置」再重新扫码即可。
</DocCallout>

## 事件采集面板与连接模式

在客户端左侧进入 **事件采集（`/client/fetcher`）**，顶部提供全局 **采集开关**（停用后停止事件采集与上传，历史统计仍可查看）以及 **重启连接**（连接异常或切换模式后可强制断开重连）。

<DocFigure
  src="/docs-images/client-fetcher.png"
  title="桌面客户端 · 事件采集中心"
  badge="实机界面"
  caption="支持开放平台与直接连接双模式，实时监控长连接心跳、采集统计与底部透明浮窗快捷开关"
/>

### 开放平台 vs 直接连接

| 连接模式 | 是否需要 B站 Cookie | 可采集信息与能力边界 | 适用场景 |
| :--- | :--- | :--- | :--- |
| **开放平台（OpenLive）** | 不需要 | 稳定接收弹幕、礼物、SC、大航海等核心事件；**无法获取观众真实 UID**，因此依赖 UID 的自动操作（**发送 B站私信、禁言触发用户**）不可用 | 仅需记录数据、OBS 弹幕机或无需发私信/禁言的轻量使用 |
| **直接连接** | 需要有效主凭据 | 可获取完整事件与观众真实 UID，支持上舰私信感谢、禁言场控等全部互动能力 | 需要上舰私信礼品码、房管场控或完整观众信息的常规直播 |

<DocCallout type="warning" title="推荐开启「无凭据时自动回退开放平台」">
  在「连接与诊断 → 采集模式与凭据」中开启该选项后，客户端启动时若检测到主凭据未登录或已失效，会自动切换至开放平台模式，避免开播期间采集完全中断。
</DocCallout>

### 面板标签页说明

* **连接与诊断**：切换弹幕客户端模式、管理自动回退开关，并查看实时运行状态、连接服务地址、运行时长与直播间当前信息。
* **统计与历史**：查看今日各类型事件接收计数与每日采集趋势统计。

## 后台常驻、更新与问题排查

在客户端左侧进入 **设置（`/client/settings`）** 可调整长期运行体验与排查工具：

* **常规设置**：支持「开机时自动启动应用」「开机自启后最小化到托盘」「点击窗口关闭按钮最小化到系统托盘」，以及 **界面卡死时自动重载（看门狗自愈）**——主界面连续 30 秒未响应心跳时自动重载恢复采集服务。
* **系统通知**：可按事件类型独立开启桌面提醒（提问箱、积分兑换、弹幕断连、私信/弹幕发送失败、B站 Cookie 失效、开播/下播与版本更新），支持仅后台静默推送与提示音音量调节。
* **数据备份与诊断日志**：在「数据备份」导出或恢复本机配置；在「诊断与日志」查看运行日志并一键导出脱敏诊断包（自动遮罩 Cookie、Token 等敏感字段）。
* **关于程序与更新**：查看当前版本号并点击「检查更新」自动下载安装新版本。

<DocCallout type="info" title="开源仓库与问题反馈">
  桌面客户端原生壳与前端界面均已开源：
  <br />
  • 客户端原生程序：<a href="https://github.com/Megghy/vtsuru-fetcher-client" target="_blank" rel="noopener noreferrer">github.com/Megghy/vtsuru-fetcher-client</a>
  <br />
  • 客户端界面代码：<a href="https://github.com/Megghy/vtsuru.live/tree/master/src/apps/client" target="_blank" rel="noopener noreferrer">github.com/Megghy/vtsuru.live/tree/master/src/apps/client</a>
  <br />
  使用过程中遇到异常或有功能建议，可通过站内 <a href="/manage/feedback">工单反馈</a> 或加入官方 QQ 交流群 <code>873260337</code> 反馈。
</DocCallout>

<DocActionBar
  title="预览客户端界面布局"
  description="客户端复用站点前端界面，网页端可浏览布局（推流与本地硬件控制仅在桌面客户端可用）。"
  route-name="client-index"
  button-text="查看客户端首页"
/>
