---
title: 个人主页可视化编辑（52 种积木）
description: 使用 Bento 栅格与 52 种积木搭建 OC 档案、约稿价目与语音板，也支持编写 Vue 单文件组件实现自定义页面。
category: page
order: 1
badge: 核心
tags:
  - 主页装修
  - Bento
  - OC 设定集
  - 约稿价目
  - 自定义 Vue
manageRoute: manage-userPageBuilder
manageLabel: 打开主页装修
updatedAt: '2026-12-29'
---

绑定账号后，系统将分配专属个人主页地址：`https://vtsuru.live/@你的用户名`（支持配置短链别名）。可通过 **可视化主页编辑器** 按需编排布局与模块。

<DocFigure
  src="https://files.vtsuru.suki.club/updatelog/屏幕截图 2026-01-16 213146.png"
  title="个人公开主页效果示例"
  badge="实景预览"
  caption="支持 Bento 网格混排、OC 档案、直播状态卡、日程歌单与自定义区块"
/>

<DocFigure
  src="/docs-images/user-page-builder.png"
  title="主页可视化四栏编辑器"
  badge="编辑器实景"
  caption="从左至右依次为：子页面管理、积木树状大纲、三端自适应预览画布，以及搭建模式与属性面板"
/>

## 页面搭建模式

每个子页面可独立选择以下模式之一：

1. **可视化自由搭建**：拖拽调整列宽比例，使用 **52 种现成积木区块**组合布局。
2. **经典模板 / 扩展组件页**：直接套用预设模板，或将歌单、日程、提问箱等模块挂载为独立标签页。
3. **自定义代码页（Vue SFC 沙盒）**：在内置 Monaco 编辑器中编写 Vue 单文件组件。沙盒内置主题 CSS 变量与 `vtsuru` 宿主 SDK（如 `vtsuru.getSongs()` 读取公开数据）。

## 常用积木分类

* **人设与设定**：OC 角色立绘、人物关系与标签、色卡板（方便约稿取色）、背景故事卡片。
* **实用与互动**：语音板（上传音频切片点击播放）、约稿价目表与排单状态、社交链接、文字动画（渐变、发光、彩虹、打字机）。
* **站内数据联动**：实时拉取 B站开播状态、近期日程、公开歌单、提问箱入口、积分商品与直播统计排行。

<DocCallout type="tip" title="多端视口预览">
  预览区右上角支持切换「手机 / 平板 / 桌面」三种视口，保存或发布前建议检查移动端排版是否正常。
</DocCallout>

<DocActionBar
  title="预览我的个人主页"
  description="已登录用户直接跳转至 /@用户名 公开页，未登录用户可进入装修编辑器。"
  :use-current-user-page="true"
/>
