import { parseObsStoreData } from '@vtsuru/shared'

export type StateData = Record<string, unknown>

type FieldPath = [string, ...string[]]
type FieldEdit = { path: FieldPath; value?: unknown }
export type ObsStoreEdit =
  | { kind: 'fields'; fields: FieldEdit[] }
  | { kind: 'replace'; state: StateData }

function asObject(value: unknown): StateData | null {
  return typeof value === 'object' ? parseObsStoreData(value) : null
}

function diffFields(previous: StateData, next: StateData, parent?: FieldPath): FieldEdit[] {
  return [...new Set([...Object.keys(previous), ...Object.keys(next)])].flatMap((key) => {
    const path: FieldPath = parent ? [...parent, key] : [key]
    if (!Object.hasOwn(next, key)) return [{ path }]
    const before = Object.hasOwn(previous, key) ? previous[key] : undefined
    const value = next[key]
    if (Object.is(before, value)) return []
    const object = asObject(value)
    const beforeObject = asObject(before)
    if (object && Object.keys(object).length > 0 && (beforeObject || before === undefined)) {
      return diffFields(beforeObject ?? {}, object, path)
    }
    if (object && beforeObject && Object.keys(beforeObject).length === 0) return []
    return [{ path, value }]
  })
}

function applyField(state: StateData, path: FieldPath, value: unknown): StateData {
  const [key, childKey, ...rest] = path
  if (childKey !== undefined) {
    const child = Object.hasOwn(state, key) ? asObject(state[key]) : null
    if (!child && value === undefined) return state
    return { ...state, [key]: applyField(child ?? {}, [childKey, ...rest], value) }
  }
  if (value !== undefined) return { ...state, [key]: value }
  const result = { ...state }
  delete result[key]
  return result
}

function readEdits(key: string): ObsStoreEdit[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

export function applyObsStoreEdits(base: StateData, edits: readonly ObsStoreEdit[]): StateData {
  return edits.reduce((state, edit) => {
    if (edit.kind === 'replace') return edit.state
    return edit.fields.reduce((current, { path, value }) => applyField(current, path, value), state)
  }, base)
}

function combineEdits(previous: ObsStoreEdit, next: ObsStoreEdit): ObsStoreEdit {
  if (next.kind === 'replace') return next
  if (previous.kind === 'replace') {
    return { kind: 'replace', state: applyObsStoreEdits(previous.state, [next]) }
  }
  const fields = previous.fields.filter(
    ({ path }) =>
      !next.fields.some(
        (field) =>
          field.path.length <= path.length && field.path.every((key, index) => key === path[index]),
      ),
  )
  return { kind: 'fields', fields: [...fields, ...next.fields] }
}

export class ObsStoreDraft {
  private readonly key: string | undefined
  private edits: { version: number; edit: ObsStoreEdit }[]
  private version = 0
  private submittedVersion = 0

  constructor(key?: string) {
    this.key = key
    this.edits = key ? readEdits(key).map((edit) => ({ version: ++this.version, edit })) : []
  }

  checkpoint(): number {
    this.submittedVersion = this.version
    return this.version
  }

  through(version = this.version): ObsStoreEdit[] {
    return this.edits.filter((entry) => entry.version <= version).map((entry) => entry.edit)
  }

  update(previous: StateData, next: StateData): boolean {
    const fields = diffFields(previous, next)
    if (fields.length === 0) return false
    this.append({ kind: 'fields', fields })
    return true
  }

  patch(patch: StateData): ObsStoreEdit {
    const edit: ObsStoreEdit = {
      kind: 'fields',
      fields: Object.entries(patch).map(([key, value]) => ({ path: [key], value })),
    }
    this.append(edit)
    return edit
  }

  replace(state: StateData): void {
    this.append({ kind: 'replace', state })
  }

  acknowledge(version: number, patch?: StateData): void {
    this.edits = this.edits.flatMap((entry) => {
      if (entry.version > version) return [entry]
      if (!patch) return []
      // A video push saves only its own fields, superseding earlier edits to those fields.
      const { edit } = entry
      if (edit.kind === 'replace') {
        return [{ ...entry, edit: { kind: 'replace', state: { ...edit.state, ...patch } } }]
      }
      const fields = edit.fields.filter(({ path }) => !Object.hasOwn(patch, path[0]))
      return fields.length ? [{ ...entry, edit: { kind: 'fields', fields } }] : []
    })
    this.save()
  }

  private append(edit: ObsStoreEdit): void {
    const previous = this.edits.at(-1)
    if (previous && previous.version > this.submittedVersion) {
      this.edits.pop()
      edit = combineEdits(previous.edit, edit)
    }
    this.edits.push({ version: ++this.version, edit })
    this.save()
  }

  private save(): void {
    if (!this.key) return
    try {
      if (this.edits.length) sessionStorage.setItem(this.key, JSON.stringify(this.through()))
      else sessionStorage.removeItem(this.key)
    } catch {
      // Drafts remain available in this session when browser storage is blocked.
    }
  }
}
