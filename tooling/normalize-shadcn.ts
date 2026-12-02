import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const primitivesDir = path.join(repoRoot, 'packages', 'ui', 'src', 'primitives')

let updated = 0
for (const file of readdirSync(primitivesDir)) {
  if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue
  const filePath = path.join(primitivesDir, file)
  const raw = readFileSync(filePath, 'utf8')
  const next = raw
    .replaceAll('from "cn"', 'from "../lib/utils"')
    .replaceAll("from 'cn'", "from '../lib/utils'")
    .replaceAll('from "@/lib/utils"', 'from "../lib/utils"')
    .replaceAll("from '@/lib/utils'", "from '../lib/utils'")
    .replaceAll('from "@/primitives/', 'from "./')
    .replaceAll("from '@/primitives/", "from './")

  if (next !== raw) {
    writeFileSync(filePath, next, 'utf8')
    updated += 1
  }
}

console.log(`[normalize-shadcn] Normalized imports in ${updated} primitive files.`)
