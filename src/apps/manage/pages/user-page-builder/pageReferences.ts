import type { BlockNode } from '@/domains/user-page/block/schema'
import type { UserPagesSettings } from '@/domains/user-page/types'

import { flattenBlocks } from './userPageBlockTree'

type Action = { page?: string; primaryAction?: Action; secondaryAction?: Action }
function* actions(block: BlockNode): Generator<[Action, string]> {
  const props = block.props as (Action & { items?: Action[] }) | undefined
  if (!props) return
  if (block.type === 'button') yield [props, 'page']
  if (!['buttons', 'links', 'cardList'].includes(block.type) || !Array.isArray(props.items)) return
  for (const [index, item] of props.items.entries()) {
    const path = 'items[' + index + '].'
    if (block.type !== 'cardList') yield [item, path + 'page']
    else {
      if (item?.primaryAction) yield [item.primaryAction, path + 'primaryAction.page']
      if (item?.secondaryAction) yield [item.secondaryAction, path + 'secondaryAction.page']
    }
  }
}

export function* pageReferences(settings: UserPagesSettings) {
  for (const [pageKey, page] of Object.entries({ ...settings.pages, home: settings.home })) {
    if (page?.mode !== 'block' || !Array.isArray(page.block?.blocks)) continue
    for (const block of flattenBlocks(page.block.blocks)) {
      for (const [action, fieldPath] of actions(block)) {
        if (typeof action?.page !== 'string' || !action.page.trim()) continue
        yield { pageKey, blockId: block.id, fieldPath, action, target: action.page.trim() }
      }
    }
  }
}
