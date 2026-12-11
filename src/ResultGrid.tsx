import { formatCell } from './db/sql'

interface Props {
  columns: string[]
  rows: unknown[][]
  sortColumn?: string
  sortDir?: 'asc' | 'desc'
  onSort?: (column: string) => void
}

export function ResultGrid({ columns, rows, sortColumn, sortDir, onSort }: Props) {
  if (columns.length === 0) return <p className="muted pad">No rows returned.</p>
  return (
    <div className="grid-wrap">
      <table className="grid">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} onClick={onSort ? () => onSort(c) : undefined} className={onSort ? 'sortable' : ''}>
                {c}
                {sortColumn === c && <span className="arrow">{sortDir === 'desc' ? ' ▼' : ' ▲'}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className={v === null ? 'null' : typeof v === 'number' ? 'num' : ''}>
                  {formatCell(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
