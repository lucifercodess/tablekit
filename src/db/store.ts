import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { seedSample } from './sample'

const DB_KEY = 'tablekit:db:v1'
const HISTORY_KEY = 'tablekit:history:v1'

let sqlPromise: Promise<SqlJsStatic> | null = null
function loadSql() {
  sqlPromise ??= initSqlJs({ locateFile: () => wasmUrl })
  return sqlPromise
}

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

function fromBase64(text: string): Uint8Array {
  const s = atob(text)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

/** Opens the saved database, or a fresh sample one when nothing is saved. */
export async function openDatabase(): Promise<Database> {
  const SQL = await loadSql()
  const saved = localStorage.getItem(DB_KEY)
  if (saved) {
    try {
      return new SQL.Database(fromBase64(saved))
    } catch {
      // A broken save falls back to the sample below.
    }
  }
  const db = new SQL.Database()
  seedSample(db)
  return db
}

export async function sampleDatabase(): Promise<Database> {
  const SQL = await loadSql()
  const db = new SQL.Database()
  seedSample(db)
  return db
}

export async function databaseFromFile(file: File): Promise<Database> {
  const SQL = await loadSql()
  return new SQL.Database(new Uint8Array(await file.arrayBuffer()))
}

/** Saves the whole database. Returns false when it is too big for localStorage. */
export function persist(db: Database): boolean {
  try {
    localStorage.setItem(DB_KEY, toBase64(db.export()))
    return true
  } catch {
    return false
  }
}

export function loadHistory(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function saveHistory(history: string[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 50)))
  } catch {
    // Ignore storage errors.
  }
}
