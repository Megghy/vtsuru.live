---
title: PNGTuber 与多人连麦头像
description: 支持音频驱动双态/四态反应立绘、表情热键、模型包导入导出，以及 6 位房间码多人联动同屏。
category: obs
order: 4
tags:
  - PNGTuber
  - 反应立绘
  - 多人联动
  - 语音头像
manageRoute: manage-obsStore
manageLabel: 在组件库打开 PNGTuber
---

无需配置面捕软件或 Live2D 模型时，可使用 **PNGTuber 反应立绘** 或 **Voice Avatars（多人连麦头像）** 作为直播间虚拟形象组件。

<DocFigure
  src="/docs-images/pngtuber-manage.png"
  title="PNGTuber 反应立绘控制台"
  badge="实机界面"
  caption="支持调节开口/闭口阈值、噪声抑制与麦克风增益，右侧透明棋盘格实时预览状态并支持 6 位房间码多人联动"
/>

## PNGTuber 反应立绘

* **双态 / 四态图驱动**：根据麦克风音量阈值实时切换闭嘴、张嘴、眨眼等立绘状态，支持轻微弹跳与呼吸动效。
* **多表情组与全局热键**：可预设多组表情与配饰，在直播或游戏过程中通过快捷键切换。
* **模型包导入导出**：整套立绘、参数与表情配置支持打包导出备份或分享。
* **6 位房间码多人同屏**：多名主播输入同一 6 位房间码，即可将各自的立绘汇集至同一 OBS 画面中，说话时自动高亮跳动。

<DocCallout type="info" title="网页端与桌面客户端热键差异">
  普通浏览器控制台失去焦点（如全屏游戏时）无法响应键盘热键。如需在游戏全程通过快捷键切换 PNGTuber 表情，请在<strong>桌面客户端 → PNGTuber</strong> 中使用系统级全局快捷键。
</DocCallout>

## Voice Avatars（多人连麦头像）

多人联机或连麦企划无需完整立绘时，可使用 **Voice Avatars**：上传或拉取参与者头像，组件将按各自说话音量高亮边框并触发轻微弹跳。

<DocActionBar
  title="打开 OBS 组件库"
  description="在组件库中选择 PNGTuber 或 Voice Avatars 进行配置。"
  route-name="manage-obsStore"
  button-text="打开 OBS 组件库"
/>
