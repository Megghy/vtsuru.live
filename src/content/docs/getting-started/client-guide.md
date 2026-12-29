---
title: 桌面客户端与事件采集指南
description: 使用桌面客户端获取推流码开播，并运行本地事件采集、透明弹幕浮窗与粉丝查看。
category: getting-started
order: 2
badge: 推荐
tags:
  - 桌面客户端
  - EventFetcher
  - 推流码
  - 透明浮窗
  - 粉丝查看
manageRoute: client-index
manageLabel: 预览客户端界面
---

网页端覆盖大多数 OBS 组件与个人主页能力；涉及**获取推流码开播、单屏游戏置顶透明浮窗、本地语音转写、直连 VTube Studio 或本机 OBS** 等需要系统级权限的场景，需使用基于 Tauri 的 VTsuru 桌面客户端。

<DocActionBar
  title="下载 VTsuru 桌面客户端"
  description="支持 Windows / macOS / Linux，提供国内加速节点与 SHA-256 校验。"
  route-name="client-download"
  button-text="前往下载页面"
/>

## 核心能力

1. **获取推流码开播**：在客户端内修改标题、分区与封面，启动直播后获取推流地址与推流码并直接供 OBS 推流，无需运行官方直播姬。
2. **事件采集**：建立直播间长连接，将弹幕、礼物、醒目留言、入场、关注与大航海事件实时分发至自动操作规则、透明浮窗及云端同步。
3. **置顶透明浮窗**：提供独立置顶的透明弹幕窗与礼物/高能排行窗，适配单屏游戏直播场景。
4. **本地 RPC 桥接与粉丝查看**：供网页端 OBS 场景编辑器直连本机 OBS WebSocket；并在「粉丝查看」中按粉丝量排序筛选关注者与大航海/粉丝牌记录。

<DocCallout type="info" title="多账号与凭据管理">
  在「账号与凭据」页面可统一管理主播主账号与多个辅助 B站账号 Cookie（如助手号专门用于发送自动回复弹幕），避免账号混用。
</DocCallout>

<DocFigure
  src="/docs-images/client-fetcher.png"
  title="桌面客户端 · 事件采集中心"
  badge="实机界面"
  caption="支持开放平台与直接连接双模式，实时监控长连接心跳、采集统计与底部透明浮窗快捷开关"
/>

## 事件采集面板说明

在客户端左侧进入 **事件采集**，主要包含三个标签页：

* **连接设置**：确认绑定的 B站凭据有效、直播间状态正常，以及是否将采集事件自动同步至云端。
* **监控与统计**：查看今日弹幕数、礼物流水与长连接心跳状态，辅助判断断连原因。
* **系统与诊断**：查看本地运行日志并导出排查信息。

<DocActionBar
  title="预览客户端界面布局"
  description="客户端复用站点前端界面，网页端可浏览布局（推流与本地硬件控制仅在桌面客户端可用）。"
  route-name="client-index"
  button-text="查看客户端首页"
/>
