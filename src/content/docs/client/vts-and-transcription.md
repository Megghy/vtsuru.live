---
title: VTS 联动与本地语音转写
description: 在桌面客户端触发 VTube Studio 表情、热键与机位，并通过本地语音转写生成 OBS 实时字幕与场次文稿。
category: client
order: 2
tags:
  - VTube Studio
  - VTS
  - 语音转写
  - 同传字幕
  - 场次复盘
manageRoute: client-vts
manageLabel: 查看 VTS 控制界面
---

VTube Studio 联动与本地语音转写依赖本机硬件或本地进程，因此集成在桌面客户端中提供。

<DocFigure
  src="/docs-images/client-vts.png"
  title="客户端 · VTube Studio 控制中心"
  badge="实机界面"
  caption="直连本机 VTS WebSocket，将常用表情、热键、宏、机位预设或滤镜集中到操作台切换"
/>

## 1. VTube Studio 控制（`/client/vts`）

连接本机运行中的 VTube Studio（开启 API 插件端口并完成一次授权）后，支持以下操作：

* **可视化热键与表情面板**：读取模型内配置的全部热键、表情与动作，直接点击触发。
* **联动 OBS 场景编辑器**：配合 OBS 场景编辑器的 `vts-preset` 模式，切换子场景时自动切换对应的 VTS 机位与表情宏。
* **联动自动操作与礼物**：将 VTS 热键作为动作节点，收到特定礼物或弹幕时自动触发模型表情或特效。

## 2. 本地语音转写与字幕（`/client/transcription`）

* **本机识别**：直接采集麦克风音频在本地执行语音识别，不向第三方转录云服务上传原始录音。
* **推送 OBS 字幕条**：开启后，识别结果实时滚动显示在 OBS 组件库的 **实时语音字幕条（`subtitle`）** 上。
* **保存为场次文稿**：下播后，带时间戳的语音转写文稿将自动归档至对应 **直播记录** 场次详情中，支持按关键词检索定位。

<DocActionBar
  title="查看 VTS 控制面板"
  description="检查 VTS 连接状态与热键映射（完整控制需在桌面客户端运行）。"
  route-name="client-vts"
  button-text="查看 VTS 控制面板"
/>
