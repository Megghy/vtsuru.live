export type IndexAutoSectionKey =
  | 'stats'
  | 'liveStatus'
  | 'recentLives'
  | 'features'
  | 'spaceVideos'
  | 'spaceDynamics'

export interface IndexAutoSectionDefinition {
  key: IndexAutoSectionKey
  label: string
}

export const INDEX_AUTO_SECTIONS: readonly IndexAutoSectionDefinition[] = [
  { key: 'stats', label: '频道数据统计' },
  { key: 'liveStatus', label: '直播间状态' },
  { key: 'recentLives', label: '近期开播记录' },
  { key: 'features', label: '频道互动预览' },
  { key: 'spaceVideos', label: 'B 站最新投稿' },
  { key: 'spaceDynamics', label: 'B 站近期动态' },
] as const

const ALLOWED_KEYS = new Set<string>(INDEX_AUTO_SECTIONS.map((item) => item.key))

export function normalizeHiddenIndexSections(raw?: readonly string[] | null): IndexAutoSectionKey[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<IndexAutoSectionKey>()
  for (const item of raw) {
    if (typeof item === 'string' && ALLOWED_KEYS.has(item)) {
      seen.add(item as IndexAutoSectionKey)
    }
  }
  return Array.from(seen)
}
