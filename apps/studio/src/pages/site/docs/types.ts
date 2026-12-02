export type DocCategoryId = 'getting-started' | 'obs' | 'live' | 'client' | 'page' | 'ops'

export interface DocEntry {
  slug: string
  title: string
  description: string
  category: DocCategoryId
  order: number
  badge?: string
  tags: readonly string[]
  manageRoute?: string
  manageLabel?: string
}

export interface DocCategoryMeta {
  id: DocCategoryId
  title: string
  description: string
  order: number
}

export interface DocCategoryGroup extends DocCategoryMeta {
  items: DocEntry[]
}

export interface DocTocItem {
  id: string
  text: string
  level: 2 | 3 | 4
}

export interface DocSearchResult {
  entry: DocEntry
  categoryTitle: string
  snippet: string
  score: number
}
