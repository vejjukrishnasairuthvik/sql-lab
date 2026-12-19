import type { Comparison, GradeReport } from '../engine/grader';
import { formatCell } from './ResultsTable';

interface Props {
  report: GradeReport;
  onDismiss: () => void;
}

function CheckRow({ label, cmp }: { label: string; cmp: Comparison }) {
  const ok = cmp.ran && cmp.columnsMatch && cmp.rowCountMatch && cmp.rowsMatch && cmp.orderMatch;
  return (
    <div className={ok ? 'check ok' : 'check bad'}>
      <span className="check-mark">{ok ? '✓' : '✕'}</span>
      <span className="check-label">{label}</span>
      <span className="muted small">
        {cmp.ran ? `${cmp.actualRows} rows returned, ${cmp.expectedRows} expected` : 'did not run'}
      </span>
    </div>
  );
}

function RowList({ title, rows }: { title: string; rows: unknown[][] }) {
  if (!rows.length) return null;
  // Collapse identical rows so a fan-out mistake reads as one row xN, not N lines.
  const grouped = new Map<string, { cells: unknown[]; count: number }>();
  for (const r of rows) {
    const key = r.map((c) => formatCell(c as string | number | null)).join('\u001f');
    const hit = grouped.get(key);
    if (hit) hit.count++;
    else grouped.set(key, { cells: r, count: 1 });
  }
  return (
    <div className="diff-block">
      <div className="preview-label">{title}</div>
      <ul className="diff-rows">
        {[...grouped.values()].map((g, i) => (
          <li key={i} className="mono">
            {g.cells.map((c) => formatCell(c as string | number | null)).join('  ·  ')}
            {g.count > 1 && <span className="diff-count">×{g.count}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function GradePanel({ report, onDismiss }: Props) {
  return (
    <div className={report.pass ? 'grade pass' : 'grade fail'}>
      <div className="grade-head">
        <span className={report.pass ? 'grade-badge pass' : 'grade-badge fail'}>{report.pass ? 'PASS' : 'FAIL'}</span>
        <span className="grade-headline">{report.headline}</span>
        <button className="btn ghost small" onClick={onDismiss}>
          dismiss
        </button>
      </div>
      {report.reasons.length > 0 && (
        <ul className="grade-reasons">
          {report.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      <div className="checks">
        <CheckRow label="Visible data" cmp={report.visible} />
        <CheckRow label="Hidden edge-case data" cmp={report.hidden} />
      </div>
      {!report.pass && (
        <div className="diffs">
          <RowList title="Rows that should be there but are missing" rows={report.visible.missingRows} />
          <RowList title="Rows that should not be there" rows={report.visible.extraRows} />
          {report.hiddenFailed && (
            <>
              <RowList title="Hidden data: missing rows" rows={report.hidden.missingRows} />
              <RowList title="Hidden data: extra rows" rows={report.hidden.extraRows} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
