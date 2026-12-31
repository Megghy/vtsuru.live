---
title: OBS 组件库：24 款透明组件总览
description: 收录时钟、挑战计数器、目标加班机、大转盘、盲盒、小猫打字、心意小票机、礼物打字机、烟花与键鼠手柄投屏等 24 款透明 OBS 组件。
category: obs
order: 3
badge: 可交互
tags:
  - OBS 组件库
  - 时钟
  - 计数器
  - 目标加班机
  - 心意小票机
  - 礼物打字机
  - 烟花
  - 打字猫
  - 键鼠投屏
manageRoute: manage-obsStore
manageLabel: 打开 OBS 组件库
updatedAt: '2026-12-31'
---

**OBS 组件库（`/manage/obs-store`）** 收录 **24 款** 独立纯前端透明 OBS 组件。每款组件均提供专属控制台与浏览器源地址，也可直接拖入 OBS 场景编辑器组合编排。

<DocFigure
  src="/docs-images/obs-store.png"
  title="OBS 组件库"
  badge="实机界面"
  caption="按外设输入、画面组件、实用辅助与互动分类浏览，卡片标注推荐 OBS 源尺寸，支持调试与复制链接"
/>

以下三款常用组件提供页内交互演示：

## 交互演示

### 1. 直播挑战计数器

用于记录游戏死亡数、胜负场次与挑战重试次数，支持网页端点击或快捷键增减。

<DocObsDemo kind="counter" />

### 2. 目标进度与规则化加班机

绑定直播间目标后，收到礼物、SC 或新上舰时自动推进进度条，并可联动加减时与耐久倒计时。

<DocObsDemo kind="goal" />

### 3. 时钟与倒计时（13 套预设）

提供实时时钟、开播倒计时与速通正计时三种模式，内置瑞士版式、辉光管、翻页钟、卡西欧、点阵、像素与战术等 13 套预设。

<DocObsDemo kind="clock" />

## 24 款组件分类速查

| 分类 | 组件名称 | 功能说明 |
| :--- | :--- | :--- |
| **外设输入** | 游戏手柄投屏 (`gamepad`) | 低延迟显示 Xbox / PS / Switch 按键、双摇杆偏移与线性扳机 |
| **外设输入** | 键鼠按键投屏 (`keycast`) | 实时显示键盘组合键与鼠标动作 |
| **外设输入** | 小猫打字 (`typing-cat`) | 跟随键盘敲击实时拍爪并支持更换配饰 |
| **互动与氛围** | 物理大转盘 (`wheel`) | 带阻尼效果的 Canvas 大转盘，后台操作实时同步开奖 |
| **互动与氛围** | 直播盲盒 (`mystery-box`) | 抽取盲盒奖励并展示开盒动画 |
| **互动与氛围** | 表情弹幕雨 (`emote-hype`) | 观众发送表情时在画面中触发飘落效果 |
| **互动与氛围** | 提醒弹窗 (`alert-box`) | 礼物、大航海与 SC 触发的自定义入场提示 |
| **互动与氛围** | 心意小票机 (`gift-receipt`) | 热敏打印机逐行吐纸动画，内置 3 套皮肤、分档贴纸与本地收据册导出 |
| **互动与氛围** | 礼物打字机 (`gift-typewriter`) | 机械滚筒逐字敲击播报，含 4 款皮肤、随机评语池、连击续写与金箔纸效果 |
| **互动与氛围** | 礼物与节点烟花 (`fireworks`) | 全屏透明物理 Canvas 烟花引擎，支持单次/累计/循环触发与观众铭牌 |
| **直播信息** | 实时语音字幕条 (`subtitle`) | 接入桌面端本地语音转写，低延迟滚动显示字幕 |
| **直播信息** | 直播状态 HUD (`live-hud`) | 紧凑展示当前直播状态与互动数据条 |
| **直播信息** | 礼物看板 (`gift-board`) / 当前播放 (`now-playing`) | 展示礼物统计或正在播放的歌曲信息 |
| **直播信息** | 日程条 (`schedule`) / 待办清单 (`checklist`) | 展示本周排期或当日直播待办清单 |
| **直播信息** | 积分展示 (`point-showcase`) / 歌单点播 (`song-picker`) / 视频征集 (`video-collect`) | 投屏展示站内积分活动、选歌与征集进度 |
| **虚拟形象** | PNGTuber (`pngtuber`) / 多人连麦头像 (`voice-avatars`) | 麦克风驱动双态/四态反应立绘与多人连麦亮灯头像（另见专门文档） |

> 其余基础组件（目标进度与规则化加班机 `goal`、直播挑战计数器 `counter`、时钟与倒计时 `clock`）已于上方提供交互演示。

<DocCallout type="tip" title="状态实时同步">
  在控制台修改参数后，OBS 浏览器源会通过实时通道自动同步更新，无需重新复制或粘贴链接。
</DocCallout>

## 业务组件外观定制与版本管理

除上述独立组件外，点播（`live-request` / `live-request-today` / `live-request-lyric`）、听歌点歌（`music-request` / `music-request-lyric`）、排队（`queue`）、直播抽奖（`live-lottery`）、弹幕投票（`danmaku-vote`）、弹幕机（`danmuji`）与提问箱展示（`question-display`）等业务 OBS 组件均已接入统一外观配置与版本管理：

* **多方案与自定义 CSS**：支持在各业务页的 OBS 预览面板维护多套外观方案，并编写作用域自定义 CSS 直接覆写 `--obs-bg`、`--obs-fg`、`--obs-radius`、`--obs-border-color` 等样式变量。
* **分支与版本历史**：支持新建/切换样式分支、打开短效预览链接，以及在「OBS 组件版本历史」中对比变更、恢复旧版或发布历史版本。

<DocActionBar
  title="浏览 OBS 组件库"
  description="所有组件均内置实时预览与参数调优面板。"
  route-name="manage-obsStore"
  button-text="打开 OBS 组件库"
/>
