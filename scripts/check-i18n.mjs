/**
 * i18n guard — run with `npm run i18n:check`.
 *  1. en.json and ar.json must have exactly the same keys.
 *  2. Every literal key used in the code (t('…'), i18n.t('…'), 'validation.*' messages,
 *     nav labels…) must exist. Plural keys resolve through their _one/_other forms.
 *  3. Template keys (t(`users.status.${s}`)) are listed with `--verbose` for review.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const SRC = join(ROOT, 'src')
const verbose = process.argv.includes('--verbose')

const flatten = (obj, prefix = '', out = {}) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out)
    else out[key] = v
  }
  return out
}
const load = (lang) =>
  flatten(JSON.parse(readFileSync(join(SRC, 'locales', `${lang}.json`), 'utf8')))
const PLURAL = ['zero', 'one', 'two', 'few', 'many', 'other']
const en = load('en')
const ar = load('ar')

const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) {
      if (!['locales', 'mocks'].includes(name)) walk(p)
    } else if (/\.(tsx?)$/.test(name) && !name.endsWith('.gen.ts') && !name.endsWith('.d.ts'))
      files.push(p)
  }
}
walk(SRC)

const has = (dict, key) =>
  key in dict ||
  PLURAL.some((s) => `${key}_${s}` in dict) ||
  Object.keys(dict).some((k) => k.startsWith(`${key}.`))

const used = new Map() // key -> file
const templates = []
const LITERAL = /\bt\(\s*['"]([a-zA-Z][\w-]*(?:\.[\w-]+)+)['"]/g
// Strings that are i18n keys passed around as values (schema messages, nav labels, greetings)
const STRING_KEY = /['"]((?:validation|errors|nav|dashboard\.greeting)\.[\w.-]+)['"]/g
// t(cond ? 'a.b' : 'c.d')
const TERNARY = /\bt\([^'"`()]*\?\s*['"]([\w.]+)['"]\s*:\s*['"]([\w.]+)['"]/g
const TEMPLATE = /\bt\(\s*`([^`]+)`/g

for (const file of files) {
  const text = readFileSync(file, 'utf8')
  const rel = relative(ROOT, file)
  for (const re of [LITERAL, STRING_KEY])
    for (const m of text.matchAll(re)) if (!used.has(m[1])) used.set(m[1], rel)
  for (const m of text.matchAll(TERNARY))
    for (const k of [m[1], m[2]]) if (!used.has(k)) used.set(k, rel)
  for (const m of text.matchAll(TEMPLATE)) templates.push(`${m[1]}  (${rel})`)
}
// Validation messages live in mocks too (server field errors)
for (const m of readFileSync(join(SRC, 'mocks', 'handlers', 'users.ts'), 'utf8').matchAll(
  STRING_KEY,
))
  used.set(m[1], 'mocks')

let failed = false
const report = (title, list) => {
  if (!list.length) return
  failed = true
  console.error(`\n✗ ${title} (${list.length})`)
  list.slice(0, 2000).forEach((l) => console.error(`  - ${l}`))
}

// Plural forms differ per language (en: one/other · ar: zero/one/two/few/many/other) — compare base keys
const base = (k) => k.replace(new RegExp(`_(${PLURAL.join('|')})$`), '')
const enBase = new Set(Object.keys(en).map(base))
const arBase = new Set(Object.keys(ar).map(base))
report(
  'Keys in en.json missing from ar.json',
  [...enBase].filter((k) => !arBase.has(k)),
)
report(
  'Keys in ar.json missing from en.json',
  [...arBase].filter((k) => !enBase.has(k)),
)
const pluralBases = (dict) =>
  new Set(
    Object.keys(dict)
      .filter((k) => k !== base(k))
      .map(base),
  )
report(
  'Arabic plurals missing forms (need zero/one/two/few/many/other)',
  [...pluralBases(ar)].filter((b) => PLURAL.some((f) => !(`${b}_${f}` in ar))),
)
report(
  'English plurals missing _one/_other',
  [...pluralBases(en)].filter((b) => !(`${b}_one` in en && `${b}_other` in en)),
)
report(
  'Empty translations',
  Object.entries({ ...prefix('en', en), ...prefix('ar', ar) })
    .filter(([, v]) => v === '')
    .map(([k]) => k),
)
report(
  'Keys used in code but missing from en.json',
  [...used].filter(([k]) => !has(en, k)).map(([k, f]) => `${k}  (${f})`),
)

function prefix(lang, dict) {
  return Object.fromEntries(Object.entries(dict).map(([k, v]) => [`${lang}:${k}`, v]))
}

if (verbose) {
  console.log(`\nTemplate keys to review (${templates.length}):`)
  templates.forEach((t) => console.log(`  ${t}`))
}

if (failed) process.exit(1)
console.log(
  `✓ i18n OK — ${Object.keys(en).length} keys, en/ar in sync, ${used.size} literal keys verified`,
)
