import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ObsListRenderer from '@/apps/obs/components/list/ObsListRenderer.vue'
import { getObsListDemoData } from '@/apps/obs/core/obsDemoData'
import {
  createDefaultObsListConfig,
  createDefaultObsLotteryConfig,
  createDefaultObsLyricConfig,
  getObsPresetMeta,
  mergeObsListConfig,
  mergeObsLyricConfig,
  normalizeLegacyStyleToPreset,
} from '@/apps/obs/core/obsWidgetConfig'
import { formatTextShadow } from '@/shared/questionDisplay'
import { QuestionDisplayShadow } from '@/api/generated/model'
import { parseObsProfileStore } from '@/apps/obs/core/useObsWidgetConfig'

describe('OBS 外观配置与列表渲染器', () => {
  it('旧 style 参数可正确映射到新预设 ID', () => {
    expect(normalizeLegacyStyleToPreset('transparent')).toBe('bare-stroke')
    expect(normalizeLegacyStyleToPreset('glass')).toBe('glass-dark')
    expect(normalizeLegacyStyleToPreset('fresh')).toBe('glass-light')
    expect(normalizeLegacyStyleToPreset('classic')).toBe('classic-card')
    expect(normalizeLegacyStyleToPreset('minimal')).toBe('minimal-line')
    expect(normalizeLegacyStyleToPreset('unknown-style')).toBeUndefined()
  })

  it('mergeObsListConfig 对越界数值执行安全限幅并保留合法自定义字段', () => {
    const merged = mergeObsListConfig(
      {
        appearance: {
          presetId: 'bare-stroke',
          surface: { borderRadius: 99, padding: -5 },
          layout: { scrollSpeed: 20, maxItems: 100 },
          typography: { fontSize: 60, textStrokeWidth: 10 },
        } as never,
        content: {
          showSecondary: false,
          customTitle: '我的歌单',
        },
      },
      'live-request',
    )

    expect(merged.appearance.surface.mode).toBe('bare')
    expect(merged.appearance.surface.borderRadius).toBe(32)
    expect(merged.appearance.surface.padding).toBe(0)
    expect(merged.appearance.layout.scrollSpeed).toBe(3)
    expect(merged.appearance.layout.maxItems).toBe(50)
    expect(merged.appearance.typography.fontSize).toBe(36)
    expect(merged.appearance.typography.textStrokeWidth).toBe(4)
    expect(merged.content.showSecondary).toBe(false)
    expect(merged.content.customTitle).toBe('我的歌单')
  })

  it('parseObsProfileStore 支持多 Profile 读取与异常 JSON 兜底', () => {
    const fallback = parseObsProfileStore('{invalid', 'queue', 'classic-card')
    expect(fallback.activeProfileId).toBe('default')
    expect(fallback.profiles.default.config.appearance.presetId).toBe('classic-card')

    const parsed = parseObsProfileStore(
      JSON.stringify({
        version: 1,
        activeProfileId: 'game',
        profiles: {
          default: { id: 'default', name: '默认' },
          game: {
            id: 'game',
            name: '游戏纯文字',
            config: {
              appearance: { presetId: 'bare-stroke' },
              content: { showEmptyState: false },
            },
          },
        },
      }),
      'queue',
    )
    expect(parsed.activeProfileId).toBe('game')
    expect(parsed.profiles.game.config.appearance.surface.mode).toBe('bare')
    expect(parsed.profiles.game.config.content.showEmptyState).toBe(false)
  })

  it('ObsListRenderer 在所有预设下均完整渲染副文本 item.secondary 且 bare 模式无边框底色', () => {
    const demo = getObsListDemoData('live-request')
    for (const presetId of ['classic-card', 'glass-dark', 'glass-light', 'minimal-line', 'bare-stroke'] as const) {
      const cfg = createDefaultObsListConfig('live-request', presetId)
      cfg.appearance = { ...getObsPresetMeta(presetId).appearance }
      const wrapper = mount(ObsListRenderer, {
        props: {
          appearance: cfg.appearance,
          content: cfg.content,
          title: demo.title,
          countText: demo.countText,
          current: demo.current,
          items: demo.items,
          footerTags: demo.footerTags,
          emptyText: '暂无人点播',
        },
      })

      expect(wrapper.text()).toContain('米津玄师 · 轻快版本')
      if (presetId === 'bare-stroke') {
        const shell = wrapper.find('.obs-surface-shell')
        expect(shell.attributes('data-surface-mode')).toBe('bare')
        expect(shell.attributes('data-badge-style')).toBe('plain-text')
      }
      wrapper.unmount()
    }
  })

  it('支持歌词、抽奖内容配置与旧抽奖 style 映射', () => {
    expect(normalizeLegacyStyleToPreset('slate')).toBe('glass-dark')
    expect(normalizeLegacyStyleToPreset('champagne')).toBe('classic-card')

    const lyric = createDefaultObsLyricConfig('bare-stroke')
    expect(lyric.appearance.surface.mode).toBe('bare')
    expect(lyric.content.showProgress).toBe(true)
    expect(lyric.content.showRomaji).toBe(false)

    const mergedLyric = mergeObsLyricConfig({
      content: { translationScale: 1.8, visibleLines: 10 },
    })
    expect(mergedLyric.content.translationScale).toBe(1)
    expect(mergedLyric.content.visibleLines).toBe(7)

    const lottery = createDefaultObsLotteryConfig('glass-dark')
    expect(lottery.appearance.layout.variant).toBe('card')
    expect(lottery.content.hideParticipantsWhenWaiting).toBe(false)
  })

  it('支持自定义内部歌曲条目卡片边框颜色、厚度、圆角及独立 bare 开关', () => {
    const merged = mergeObsListConfig(
      {
        appearance: {
          presetId: 'bare-stroke',
          itemCard: {
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            borderColor: '#f43f5e',
            borderWidth: 12,
            borderRadius: 48,
            currentBackgroundColor: 'rgba(244, 63, 94, 0.16)',
            currentBorderColor: '#fb7185',
          },
        } as never,
      },
      'live-request',
    )

    expect(merged.appearance.itemCard.borderWidth).toBe(6)
    expect(merged.appearance.itemCard.borderRadius).toBe(32)
    expect(merged.appearance.itemCard.borderColor).toBe('#f43f5e')

    const demo = getObsListDemoData('live-request')
    const wrapper = mount(ObsListRenderer, {
      props: {
        appearance: merged.appearance,
        content: merged.content,
        title: demo.title,
        countText: demo.countText,
        current: demo.current,
        items: demo.items,
        footerTags: demo.footerTags,
        emptyText: '暂无人点播',
      },
    })

    const shell = wrapper.find('.obs-surface-shell')
    const scopeId = shell.attributes('data-vtsuru-widget-scope')
    expect(scopeId).toBeTruthy()
    const layeredStyle = document.head.querySelector(`style[data-vtsuru-widget-theme-defaults*="${scopeId}"]`)?.textContent ?? ''
    expect(layeredStyle).toContain('@layer vtsuru-template')
    expect(layeredStyle).toContain('--obs-item-border-width:6px')
    expect(layeredStyle).toContain('--obs-item-border-color:#f43f5e')
    expect(layeredStyle).toContain('--obs-current-border-color:#fb7185')
    wrapper.unmount()
  })

  it('QuestionDisplayShadow.Strong 输出八方向描边阴影', () => {
    const strong = formatTextShadow(QuestionDisplayShadow.Strong)
    expect(strong).toContain('-1px -1px 0')
    expect(strong).toContain('1px 1px 0')
  })
})
