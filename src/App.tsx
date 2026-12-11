import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Database } from 'sql.js'
import { EXAMPLE_QUERY } from './db/sample'
import { buildBrowseQuery, describeTable, listTables, runSql, toCsv, type QueryResult, type TableInfo } from './db/sql'
import { databaseFromFile, loadHistory, openDatabase, persist, sampleDatabase, saveHistory } from './db/store'
import { ResultGrid } from './ResultGrid'

const PAGE_SIZE = 50
type View = 'data' | 'structure' | 'query'

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export default function App() {
  const [db, setDb] = useState<Database | null>(null)
  const [version, setVersion] = useState(0) // bumps after every write so lists refresh
  const [tables, setTables] = useState<TableInfo[]>([])
  const [table, setTable] = useState<string | null>(null)
  const [view, setView] = useState<View>('data')
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<{ column?: string; dir: 'asc' | 'desc' }>({ dir: 'asc' })
  const [sql, setSql] = useState(EXAMPLE_QUERY)
  const [result, setResult] = useState<QueryResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<string[]>(loadHistory)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    openDatabase().then(setDb, (e) => setError(`Could not start SQLite: ${String(e)}`))
  }, [])

  useEffect(() => {
    if (!db) return
    const list = listTables(db)
    setTables(list)
    if (!table || !list.some((t) => t.name === table)) setTable(list[0]?.name ?? null)
  }, [db, version, table])

  const browse = useMemo(() => {
    if (!db || !table || view !== 'data') return null
    try {
      return runSql(db, buildBrowseQuery({ table, page, pageSize: PAGE_SIZE, sortColumn: sort.column, sortDir: sort.dir }))
    } catch (e) {
      return { columns: [], rows: [], rowsAffected: 0, durationMs: 0, error: String(e) }
    }
  }, [db, table, view, page, sort, version])

  const structure = useMemo(() => (db && table && view === 'structure' ? describeTable(db, table) : []), [db, table, view, version])
  const current = tables.find((t) => t.name === table)
  const pages = current ? Math.max(1, Math.ceil(current.rowCount / PAGE_SIZE)) : 1

  const execute = useCallback(() => {
    if (!db || !sql.trim()) return
    try {
      const r = runSql(db, sql)
      setResult(r)
      setError(null)
      const next = [sql.trim(), ...history.filter((h) => h !== sql.trim())]
      setHistory(next)
      saveHistory(next)
      if (r.rowsAffected > 0 || /\b(create|drop|alter|insert|update|delete)\b/i.test(sql)) {
        if (!persist(db)) setNotice('Database is too large to save in this browser. Download it to keep your changes.')
        setVersion((v) => v + 1)
      }
    } catch (e) {
      setResult(null)
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [db, sql, history])

  async function replaceDb(next: Database, message: string) {
    db?.close()
    setDb(next)
    persist(next)
    setTable(null)
    setPage(0)
    setResult(null)
    setVersion((v) => v + 1)
    setNotice(message)
  }

  if (!db) return <div className="loading">{error ?? 'Loading SQLite…'}</div>

  return (
    <div className="app">
      <header className="toolbar">
        <strong>Tablekit</strong>
        <span className="muted">SQLite in your browser</span>
        <span className="spacer" />
        <label className="file-btn">
          Open .sqlite
          <input
            type="file"
            accept=".sqlite,.db,.sqlite3"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              try {
                await replaceDb(await databaseFromFile(f), `Opened ${f.name}`)
              } catch {
                setNotice('That file is not a SQLite database.')
              }
              e.target.value = ''
            }}
          />
        </label>
        <button onClick={() => download('database.sqlite', db.export() as BlobPart, 'application/x-sqlite3')}>Download</button>
        <button
          onClick={async () => {
            if (confirm('Replace the current database with the sample store data?')) await replaceDb(await sampleDatabase(), 'Sample database restored.')
          }}
        >
          Reset sample
        </button>
      </header>
      {notice && (
        <div className="notice" onClick={() => setNotice(null)}>
          {notice} <span className="muted">(click to dismiss)</span>
        </div>
      )}

      <div className="main">
        <aside className="sidebar">
          <h3>Tables</h3>
          <ul>
            {tables.map((t) => (
              <li key={t.name}>
                <button
                  className={t.name === table ? 'active' : ''}
                  onClick={() => {
                    setTable(t.name)
                    setPage(0)
                    setSort({ dir: 'asc' })
                    if (view === 'query') setView('data')
                  }}
                >
                  <span>{t.name}</span>
                  <span className="count">{t.rowCount}</span>
                </button>
              </li>
            ))}
            {tables.length === 0 && <li className="muted">No tables yet.</li>}
          </ul>
        </aside>

        <section className="content">
          <nav className="tabs">
            {(['data', 'structure', 'query'] as View[]).map((v) => (
              <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
                {v === 'data' ? 'Data' : v === 'structure' ? 'Structure' : 'SQL'}
              </button>
            ))}
          </nav>

          {view === 'data' && table && browse && (
            <>
              <div className="pager">
                <button disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  ‹ Prev
                </button>
                <span>
                  Page {page + 1} of {pages} · {current?.rowCount ?? 0} rows
                </span>
                <button disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
                  Next ›
                </button>
                <span className="spacer" />
                <button onClick={() => download(`${table}.csv`, toCsv(browse), 'text/csv')}>Export page as CSV</button>
              </div>
              <ResultGrid
                columns={browse.columns}
                rows={browse.rows}
                sortColumn={sort.column}
                sortDir={sort.dir}
                onSort={(c) => {
                  setPage(0)
                  setSort((s) => (s.column === c ? { column: c, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { column: c, dir: 'asc' }))
                }}
              />
            </>
          )}

          {view === 'structure' && table && (
            <table className="grid structure">
              <thead>
                <tr>
                  <th>Column</th>
                  <th>Type</th>
                  <th>Not null</th>
                  <th>Default</th>
                  <th>Primary key</th>
                </tr>
              </thead>
              <tbody>
                {structure.map((c) => (
                  <tr key={c.name}>
                    <td>{c.name}</td>
                    <td>{c.type}</td>
                    <td>{c.notNull ? 'yes' : ''}</td>
                    <td>{c.defaultValue ?? ''}</td>
                    <td>{c.primaryKey ? 'yes' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {view === 'query' && (
            <div className="query">
              <textarea
                className="editor"
                spellCheck={false}
                value={sql}
                onChange={(e) => setSql(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault()
                    execute()
                  }
                }}
              />
              <div className="query-bar">
                <button className="primary" onClick={execute}>
                  Run (Ctrl+Enter)
                </button>
                {result && (
                  <span className="muted">
                    {result.rows.length} rows · {result.rowsAffected} changed · {result.durationMs.toFixed(1)} ms
                  </span>
                )}
                <span className="spacer" />
                {result && result.columns.length > 0 && (
                  <button onClick={() => download('result.csv', toCsv(result), 'text/csv')}>Export CSV</button>
                )}
              </div>
              {error && <pre className="error">{error}</pre>}
              {result && <ResultGrid columns={result.columns} rows={result.rows} />}
              {history.length > 0 && (
                <details className="history">
                  <summary>History ({history.length})</summary>
                  <ul>
                    {history.map((h, i) => (
                      <li key={i}>
                        <button onClick={() => setSql(h)}>{h.length > 140 ? `${h.slice(0, 140)}…` : h}</button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
