import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { UserPagesSettings } from '@/domains/user-page/types'

import { pageReferences } from '../pageReferences'
import { useUserPagePages } from '../useUserPagePages'

function setup() {
  const settings = ref<UserPagesSettings>({
    version: 2,
    home: {
      mode: 'block',
      block: {
        version: 1,
        blocks: [
          {
            id: 'grid',
            type: 'layout',
            props: {
              layout: 'grid',
              children: [
                { id: 'links', type: 'buttons', props: { items: [{ label: '介绍', page: 'about' }] } },
                {
                  id: 'cards',
                  type: 'cardList',
                  props: {
                    items: [
                      {
                        title: '介绍',
                        primaryAction: { label: '详情', page: 'about' },
                        secondaryAction: { label: '更多', page: 'other' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
    pages: { about: { mode: 'legacy' }, other: { mode: 'legacy' } },
  })
  const currentKey = ref('about')
  const pages = useUserPagePages({
    settings,
    currentKey,
    maxPagesCount: 16,
    history: { batch: (fn) => fn() },
    clearSelection: vi.fn(),
    createDefaultProject: () => ({ version: 1, blocks: [] }),
  })
  return { settings, currentKey, pages }
}

describe('子页面地址和引用', () => {
  it('改名同步嵌套按钮和卡片，保留其他目标且阻止删除被引用的子页', () => {
    const { pages, settings, currentKey } = setup()
    pages.renamePage('about', 'intro')
    expect(currentKey.value).toBe('intro')
    expect([...pageReferences(settings.value)].map((link) => link.target)).toEqual(['intro', 'intro', 'other'])
    expect(() => pages.removePage('intro')).toThrow('2 处链接')
    expect(settings.value.pages.intro).toBeDefined()
  })
  it('创建、复制和改名均保留主页地址', () => {
    const { pages } = setup()
    expect(() => pages.createPage('home')).toThrow('主页保留地址')
    expect(() => pages.duplicatePage('about', 'home')).toThrow('主页保留地址')
    expect(() => pages.renamePage('about', 'home')).toThrow('主页保留地址')
  })
  it('支持快捷改名、切换导航显隐、批量重排与复制改名，且无变化时不写历史', () => {
    const batch = vi.fn((fn: () => void) => fn())
    const settings = ref<UserPagesSettings>({
      version: 2,
      home: { mode: 'block', block: { version: 1, blocks: [] } },
      pages: {
        about: { mode: 'legacy', title: '关于' },
        links: { mode: 'legacy' },
        hidden: { mode: 'legacy', navVisible: false },
      },
    })
    const currentKey = ref('about')
    const pages = useUserPagePages({
      settings,
      currentKey,
      maxPagesCount: 16,
      history: { batch },
      clearSelection: vi.fn(),
      createDefaultProject: () => ({ version: 1, blocks: [] }),
    })

    // 无变化不记录历史
    pages.setPageTitle('about', '  关于  ')
    expect(batch).not.toHaveBeenCalled()

    // 改名并清空
    pages.setPageTitle('about', '关于我')
    expect(settings.value.pages?.about.title).toBe('关于我')
    expect(batch).toHaveBeenCalledTimes(1)

    pages.setPageTitle('about', '   ')
    expect(settings.value.pages?.about.title).toBeUndefined()
    expect(batch).toHaveBeenCalledTimes(2)

    // 显隐切换（已显示时设 true 不记录历史）
    pages.setPageNavVisible('links', true)
    expect(batch).toHaveBeenCalledTimes(2)
    pages.setPageNavVisible('links', false)
    expect(settings.value.pages?.links.navVisible).toBe(false)
    expect(batch).toHaveBeenCalledTimes(3)

    // 批量重排（跨组移动 + 连续 navOrder）
    pages.reorderPages(['hidden', 'about'], ['links'])
    expect(settings.value.pages?.hidden.navVisible).toBe(true)
    expect(settings.value.pages?.hidden.navOrder).toBe(0)
    expect(settings.value.pages?.about.navVisible).toBe(true)
    expect(settings.value.pages?.about.navOrder).toBe(1)
    expect(settings.value.pages?.links.navVisible).toBe(false)
    expect(settings.value.pages?.links.navOrder).toBe(0)
    expect(batch).toHaveBeenCalledTimes(4)

    // 顺序与显隐不变时不再写入历史
    pages.reorderPages(['hidden', 'about'], ['links'])
    expect(batch).toHaveBeenCalledTimes(4)

    // 复制页面支持自定义副本标题
    pages.duplicatePage('hidden', 'hidden-copy', '副本页面')
    expect(settings.value.pages?.['hidden-copy']?.title).toBe('副本页面')
    expect(currentKey.value).toBe('hidden-copy')
  })
  it('返回子页面被引用详情', () => {
    const { pages } = setup()
    expect(pages.getPageIncomingReferences('about')).toEqual({ count: 2, sources: ['主页'] })
    expect(pages.getPageIncomingReferences('other')).toEqual({ count: 1, sources: ['主页'] })
    expect(pages.getPageIncomingReferences('missing')).toEqual({ count: 0, sources: [] })
  })
})
