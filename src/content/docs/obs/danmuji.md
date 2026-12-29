---
title: OBS 弹幕机与样式配置
description: 在 OBS 中显示弹幕、礼物、醒目留言与大航海，支持可视化调参、blivechat CSS 兼容以及云端同步过滤规则。
category: obs
order: 2
badge: 常用
tags:
  - 弹幕机
  - blivechat
  - CSS
  - 礼物
  - 醒目留言
manageRoute: manage-danmuji
manageLabel: 打开弹幕机设置
---

弹幕机将**可视化样式调节**与**自定义 CSS** 集成在同一配置页中，并内置模拟测试画布，可在保存前实时预览弹幕、礼物与大航海效果。

<DocFigure
  src="/docs-images/danmuji-manage.png"
  title="OBS 弹幕机样式编辑器与实时测试画布"
  badge="实机界面"
  caption="左侧调整预设、字体与自定义 CSS，右侧支持切换网格、深浅色与游戏背景，可通过底部按钮发送测试弹幕、SC 与大航海"
/>

## 配置标签页说明

在管理后台打开 **弹幕机** 后，主要包含两部分：

1. **样式设置（Style）**：
   * 调整字体（支持 Google Fonts 与本地字体）、字号、行距，以及头像、舰长图标与粉丝牌显示开关。
   * 设定进出场动画、背景气泡透明度、对齐方向与最长保留条数。
   * 兼容常见的 **blivechat** CSS，可直接粘贴现有样式并在编辑器中微调。
2. **规则与过滤（Rules）**：
   * 控制需要上屏的事件类型（普通弹幕、礼物、SC、大航海）。
   * 按关键词、正则或用户黑名单屏蔽刷屏内容，并可合并短时间内的连续小礼物。

<DocCallout type="tip" title="预览画布尺寸建议">
  右侧预览区提供棋盘格与纯色背景，并支持发送测试弹幕、礼物与 SC。建议将预览宽高调整为与 OBS 浏览器源一致（如 <code>400 × 800</code>）后再保存配置。
</DocCallout>

## 接入 OBS 与场景编辑器

* **单独接入**：复制页面顶部的浏览器源地址，在 OBS 中新建浏览器来源并粘贴；也可直接在 **OBS 场景编辑器** 中作为图层拖入统一管理。
* **即时生效**：点击「保存配置」后，OBS 内的弹幕机画面将自动同步更新样式与过滤规则，无需手动刷新浏览器源缓存。

<DocActionBar
  title="配置弹幕机样式"
  description="进入弹幕机设置页，实时预览弹幕、SC 与大航海卡片效果。"
  route-name="manage-danmuji"
  button-text="打开弹幕机设置"
/>
