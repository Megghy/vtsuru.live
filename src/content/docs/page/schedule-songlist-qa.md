---
title: 歌单、日程表、提问箱与讨论区
description: 10 套日程表与 6 套歌单模板，支持匿名、追问与审查的提问箱，以及视频征集与粉丝讨论区。
category: page
order: 2
tags:
  - 歌单
  - 日程表
  - 提问箱
  - 棉花糖
  - 视频征集
  - 粉丝讨论区
manageRoute: manage-schedule
manageLabel: 打开日程管理
updatedAt: '2026-12-29'
---

以下模块既可作为 `/@用户名` 下的独立公开子页，也可导出分享海报或接入 OBS 浏览器源。

<DocFigure
  src="/docs-images/schedule-manage.png"
  title="直播日程表管理页（/manage/schedule）"
  badge="实机界面"
  caption="支持复制公开日程链接与 iCal 订阅地址，支持 B站直播预约同步、周程复用与高清海报导出"
/>

## 1. 直播日程表（10 套模板）

* 在 **日程管理（`/manage/schedule`）** 中填写每周开播时间、主题与状态，支持与 B站直播预约同步。
* 公开展示页内置 **10 套模板**（手帐、周刊杂志、海报、复古桌面等），填写后可直接导出海报图片。

## 2. 公开歌单（6 套模板）

* 在 **歌单管理（`/manage/song-list`）** 中支持批量录入与文件导入曲库，标记语种、流派与擅长程度。
* 提供 **6 套歌单展示模板**与在线试听；观众选中曲目后可复制点歌弹幕口令。

## 3. 提问箱（`/manage/question-box`）

* **匿名 / 实名提问与追问**：支持开关匿名提问，并支持在原问答下进行多轮追问。
* **前置内容审查**：可开启审查过滤后再进入收件箱。
* **分享卡片与 OBS 展示屏**：回复后可生成问答分享长图；直播读提问环节可接入 `/obs/question-display`，管理后台滚动进度实时同步至 OBS 画面。

## 4. 视频征集与粉丝讨论区

* **视频征集（`/manage/video-collect`）**：创建活动征集页收集观众投递的 B站视频，支持前置审核与结果公示。
* **粉丝讨论区（`/manage/forum`）**：公开粉丝交流区，支持发帖与楼层回复，后台提供帖子与版务管理开关。

<DocActionBar
  title="打开日程管理"
  description="填写本周直播计划并选择展示模板。"
  route-name="manage-schedule"
  button-text="打开日程管理"
/>
