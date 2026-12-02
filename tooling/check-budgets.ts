import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

interface HostBudgetSpec {
  name: string
  dir: string
  maxEntryGzipKiB: number
  maxInitialJsGzipKiB: number
  forbiddenMarkers: string[]
}

const HOST_SPECS: HostBudgetSpec[] = [
  {
    name: 'public-page',
    dir: '_public',
    maxEntryGzipKiB: 40,
    maxInitialJsGzipKiB: 450,
    forbiddenMarkers: ['__TAURI_INTERNALS__', 'monaco-editor', '@xyflow/react'],
  },
  {
    name: 'obs',
    dir: 'obs',
    maxEntryGzipKiB: 30,
    maxInitialJsGzipKiB: 180,
    forbiddenMarkers: ['__TAURI_INTERNALS__', 'monaco-editor', '@tanstack/react-router'],
  },
  {
    name: 'studio',
    dir: '.',
    maxEntryGzipKiB: 50,
    maxInitialJsGzipKiB: 900,
    forbiddenMarkers: ['__TAURI_INTERNALS__'],
  },
  {
    name: 'desktop',
    dir: 'client',
    maxEntryGzipKiB: 50,
    maxInitialJsGzipKiB: 900,
    forbiddenMarkers: [],
  },
]

function toKiB(bytes: number): number {
  return Number((bytes / 1024).toFixed(2))
}

function collectInitialJsFiles(html: string): { entryFile?: string; initialFiles: Set<string> } {
  const initialFiles = new Set<string>()
  const entryMatch = html.match(/src="[^"]*\/assets\/([^"]+\.js)"/)
  const entryFile = entryMatch?.[1]
  if (entryFile) {
    initialFiles.add(entryFile)
  }
  for (const match of html.matchAll(/href="[^"]*\/assets\/([^"]+\.js)"/g)) {
    const file = match[1]
    if (file) {
      initialFiles.add(file)
    }
  }
  return { entryFile, initialFiles }
}

export function checkBudgets(distRoot: string): void {
  const failures: string[] = []

  for (const spec of HOST_SPECS) {
    const hostRoot = path.resolve(distRoot, spec.dir)
    const indexHtmlPath = path.join(hostRoot, 'index.html')
    const assetsDir = path.join(hostRoot, 'assets')

    if (!existsSync(indexHtmlPath)) {
      failures.push(`[${spec.name}] missing index.html at ${indexHtmlPath}`)
      continue
    }
    if (!existsSync(assetsDir)) {
      failures.push(`[${spec.name}] missing assets directory at ${assetsDir}`)
      continue
    }

    const html = readFileSync(indexHtmlPath, 'utf8')
    const { entryFile, initialFiles } = collectInitialJsFiles(html)

    const jsFiles = readdirSync(assetsDir).filter((file) => file.endsWith('.js'))
    let initialGzipBytes = 0
    let entryGzipBytes = 0
    let asyncChunkCount = 0
    let compilerRuntimeDetected = false

    for (const file of jsFiles) {
      const content = readFileSync(path.join(assetsDir, file))
      const gzipped = gzipSync(content, { level: 9 }).byteLength
      if (initialFiles.has(file)) {
        initialGzipBytes += gzipped
      } else {
        asyncChunkCount += 1
      }
      if (file === entryFile) {
        entryGzipBytes = gzipped
      }

      const text = content.toString('utf8')
      if (
        text.includes('react.memo_cache_sentinel') ||
        text.includes('REACT_MEMO_CACHE_SENTINEL')
      ) {
        compilerRuntimeDetected = true
      }

      for (const marker of spec.forbiddenMarkers) {
        if (text.includes(marker)) {
          failures.push(`[${spec.name}] forbidden marker "${marker}" leaked into ${file}`)
        }
      }
    }

    const entryKiB = toKiB(entryGzipBytes)
    const initialKiB = toKiB(initialGzipBytes)
    console.log(
      `[budget] ${spec.name.padEnd(11)} entry=${entryKiB} KiB (<= ${spec.maxEntryGzipKiB}) | initial=${initialKiB} KiB (<= ${spec.maxInitialJsGzipKiB}) | asyncChunks=${asyncChunkCount} | compiler=${compilerRuntimeDetected ? 'ok' : 'not-seen'}`,
    )

    if (!entryFile) {
      failures.push(`[${spec.name}] could not resolve entry JS chunk from index.html`)
    }
    if (entryKiB > spec.maxEntryGzipKiB) {
      failures.push(
        `[${spec.name}] entry gzip ${entryKiB} KiB exceeded limit ${spec.maxEntryGzipKiB} KiB`,
      )
    }
    if (initialKiB > spec.maxInitialJsGzipKiB) {
      failures.push(
        `[${spec.name}] initial JS gzip ${initialKiB} KiB exceeded limit ${spec.maxInitialJsGzipKiB} KiB`,
      )
    }
  }

  if (failures.length > 0) {
    console.error('\n[budget] Failed:')
    for (const item of failures) {
      console.error(`  - ${item}`)
    }
    process.exit(1)
  }

  console.log('[budget] All host bundles passed budget and isolation checks.')
}

const isDirectRun =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectRun) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  checkBudgets(path.join(repoRoot, 'dist'))
}
