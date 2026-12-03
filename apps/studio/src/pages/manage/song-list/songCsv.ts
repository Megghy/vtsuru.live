import { SongPlatform, type AddSongModel, type SongRequestOption } from '@vtsuru/api/generated'

const CSV_HEADERS = {
  name: ['名称', '歌名', 'name', 'title'],
  translateName: ['翻译名称', '翻译名', '译名', 'translatename'],
  author: ['作者', '歌手', '原唱', 'author', 'artist'],
  language: ['语言', '语种', 'language', 'lang'],
  tags: ['标签', 'tags'],
  description: ['描述', '备注', 'description'],
  from: ['来源', '来自', 'from', 'platform'],
  id: ['id'],
  sourceId: ['来源 ID', 'sourceid'],
  url: ['试听链接', '链接', 'url'],
  externalUrl: ['外链', 'externalurl'],
  cover: ['封面', 'cover'],
  options: ['点歌门槛', '点歌要求', 'options'],
  scMinPrice: ['sc门槛'],
  isPinned: ['置顶', 'ispinned'],
  isDisabled: ['暂不接歌', '禁用', 'isdisabled'],
  sortOrder: ['排序', 'sortorder'],
  aliases: ['别名', '简称', 'aliases'],
  proficiency: ['熟练度', 'proficiency'],
  keyShift: ['升降调', '调性', 'keyshift'],
  instrumentalUrl: ['伴奏链接', '乐谱链接', 'instrumentalurl'],
} as const

const PLATFORM_LABELS: Record<SongPlatform, string> = {
  [SongPlatform.Custom]: '自定义',
  [SongPlatform.Netease]: '网易云',
  [SongPlatform.FiveSing]: '5sing',
  [SongPlatform.Kugou]: '酷狗',
  [SongPlatform.Bilibili]: 'B站',
  [SongPlatform.Kuwo]: '酷我',
  [SongPlatform.Migu]: '咪咕',
  [SongPlatform.Local]: '本地',
}

function parsePlatform(raw: string): SongPlatform {
  const value = raw.toLowerCase()
  for (const [key, platform] of Object.entries(SongPlatform)) {
    if (
      value === key.toLowerCase() ||
      value === String(platform) ||
      value.includes(PLATFORM_LABELS[platform].toLowerCase())
    )
      return platform
  }
  return value === '网易' ? SongPlatform.Netease : SongPlatform.Custom
}

function parseInteger(raw: string): number | undefined {
  if (!/^-?\d+$/.test(raw)) return undefined
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : undefined
}

function parseFlag(raw: string): boolean | undefined {
  if (['1', 'true', 'yes', 'y', '是', '置顶', '停接', '禁用'].includes(raw.toLowerCase()))
    return true
  if (['0', 'false', 'no', 'n', '否'].includes(raw.toLowerCase())) return false
  return undefined
}

function parseOptions(raw: string, scColumn: string): SongRequestOption | undefined {
  if (!raw && !scColumn) return undefined
  if (raw.startsWith('{')) {
    const value = JSON.parse(raw) as Partial<SongRequestOption>
    return {
      needJianzhang: !!value.needJianzhang,
      needTidu: !!value.needTidu,
      needZongdu: !!value.needZongdu,
      scMinPrice: value.scMinPrice,
      fanMedalMinLevel: value.fanMedalMinLevel,
    }
  }
  return {
    needJianzhang: raw.includes('舰长'),
    needTidu: raw.includes('提督'),
    needZongdu: raw.includes('总督'),
    scMinPrice: parseInteger(/sc\s*(?:>=|≥|:)?\s*(\d+)/i.exec(raw)?.[1] ?? scColumn),
    fanMedalMinLevel: parseInteger(/(?:粉丝牌|牌)\s*(?:>=|≥|:)?\s*(\d+)/.exec(raw)?.[1] ?? ''),
  }
}

function list(raw: string, separators = /[,，]/) {
  return raw
    .split(separators)
    .map((value) => value.trim())
    .filter(Boolean)
}

export async function parseSongCsv(text: string): Promise<AddSongModel[]> {
  const { parse } = await import('csv-parse/browser/esm/sync')
  const [header, ...rows] = parse(text, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count_less: true,
  })
  if (!header) return []
  const headerIndex = new Map(header.map((name, index) => [name.trim().toLowerCase(), index]))
  const columns = Object.fromEntries(
    Object.entries(CSV_HEADERS).map(([field, aliases]) => [
      field,
      aliases.find((alias) => headerIndex.has(alias)),
    ]),
  ) as Record<keyof typeof CSV_HEADERS, string | undefined>
  if (!columns.name) throw new Error('CSV 缺少「名称」列')
  return rows.flatMap((row) => {
    const cell = (field: keyof typeof CSV_HEADERS) =>
      row[headerIndex.get(columns[field] ?? '') ?? -1]?.trim() ?? ''
    const name = cell('name')
    if (!name) return []
    return [
      {
        id: parseInteger(cell('id')) ?? -1,
        from: parsePlatform(cell('from')),
        sourceId: cell('sourceId') || undefined,
        name,
        translateName: cell('translateName') || undefined,
        author: list(cell('author'), /[/|,，、]/),
        language: list(cell('language')),
        tags: list(cell('tags')),
        description: cell('description') || undefined,
        url: cell('url') || undefined,
        externalUrl: cell('externalUrl') || undefined,
        cover: cell('cover') || undefined,
        options: parseOptions(cell('options'), cell('scMinPrice')),
        isPinned: parseFlag(cell('isPinned')),
        isDisabled: parseFlag(cell('isDisabled')),
        sortOrder: parseInteger(cell('sortOrder')),
        aliases: list(cell('aliases'), /[,，/；;]+/),
        proficiency: cell('proficiency') || undefined,
        keyShift: cell('keyShift') || undefined,
        instrumentalUrl: cell('instrumentalUrl') || undefined,
      } satisfies AddSongModel,
    ]
  })
}

export const SONG_CSV_TEMPLATE = [
  '名称,翻译名称,别名,作者,语言,标签,熟练度,升降调,描述,试听链接,外链,伴奏链接,封面,点歌门槛,置顶,暂不接歌',
  '打上花火,Uchiage Hanabi,"烟花,花火",DAOKO/米津玄師,日语,"动漫,合唱",拿手,降半音,降半音唱,,,,,舰长;SC>=30,是,否',
].join('\r\n')
