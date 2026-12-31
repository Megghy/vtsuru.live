---
title: OBS 场景编辑器指南
description: 在网页画布中管理多场景、全局常驻层、原生 OBS 本地源分层顺序和 VTube Studio 机位联动。
category: obs
order: 1
badge: 核心
tags:
  - OBS 场景编辑器
  - VTube Studio
  - 夹心分层
  - 多场景
manageRoute: manage-obsSceneEditor
manageLabel: 打开场景编辑器
updatedAt: '2026-12-31'
---

**OBS 场景编辑器** 将多场景布局、OBS 组件与原生本地源集中到一个网页画布中编排。完成排版后，仅需在 OBS 中接入对应浏览器源即可同步画面。

<DocFigure
  src="/docs-images/obs-scene-editor.png"
  title="OBS 场景编辑器工作台（/manage/obs-scene-editor）"
  badge="实机界面"
  caption="左侧管理子场景与图层分组，中间拖拽排版，右侧调整分辨率、切场过渡与 OBS 原生滤镜"
/>

## 子场景与全局层

编辑器将画面拆分为两层结构：

1. **子场景（Scenes）**：对应不同直播时段的排版，如「开播待机」「杂谈闲聊」「游戏主画面」「歌回」。切换场景时对应布局整体切换。
2. **全局层（Global Layers）**：跨子场景常驻的画面元素（如台标、常驻歌名条、提醒框），无需在每个子场景中重复放置。

<DocCallout type="tip" title="分组（Group）与遮罩">
  图层较多时可通过 Group 折叠管理；任意图层均支持缩放、裁切、透明度以及圆角或异形遮罩，保存后 OBS 画面自动同步。
</DocCallout>

## 原生本地源与「夹心分层」

当需要将本地采集的 VTube Studio 模型或游戏窗口置于两层网页装饰之间（如：动态背景 → **模型/游戏画面** → 弹幕机与前景框）时，在子场景顶层添加 **`obs-source`（原生 OBS 源）** 图层作为分层边界即可：

<DocFigure
  title="夹心分层渲染示意图"
  badge="自动槽位分配"
  caption="编辑器按原生 OBS 源的位置切分网页渲染段，OBS 内自动排好 Z 轴顺序，切场不销毁浏览器源"
>
  <svg viewBox="0 0 720 200" class="w-full h-auto" role="img" aria-label="OBS 夹心分层示意图">
    <rect x="40" y="20" width="640" height="36" rx="8" fill="var(--brand-soft)" stroke="var(--brand)" stroke-width="1.2" />
    <text x="60" y="43" font-size="12" font-weight="600" fill="var(--brand)">最上层 Web 槽位 (slot=1)</text>
    <text x="660" y="43" text-anchor="end" font-size="11" fill="var(--muted-foreground)">弹幕机 · 前景边框 · 通知弹窗</text>
    <rect x="40" y="68" width="640" height="44" rx="8" fill="var(--card)" stroke="var(--foreground)" stroke-width="1.5" stroke-dasharray="5 3" />
    <text x="60" y="95" font-size="12" font-weight="700" fill="var(--foreground)">原生 OBS 本地源 (obs-source)</text>
    <text x="660" y="95" text-anchor="end" font-size="11" fill="var(--muted-foreground)">VTube Studio 虚拟形象 / 游戏画面 / 摄像头</text>
    <rect x="40" y="124" width="640" height="36" rx="8" fill="var(--muted)" stroke="var(--border)" stroke-width="1.2" />
    <text x="60" y="147" font-size="12" font-weight="600" fill="var(--foreground)">底层 Web 槽位 (slot=0)</text>
    <text x="660" y="147" text-anchor="end" font-size="11" fill="var(--muted-foreground)">动态背景 · 直播间底图 · 氛围特效</text>
    <text x="360" y="185" text-anchor="middle" font-size="11" fill="var(--muted-foreground)">无原生源时退化为单个浏览器源；存在原生源时由桌面客户端经 OBS WebSocket 自动排好层级顺序</text>
  </svg>
</DocFigure>

### 原生源控制模式

选中 `obs-source` 图层后，可在右侧检查器选择控制方式：

* **OBS Transform（默认）**：在网页画布中拖动、缩放或裁切该图层时，OBS 内对应来源将以中心对齐 `1:1` 同步变换。
* **VTS Preset（机位联动）**：OBS 源保持全屏铺满，每次切换子场景时，由桌面客户端本地 RPC 驱动 VTube Studio 切换对应的**机位预设、表情或热键/宏**。

<DocCallout type="warning" title="obs-source 放置限制">
  为确保 Z 轴切分顺序准确，<code>obs-source</code> 仅可置于子场景顶层，不可放入 Group 分组或全局层；自动排序与 VTS 联动需保持桌面客户端在线。
</DocCallout>

## 分支管理、版本历史与预览

每个场景项目独立维护分支与提交记录，互不影响线上播出画面：

* **草稿与发布分离**：「保存草稿」仅更新当前工作分支；点击「发布生效」后，OBS 中的浏览器源才会同步最新画面（开启「实时同步」后改动会自动发布）。
* **多分支与预览**：通过工具栏分支菜单可新建或切换试验分支，并生成短效预览链接在新标签页中核对效果。
* **版本历史**：打开「场景版本历史」可按项目、子场景与图层文件对比差异，支持从任意历史版本切出新分支、恢复到当前分支或直接发布。

<DocActionBar
  title="进入场景编辑器"
  description="打开 OBS 场景编辑器编排直播间多场景与图层。"
  route-name="manage-obsSceneEditor"
  button-text="打开 OBS 场景编辑器"
/>
