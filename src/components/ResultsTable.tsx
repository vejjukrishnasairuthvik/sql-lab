import type { Cell } from '../data/types';

interface Props {
  columns: string[];
  rows: Cell[][];
  ms?: number;
  truncated?: boolean;
  maxRows?: number;
  compact?: boolean;
}

export function formatCell(v: Cell): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') {
    if (Number.isInteger(v)) return String(v);
    return String(Math.round(v * 10000) / 10000);
  }
  return String(v);
}

export function ResultsTable({ columns, rows, ms, truncated, maxRows = 200, compact }: Props) {
  if (columns.length === 0) {
    return <div className="empty-state">No result set. Run a SELECT query.</div>;
  }
  const shown = rows.slice(0, maxRows);
  return (
    <div className="results-wrap">
      <div className="results-meta">
        <span>
          <strong>{rows.length}</strong> row{rows.length === 1 ? '' : 's'}
        </span>
        {ms !== undefined && (
          <>
            <span className="dot" />
            <span>{ms.toFixed(2)} ms</span>
          </>
        )}
        {truncated && (
          <>
            <span className="dot" />
            <span className="warn-text">capped at 5000 rows</span>
          </>
        )}
        {rows.length > shown.length && (
          <>
            <span className="dot" />
            <span className="muted">showing first {shown.length}</span>
          </>
        )}
      </div>
      <div className={compact ? 'table-scroll compact' : 'table-scroll'}>
        <table className="results">
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={`${c}-${i}`}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, ri) => (
              <tr key={ri}>
                {r.map((cell, ci) => (
                  <td key={ci} className={cell === null ? 'null-cell' : typeof cell === 'number' ? 'num-cell' : ''}>
                    {formatCell(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
