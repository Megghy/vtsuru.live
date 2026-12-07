import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'

import { USER_PAGE_NAV_ICON_NAMES } from '../pageIconLoaders'
import { COMMON_USER_PAGE_NAV_ICON_NAMES, resolveUserPageNavIcon } from '../pageIcons'

describe('user page navigation icons', () => {
  it('keeps common, style variant, and brand IDs in the picker', () => {
    expect(USER_PAGE_NAV_ICON_NAMES).toEqual(
      expect.arrayContaining([...COMMON_USER_PAGE_NAV_ICON_NAMES, 'Heart', 'HeartSharp', 'LogoGithub']),
    )
  })

  it.each([
    ['HeartSharp', 'lucide-heart'],
    ['LogoGithub', 'lucide-github'],
    ['BrowsersOutline', 'lucide-panels-top-left'],
  ])('renders the saved icon %s with the caller’s sizing class', async (id, iconClass) => {
    const wrapper = mount({
      render: () => h(resolveUserPageNavIcon(id), { class: 'size-4' }),
    })
    await flushPromises()
    expect(wrapper.get('svg').classes()).toEqual(expect.arrayContaining([iconClass, 'size-4']))
    wrapper.unmount()
  })
})
