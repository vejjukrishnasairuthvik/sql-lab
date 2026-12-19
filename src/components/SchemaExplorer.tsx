import { useMemo, useState } from 'react';
import type { Database } from 'sql.js';
import type { DatasetDef } from '../data/types';
import { runQuery } from '../engine/sqlcore';
import { ResultsTable } from './ResultsTable';

interface Props {
  dataset: DatasetDef;
  db: Database | null;
}

export function SchemaExplorer({ dataset, db }: Props) {
  const [openTable, setOpenTable] = useState<string | null>(dataset.tables[0]?.name ?? null);

  const preview = useMemo(() => {
    if (!db || !openTable) return null;
    const out = runQuery(db, `SELECT * FROM ${openTable} LIMIT 5;`);
    return out.ok ? out.result : null;
  }, [db, openTable, dataset.key]);

  return (
    <div className="schema">
      <p className="schema-intro">
        {dataset.story}
      </p>
      <div className="schema-tables">
        {dataset.tables.map((t) => {
          const open = openTable === t.name;
          return (
            <div key={t.name} className={open ? 'schema-table open' : 'schema-table'}>
              <button className="schema-table-head" onClick={() => setOpenTable(open ? null : t.name)}>
                <span className="chev">{open ? '▾' : '▸'}</span>
                <span className="mono strong">{t.name}</span>
                <span className="muted small">{t.rows.length} rows</span>
              </button>
              {open && (
                <div className="schema-table-body">
                  <ul className="columns">
                    {t.columns.map((c) => (
                      <li key={c.name}>
                        <span className="mono col-name">{c.name}</span>
                        <span className="mono col-type">{c.type.toLowerCase()}</span>
                        {c.pk && <span className="tag pk">pk</span>}
                        {c.ref && <span className="tag ref">fk → {c.ref}</span>}
                        {c.nullable && <span className="tag null">nullable</span>}
                        {c.note && <span className="col-note">{c.note}</span>}
                      </li>
                    ))}
                  </ul>
                  <div className="preview-label">first 5 rows</div>
                  {preview ? (
                    <ResultsTable columns={preview.columns} rows={preview.rows} maxRows={5} compact />
                  ) : (
                    <div className="empty-state">Loading preview…</div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
