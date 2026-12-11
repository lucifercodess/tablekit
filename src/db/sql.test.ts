import { createRequire } from 'node:module'
import initSqlJs, { type Database } from 'sql.js'
import { beforeEach, describe, expect, it } from 'vitest'
import { seedSample } from './sample'
import { buildBrowseQuery, describeTable, listTables, quoteIdent, runSql, toCsv } from './sql'

const require = createRequire(import.meta.url)
let db: Database

beforeEach(async () => {
  const SQL = await initSqlJs({ locateFile: (f) => require.resolve(`sql.js/dist/${f}`) })
  db = new SQL.Database()
  seedSample(db)
})

describe('schema helpers', () => {
  it('lists tables with row counts', () => {
    const tables = listTables(db)
    expect(tables.map((t) => t.name)).toEqual(['customers', 'order_items', 'orders', 'products'])
    expect(tables.find((t) => t.name === 'customers')?.rowCount).toBe(120)
  })

  it('describes columns and keys', () => {
    const cols = describeTable(db, 'products')
    expect(cols.find((c) => c.name === 'id')?.primaryKey).toBe(true)
    expect(cols.find((c) => c.name === 'stock')?.defaultValue).toBe('0')
  })

  it('quotes awkward identifiers', () => {
    expect(quoteIdent('my "table"')).toBe('"my ""table"""')
    db.run('CREATE TABLE "odd name" (x)')
    expect(listTables(db).some((t) => t.name === 'odd name')).toBe(true)
  })
})

describe('queries', () => {
  it('builds paged and sorted browse queries', () => {
    const sql = buildBrowseQuery({ table: 'products', page: 1, pageSize: 3, sortColumn: 'price', sortDir: 'desc' })
    expect(sql).toBe('SELECT * FROM "products" ORDER BY "price" DESC LIMIT 3 OFFSET 3')
    const rows = runSql(db, sql).rows
    expect(rows).toHaveLength(3)
  })

  it('returns the last result set and rows affected', () => {
    const r = runSql(db, "UPDATE products SET stock = 0 WHERE category = 'Office'; SELECT COUNT(*) AS n FROM products WHERE stock = 0")
    expect(r.columns).toEqual(['n'])
    expect(Number(r.rows[0][0])).toBeGreaterThanOrEqual(3)
  })

  it('reports zero changes for a plain SELECT after a write', () => {
    runSql(db, "UPDATE products SET stock = 1 WHERE id = 1")
    expect(runSql(db, 'SELECT * FROM products').rowsAffected).toBe(0)
  })

  it('throws SQLite errors for bad SQL', () => {
    expect(() => runSql(db, 'SELEC 1')).toThrow(/syntax error/)
  })

  it('writes CSV with quoting', () => {
    expect(toCsv({ columns: ['a', 'b'], rows: [['x,y', 'say "hi"'], [null, 3]] })).toBe('a,b\n"x,y","say ""hi"""\n,3\n')
  })
})
