import type { Database, QueryExecResult } from 'sql.js'

export interface TableInfo {
  name: string
  rowCount: number
}

export interface ColumnInfo {
  name: string
  type: string
  notNull: boolean
  primaryKey: boolean
  defaultValue: string | null
}

export interface QueryResult {
  columns: string[]
  rows: unknown[][]
  rowsAffected: number
  durationMs: number
}

/** Quotes an identifier so table and column names with spaces or quotes are safe. */
export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`
}

export function listTables(db: Database): TableInfo[] {
  const res = db.exec(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  )
  const names = (res[0]?.values ?? []).map((r) => String(r[0]))
  return names.map((name) => {
    const count = db.exec(`SELECT COUNT(*) FROM ${quoteIdent(name)}`)
    return { name, rowCount: Number(count[0]?.values[0][0] ?? 0) }
  })
}

export function describeTable(db: Database, table: string): ColumnInfo[] {
  const res = db.exec(`PRAGMA table_info(${quoteIdent(table)})`)
  return (res[0]?.values ?? []).map((r) => ({
    name: String(r[1]),
    type: String(r[2] || 'ANY'),
    notNull: r[3] === 1,
    defaultValue: r[4] === null ? null : String(r[4]),
    primaryKey: Number(r[5]) > 0,
  }))
}

export interface BrowseOptions {
  table: string
  page: number // 0-based
  pageSize: number
  sortColumn?: string
  sortDir?: 'asc' | 'desc'
}

export function buildBrowseQuery(opts: BrowseOptions): string {
  const order = opts.sortColumn ? ` ORDER BY ${quoteIdent(opts.sortColumn)} ${opts.sortDir === 'desc' ? 'DESC' : 'ASC'}` : ''
  const offset = Math.max(0, opts.page) * opts.pageSize
  return `SELECT * FROM ${quoteIdent(opts.table)}${order} LIMIT ${opts.pageSize} OFFSET ${offset}`
}

function toResult(res: QueryExecResult[], rowsAffected: number, durationMs: number): QueryResult {
  // Show the last statement that returned rows, like most SQL clients.
  const last = res.at(-1)
  return { columns: last?.columns ?? [], rows: last?.values ?? [], rowsAffected, durationMs }
}

/** Runs one or more statements. Throws the SQLite error message on failure. */
export function runSql(db: Database, sql: string): QueryResult {
  // total_changes() counts every row written so far, so the difference is what this run changed.
  const totalChanges = () => Number(db.exec('SELECT total_changes()')[0].values[0][0])
  const before = totalChanges()
  const t0 = performance.now()
  const res = db.exec(sql)
  const durationMs = performance.now() - t0
  return toResult(res, totalChanges() - before, durationMs)
}

export function formatCell(v: unknown): string {
  if (v === null || v === undefined) return 'NULL'
  if (v instanceof Uint8Array) return `<blob ${v.length} bytes>`
  return String(v)
}

/** Turns a result into CSV, quoting values that contain commas, quotes or new lines. */
export function toCsv(result: Pick<QueryResult, 'columns' | 'rows'>): string {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : v instanceof Uint8Array ? '' : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [result.columns.map(esc).join(','), ...result.rows.map((r) => r.map(esc).join(','))].join('\n') + '\n'
}
