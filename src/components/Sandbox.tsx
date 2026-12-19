import { useEffect, useState } from 'react';
import type { Database, SqlJsStatic } from 'sql.js';
import { DATASET_META, getDataset } from '../data/datasets';
import { buildDatabase, runQuery } from '../engine/sqlcore';
import type { RunOutcome } from '../engine/sqlcore';
import type { DatasetKey } from '../data/types';
import { translateError } from '../engine/errors';
import { Editor } from './Editor';
import { ResultsTable } from './ResultsTable';
import { SchemaExplorer } from './SchemaExplorer';

interface Props {
  engine: SqlJsStatic | null;
  drafts: Record<string, string>;
  onDraft: (key: string, sql: string) => void;
}

const STARTER = `-- Free play. Every table in this dataset is live in SQLite.
-- Try: SELECT * FROM ${'{table}'} LIMIT 10;

SELECT 1 AS ready;
`;

export function Sandbox({ engine, drafts, onDraft }: Props) {
  const [datasetKey, setDatasetKey] = useState<DatasetKey>('ecommerce');
  const [db, setDb] = useState<Database | null>(null);
  const [code, setCode] = useState(drafts['sandbox:ecommerce'] ?? STARTER);
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);

  useEffect(() => {
    if (!engine) return;
    const next = buildDatabase(engine, getDataset(datasetKey, 'visible'));
    setDb(next);
    return () => next.close();
  }, [engine, datasetKey]);

  const dataset = getDataset(datasetKey, 'visible');

  function switchDataset(key: DatasetKey) {
    onDraft(`sandbox:${datasetKey}`, code);
    setDatasetKey(key);
    setCode(drafts[`sandbox:${key}`] ?? STARTER);
    setOutcome(null);
  }

  function run() {
    if (!db) return;
    setOutcome(runQuery(db, code));
  }

  const schema = Object.fromEntries(dataset.tables.map((t) => [t.name, t.columns.map((c) => c.name)]));

  return (
    <div className="sandbox">
      <aside className="pane left">
        <div className="pane-head">
          <h2>Sandbox</h2>
          <div className="dataset-switch">
            {DATASET_META.map((d) => (
              <button
                key={d.key}
                className={d.key === datasetKey ? 'btn chip active' : 'btn chip'}
                onClick={() => switchDataset(d.key)}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
        <div className="pane-body">
          <SchemaExplorer dataset={dataset} db={db} />
        </div>
      </aside>
      <section className="pane right">
        <div className="editor-bar">
          <button className="btn primary" onClick={run} disabled={!db}>
            Run query
          </button>
          <span className="muted small">Ctrl/Cmd + Enter</span>
          <span className="spacer" />
          <span className="muted small">{dataset.label}</span>
        </div>
        <div className="editor-wrap">
          <Editor
            key={datasetKey}
            value={code}
            onChange={(v) => {
              setCode(v);
              onDraft(`sandbox:${datasetKey}`, v);
            }}
            onRun={run}
            schema={schema}
          />
        </div>
        <div className="output">
          {outcome && !outcome.ok && (
            <div className="error-box">
              <div className="error-title">Query error</div>
              <div className="error-hint">{translateError(outcome.error)}</div>
              <pre className="error-raw">{outcome.error}</pre>
            </div>
          )}
          {outcome && outcome.ok && (
            <ResultsTable
              columns={outcome.result.columns}
              rows={outcome.result.rows}
              ms={outcome.result.ms}
              truncated={outcome.result.truncated}
            />
          )}
          {!outcome && <div className="empty-state">Run a query to see results. Nothing is graded here.</div>}
        </div>
      </section>
    </div>
  );
}
