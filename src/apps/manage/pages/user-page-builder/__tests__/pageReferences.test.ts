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
})
