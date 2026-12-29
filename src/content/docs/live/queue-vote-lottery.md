---
title: 弹幕排队、投票与直播间抽奖
description: 水友赛上麦排队、实时弹幕计票（支持合并选项与平局抽签），以及直播间与动态抽奖。
category: live
order: 4
tags:
  - 弹幕排队
  - 弹幕投票
  - 直播抽奖
  - 动态抽奖
manageRoute: manage-danmakuVote
manageLabel: 打开弹幕投票
---

以下三个模块提供直播间常用的互动排队、投票与抽奖功能，并配套独立的 OBS 浏览器源。

<DocFigure
  src="/docs-images/vote-manage.png"
  title="弹幕投票发起与云端模板页"
  badge="实机界面"
  caption="支持红蓝 PK、正反判断、三选一/四选一预设与云端自定义模板，最多可设 50 个选项"
/>

## 1. 弹幕排队（`/manage/queue`）

* **入队门槛**：支持关键词触发入队，并可按**粉丝牌等级、指定礼物、大航海身份**筛选条件。
* **队列管理与 OBS 展示**：管理端支持叫号、完成与移除，配套 `/obs/queue` 浏览器源实时展示当前与待排队列。

## 2. 弹幕投票（`/manage/vote`）

* **预设与模板**：常用选项组合可保存为云端模板，支持一键发起投票。
* **控场能力**：支持**延长倒计时、暂停计票、合并相近选项**，平局时可执行抽签决定结果。
* **多端同步**：投票状态同步展示于 `/obs/danmaku-vote`、直播中控台与个人主页。

## 3. 两种抽奖方式

* **直播间实时抽奖（`/manage/live-lottery`）**：采集发送指定口令弹幕或赠送指定礼物的在线观众，搭配 `/obs/live-lottery` 在 OBS 中展示开奖过程。
* **动态评论/转发抽奖（`/manage/lottery`）**：输入 B站动态链接即可拉取评论与转发名单，按关注、去重等条件筛选开奖并留存结果记录。

<DocActionBar
  title="打开弹幕投票"
  description="创建常用投票模板，开播后观众发弹幕即可自动计票。"
  route-name="manage-danmakuVote"
  button-text="打开弹幕投票"
/>
