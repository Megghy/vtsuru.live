import type { InjectionKey } from 'vue'

import type { UserPageEditor } from './useUserPageEditor'

export const UserPageEditorKey: InjectionKey<UserPageEditor> = Symbol('UserPageEditor')

export const USER_PAGES_LOCAL_DRAFT_KEY = 'vtsuru:user-pages:local-draft:v2'
export const USER_PAGE_BLOCK_CLIPBOARD_KEY = 'vtsuru.user-page.block-clipboard.v1'
export const USER_PAGE_BLOCK_TEMPLATES_KEY = 'vtsuru.user-page.block-templates.v1'
export const USER_PAGE_BUILDER_COLUMNS_ORDER_KEY = 'vtsuru.user-page-builder.columns.order.v1'
export const USER_PAGE_BUILDER_COLUMNS_WIDTHS_KEY = 'vtsuru.user-page-builder.columns.widths.v1'
export const USER_PAGE_BUILDER_PAGES_COLLAPSED_KEY = 'vtsuru.user-page-builder.pages.collapsed.v1'
export const CUSTOM_HTML_WORKSPACE_KEY = 'vtsuru:user-page-builder:custom-html-workspace:v1'
