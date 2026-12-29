---
title: 5 分钟快速上手
description: 绑定 B站身份、接通直播间事件，并将第一个 VTsuru 浏览器源添加到 OBS。
category: getting-started
order: 1
badge: 必读
tags:
  - 快速开始
  - OBS
  - 身份码
  - Token
  - 短链别名
  - 互动黑名单
manageRoute: manage-index
manageLabel: 进入管理面板
updatedAt: '2026-12-29'
---

VTsuru 采用三层分工：**在网页工作台配置样式与规则，在 OBS 中添加浏览器源链接，按需通过桌面客户端补充本地硬件与推流能力。**

按以下三个步骤操作，即可将第一个透明 OBS 组件接入直播画面。

<DocFigure
  title="VTsuru 整体工作流架构"
  badge="原理示意"
  caption="网页后台负责配置与样式，OBS 通过浏览器源渲染透明画面，桌面客户端负责本地语音、推流与 VTube Studio 桥接"
>
  <svg viewBox="0 0 760 210" class="w-full h-auto" role="img" aria-label="VTsuru 工作流架构图">
    <rect x="16" y="28" width="210" height="154" rx="12" fill="var(--card)" stroke="var(--border)" stroke-width="1.5" />
    <text x="121" y="60" text-anchor="middle" font-size="13" font-weight="700" fill="var(--foreground)">1. 网页工作台 (/manage)</text>
    <text x="121" y="88" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">绑定 B站身份与直播间</text>
    <text x="121" y="108" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">配置弹幕机 / 组件 / 积分规则</text>
    <text x="121" y="128" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">编排 OBS 多场景与个人主页</text>
    <rect x="46" y="144" width="150" height="24" rx="6" fill="var(--brand-soft)" />
    <text x="121" y="160" text-anchor="middle" font-size="11" font-weight="600" fill="var(--brand)">云端实时同步配置</text>
    <path d="M232 105 L272 105" stroke="var(--brand)" stroke-width="2" stroke-dasharray="4 3" />
    <polygon points="272,100 282,105 272,110" fill="var(--brand)" />
    <rect x="286" y="28" width="210" height="154" rx="12" fill="var(--card)" stroke="var(--brand)" stroke-width="1.5" />
    <text x="391" y="60" text-anchor="middle" font-size="13" font-weight="700" fill="var(--foreground)">2. OBS 浏览器源 (/obs)</text>
    <text x="391" y="88" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">复制组件 URL 添加到 OBS</text>
    <text x="391" y="108" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">透明背景实时渲染互动画面</text>
    <text x="391" y="128" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">支持单源多场景切换</text>
    <rect x="316" y="144" width="150" height="24" rx="6" fill="var(--muted)" />
    <text x="391" y="160" text-anchor="middle" font-size="11" font-weight="600" fill="var(--foreground)">保存样式后自动更新</text>
    <path d="M502 105 L542 105" stroke="var(--muted-foreground)" stroke-width="2" stroke-dasharray="4 3" />
    <polygon points="542,100 552,105 542,110" fill="var(--muted-foreground)" />
    <rect x="556" y="28" width="188" height="154" rx="12" fill="var(--card)" stroke="var(--border)" stroke-width="1.5" />
    <text x="650" y="60" text-anchor="middle" font-size="13" font-weight="700" fill="var(--foreground)">3. 桌面客户端 (可选)</text>
    <text x="650" y="88" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">开播与获取推流码</text>
    <text x="650" y="108" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">自动回复 / 感谢 / 签到脚本</text>
    <text x="650" y="128" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">本地语音转写 &amp; VTS 联动</text>
    <rect x="580" y="144" width="140" height="24" rx="6" fill="var(--muted)" />
    <text x="650" y="160" text-anchor="middle" font-size="11" font-weight="600" fill="var(--foreground)">本地硬件与 RPC 桥接</text>
  </svg>
</DocFigure>

<DocFigure
  src="/docs-images/manage-dashboard.png"
  title="管理面板（/manage）实机界面"
  badge="工作台总览"
  caption="在管理面板查看常用快捷入口、B站绑定状态、身份码连接情况与事件采集状态"
/>

## 接入步骤

<DocSteps>
  <DocStep title="登录并绑定 B站身份" badge="必需">
    进入管理面板后，按提示扫码或通过弹幕验证绑定 B站账号。绑定完成后将分配专属个人主页地址（如 <code>https://vtsuru.live/@你的用户名</code>），统一承载个人介绍、歌单与提问箱。
  </DocStep>
  <DocStep title="填写直播间身份码" badge="关键">
    在管理面板填写直播间身份码以接入弹幕、礼物、SC 与大航海事件流。弹幕机、点歌、积分商城、排队与投票均依赖该事件流运行。
  </DocStep>
  <DocStep title="将浏览器源链接添加至 OBS" badge="上屏">
    在弹幕机、OBS 场景编辑器或任意 OBS 组件配置页复制专属链接，于 OBS 中新建「浏览器」来源并粘贴。所有 <code>/obs/*</code> 与 <code>/obs-store/*</code> 页面均默认透明背景，无需手动编写背景样式。
  </DocStep>
</DocSteps>

## OBS 浏览器源推荐设置

| 设置项 | 推荐配置 | 说明 |
| :--- | :--- | :--- |
| 宽度 / 高度 | 与画布一致（如 `1920 × 1080`）或组件推荐尺寸 | 场景编辑器建议设为 `1920 × 1080` |
| 自定义 CSS | **清空** | 页面自带透明背景，保留 OBS 默认 CSS 可能覆盖样式 |
| 不可见时关闭源 | **取消勾选** | 避免切换场景时断开 WebSocket 并重新建立连接 |
| 通过 OBS 控制音频 | 读弹幕或点播组件建议勾选 | 可在 OBS 混音器中单独调节音量 |

<DocCallout type="warning" title="录屏或截屏时注意保护 Token 链接">
  浏览器源链接包含个人鉴权 Token，录屏或演示配置时请勿完整展示链接内容。若不慎泄露，可返回管理面板重置 Token。
</DocCallout>

## 账号与全局设置

管理面板首页（`/manage`）顶部提供「总览与账号」「功能与通知」「互动黑名单」「账号安全」四个标签页：

- **个人主页短链别名与首页推荐**：对外个人主页地址为 `/@站内用户名` 或 `/@短链别名`（非 B站昵称）。在「总览与账号」可设置 2–32 位字母或数字短链别名，也可控制是否允许在网站首页推荐中展示。
- **模块开关与通知**：在「功能与通知」（`/manage?tab=setting`）可独立启停歌单、日程、提问箱、积分与公开统计等模块，并配置新提问与兑换订单的邮件提醒。
- **全局互动黑名单**：在「互动黑名单」（`/manage?tab=blacklist`）可按 B站 UID 或站内用户 ID 屏蔽指定用户参与站内互动，该列表与提问箱、讨论区、点歌机各自内部的黑名单相互独立。
- **文件存储与工单反馈**：默认提供 5 GB 文件存储配额，也可在「账号安全」中接入自有 S3 兼容对象存储或 WebDAV。问题排查与功能建议可通过侧栏「工单」（`/manage/feedback`）提交。

<DocActionBar
  title="检查工作台连接状态"
  description="查看 B站绑定、身份码连接状态并复制浏览器源链接。"
  route-name="manage-index"
  button-text="打开管理面板"
/>
