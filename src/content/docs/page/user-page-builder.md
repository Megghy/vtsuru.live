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
updatedAt: '2026-12-31'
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
3. **自定义代码页（Vue 沙盒）**：在内置编辑器中编写 Vue 单文件组件，运行在隔离沙盒内。支持静态导入 `vue`、`dayjs`、`@vueuse/core` 与 `lucide-vue-next`，内置主题 CSS 变量、站内图床资源绑定（`data-vtsuru-asset`）以及 `vtsuru` 宿主 SDK（读取歌单、日程、统计、舰长、问答等公开数据并触发点歌、打开提问箱等原生交互）。

## 整站与页面级自定义 CSS

在工具栏打开 **自定义 CSS** 编辑器，可按两个作用域编写样式，并支持导入/导出 CSS 文件与绑定图床素材变量（`var(--vtsuru-asset-...)`）：

* **全站样式（上限 64 KB）**：作用于主播展示页的顶栏、侧栏、悬浮导航与全部内置/自定义子页。
* **当前页样式（上限 32 KB）**：仅对当前选中的主页或子页生效。

平台默认主题变量统一定义在 `@layer vtsuru-template` 层，自定义 CSS 直接覆写 `--foreground`、`--background`、`--card`、`--primary`、`--radius` 等语义变量，或定位 `[data-vtsuru-part="header|sidebar|nav|dock|content"]`、`[data-vtsuru-page="..."]`、`[data-theme="dark|light"]`、`[data-vtsuru-live="online|offline"]` 锚点即可生效，无需使用 `!important`。

## 分支管理、版本历史与预览

主页配置支持类似 Git 的分支与版本管理：

* **多分支并行**：在顶部工具栏可随时新建、切换或删除工作分支，用于独立测试新主题或活动页，不会影响线上页面。
* **版本历史与差异对比**：点击「版本历史」可浏览全部保存与发布记录，按文件对比与上一版本或当前线上版本的差异，并支持从任意历史版本切出新分支、恢复到当前分支或直接发布。
* **短效预览链接**：预览按钮会生成 15 分钟有效的免密预览链接，用于在新标签页或外部设备上查看未发布分支的完整效果；外部工具也可通过开放 API 写入工作分支供主播审核发布。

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
