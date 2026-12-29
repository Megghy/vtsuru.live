---
title: 直播中控台操作指南
description: 四栏可拖拽播控台，集中查看弹幕流、礼物与 SC、投票监控与专注虚化，支持 Alt+M 高光时刻打点。
category: live
order: 1
badge: 核心
tags:
  - 直播中控台
  - Alt+M
  - 专注模式
  - 多栏布局
manageRoute: live-dashboard
manageLabel: 打开直播中控台
---

**直播中控台（`/live-dashboard`）** 将直播过程中常用的监控面板整合在可拖拽调整分栏的全屏界面中。

<DocFigure
  src="/docs-images/live-dashboard.png"
  title="全屏直播中控台（/live-dashboard）"
  badge="实机界面"
  caption="顶部展示本场统计与高光打点按钮，下方多栏支持拖拽调宽、筛选隐藏与 Ctrl+F 检索"
/>

## 四栏布局与定制

* **独立分栏面板**：弹幕流、醒目留言与礼物、弹幕投票监控等栏目可拖动分隔条调整宽度，并按需显隐面板。
* **专注模式（局部虚化）**：临时将中控台画面展示给观众时，可开启专注虚化以遮罩敏感面板或局部用户信息。
* **右键快捷菜单**：在单条弹幕上右键可复制用户名、标记重点或执行快捷互动操作。

## 常用快捷键

| 快捷键 | 作用 | 说明 |
| :--- | :--- | :--- |
| `Alt + M` | **记录高光时刻** | 标记当前直播时间点，下播后可在「直播记录」中定位切片 |
| `1` ~ `4`（非输入状态下） | 切换面板显隐 | 适合窄视口快速调整显示栏目 |
| 工具栏导出 | 保存片段长图 | 将指定弹幕对话导出为长图 |

<DocCallout type="info" title="网页端与桌面客户端差异">
  网页端 <code>/live-dashboard</code> 与桌面客户端共享核心界面。桌面客户端额外支持<strong>直接发送弹幕回复</strong>、<strong>顶栏朗读状态控制</strong>与<strong>本地 OBS 速控</strong>。
</DocCallout>

<DocActionBar
  title="打开直播中控台"
  description="调整栏位宽度与面板显隐，布局偏好自动保存于本地。"
  route-name="live-dashboard"
  button-text="打开直播中控台"
/>
