---
title: 多引擎读弹幕 (TTS)
description: 支持 MiMo 导演指令音色、Azure、CosyVoice、OpenAI、Qwen 及浏览器本地语音，并配置播报队列与防刷屏门槛。
category: live
order: 2
tags:
  - 读弹幕
  - TTS
  - MiMo
  - Azure
  - CosyVoice
manageRoute: manage-speech
manageLabel: 打开读弹幕设置
---

读弹幕（TTS）用于在不便盯着屏幕时自动播报弹幕、礼物与醒目留言，支持多种云端与本地语音合成引擎。

<DocFigure
  src="/docs-images/speech-manage.png"
  title="弹幕朗读与语音播报控制台"
  badge="实机界面"
  caption="支持 CosyVoice3、MiMo TTS、Grok TTS、千问 TTS、Azure、OpenAI 兼容与本地语音等多引擎切换试听"
/>

## 支持的语音引擎

* **云端 AI 语音**：
  * **MiMo**：支持自定义音色及通过提示词控制情绪、语气与语速。
  * **Azure / CosyVoice3 / 千问 TTS / Grok TTS / OpenAI 兼容 / 自定义 API**：覆盖站内托管、国内云服务与自建端点，可在配置页试听音色。
* **浏览器 / 系统本地语音**：不消耗外部 API 额度，适用于轻量测试或备用播报。

> 快捷键：朗读运行中可按 `Ctrl + 空格` 暂停、`Ctrl + N` 跳过当前一条、`Ctrl + Q` 清空待播队列。

## 播报队列与过滤规则

在「读弹幕」配置页中，建议开播前确认以下过滤项：

1. **身份与门槛过滤**：可限定仅朗读粉丝牌达到指定等级、大航海成员或满足字数要求的弹幕，也可单独开关礼物与 SC 感谢播报。
2. **关键词与屏蔽词**：过滤纯表情、重复口令（如抽奖期间的统一弹幕）与屏蔽词。
3. **单人冷却与最大队列长度**：限制最大排队条数与单用户冷却秒数，避免弹幕高峰时播报严重滞后。

<DocCallout type="tip" title="OBS 独立音量控制">
  在 OBS 浏览器源中运行读弹幕页面时，建议勾选源属性中的「通过 OBS 控制音频」，以便在 OBS 混音器中单独调节 TTS 音量或静音。
</DocCallout>

<DocActionBar
  title="配置读弹幕引擎"
  description="选择语音引擎、试听音色并配置播报过滤规则。"
  route-name="manage-speech"
  button-text="打开读弹幕设置"
/>
