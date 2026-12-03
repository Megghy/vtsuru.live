import { describe, expect, it } from 'vitest'

import {
  buildObsFilterPayloads,
  buildSceneCompositionPlan,
  resolveSlotRenderLayerIds,
  VTSURU_OBS_FILTER_PREFIX,
  type ObsSceneDocument,
} from './obs-scene'
import {
  consumeDraftPreview,
  createDraftPreview,
  getUserPageThemeCssVars,
  mergeThemeWithSiteTemplate,
  migrateUserPagesSettings,
} from './user-page'

describe('packages/scene-core obs-scene & user-page', () => {
  it('slices obs-scene around obs-source into reusable slots + global slot', () => {
    const doc: ObsSceneDocument = {
      version: 1,
      canvas: { width: 1920, height: 1080 },
      activeSceneId: 's1',
      globalLayerIds: ['g1'],
      sceneOrder: ['s1'],
      scenes: {
        s1: {
          id: 's1',
          name: '主场景',
          layerIds: ['bg', 'vts', 'hud'],
          transition: 'fade',
        },
      },
      layers: {
        bg: {
          id: 'bg',
          name: '背景',
          type: 'shape',
          x: 0,
          y: 0,
          width: 1920,
          height: 1080,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          shape: { fill: '#000', borderColor: 'transparent', borderWidth: 0, backdropBlur: 0 },
        },
        vts: {
          id: 'vts',
          name: 'VTS',
          type: 'obs-source',
          x: 0,
          y: 0,
          width: 960,
          height: 1080,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          obsSource: { role: 'vts', sourceName: 'VTS', controller: { type: 'none' } },
        },
        hud: {
          id: 'hud',
          name: 'HUD',
          type: 'text',
          x: 20,
          y: 20,
          width: 300,
          height: 60,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: {
            content: 'LIVE',
            fontFamily: '',
            fontSize: 24,
            fontWeight: 700,
            color: '#fff',
            align: 'left',
            lineHeight: 1.2,
            strokeWidth: 0,
            strokeColor: '#000',
            shadow: '',
            backgroundColor: 'transparent',
            padding: 0,
          },
        },
        g1: {
          id: 'g1',
          name: 'Logo',
          type: 'image',
          x: 1600,
          y: 20,
          width: 240,
          height: 80,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          image: { url: 'https://example.com/logo.png', objectFit: 'contain' },
        },
      },
    }

    const plan = buildSceneCompositionPlan(doc)
    expect(plan.mode).toBe('sliced')
    expect(plan.slots.map((s) => s.key)).toEqual(['0', '1', 'global'])
    expect(resolveSlotRenderLayerIds(doc, 's1', '0').sceneLayerIds).toEqual(['bg'])
    expect(resolveSlotRenderLayerIds(doc, 's1', '1').sceneLayerIds).toEqual(['hud'])
    expect(resolveSlotRenderLayerIds(doc, 's1', 'global').globalLayerIds).toEqual(['g1'])
  })

  it('merges site template theme and guarantees WCAG readable CSS vars', () => {
    const merged = mergeThemeWithSiteTemplate('broadcast-hud', { primaryColor: '#000000' })
    expect(merged.pageThemeMode).toBe('dark')
    const vars = getUserPageThemeCssVars(merged, true)
    // #000000 在暗色背景下会被自动提亮为可读主色
    expect(vars['--primary']).not.toBe('rgb(0, 0, 0)')
    expect(vars['--radius']).toBe('4px')

    const migrated = migrateUserPagesSettings({
      siteTemplate: 'liquid-prism',
      home: { mode: 'custom', custom: { tsxSource: 'export default () => <div />' } },
    })
    expect(migrated.version).toBe(2)
    expect(migrated.home?.custom?.tsxSource).toContain('export default')
  })

  it('keeps community page references and settings across save and reload', () => {
    const homeRef = {
      scope: 'streamer',
      streamerId: 42,
      pageId: 'members',
      config: { tags: ['直播'], active: true },
    }
    const blockRef = { scope: 'global', pageId: '' }
    const settings = migrateUserPagesSettings({
      version: 2,
      home: { mode: 'contrib', contrib: homeRef },
      pages: { about: { mode: 'block', contrib: blockRef } },
    })
    const reloaded = migrateUserPagesSettings(JSON.parse(JSON.stringify(settings)))
    expect(reloaded.home).toMatchObject({ mode: 'contrib', contrib: homeRef })
    expect(reloaded.pages?.about).toMatchObject({ mode: 'block', contrib: blockRef })
  })

  it('builds idempotent [VTsuru] OBS native filter payloads and round-trips draft previews', () => {
    const payloads = buildObsFilterPayloads({
      color: {
        enabled: true,
        gamma: 0,
        contrast: 0.1,
        brightness: 0,
        saturation: 0.2,
        hueShift: 0,
        opacity: 1,
      },
      sharpness: { enabled: false, sharpness: 0.15 },
    })
    expect(payloads).toHaveLength(2)
    expect(payloads[0]?.name.startsWith(VTSURU_OBS_FILTER_PREFIX)).toBe(true)
    expect(payloads[1]?.kind).toBe('sharpness_filter_v2')

    const token = createDraftPreview(42, {
      version: 2,
      siteTemplate: 'broadcast-hud',
      pages: {},
    })
    expect(token).toBeTruthy()
    const consumed = consumeDraftPreview(token ?? '', 42)
    expect(consumed?.siteTemplate).toBe('broadcast-hud')
    // 一次性消费后不可再次读取
    expect(consumeDraftPreview(token ?? '', 42)).toBeNull()
  })
})
