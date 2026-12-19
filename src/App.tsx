import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Database, SqlJsStatic } from 'sql.js';
import { CHALLENGES, MODULES, getChallenge } from './data';
import { getDataset } from './data/datasets';
import type { DatasetKey } from './data/types';
import { buildDatabase, runQuery } from './engine/sqlcore';
import type { RunOutcome } from './engine/sqlcore';
import { grade } from './engine/grader';
import type { GradeReport } from './engine/grader';
import { translateError } from './engine/errors';
import { loadSqlEngine } from './engine/sqljs';
import { loadState, saveState, resetState, streakFrom, todayKey } from './engine/storage';
import type { LabState } from './engine/storage';
import { Editor } from './components/Editor';
import { ResultsTable } from './components/ResultsTable';
import { SchemaExplorer } from './components/SchemaExplorer';
import { LessonPanel } from './components/LessonPanel';
import { HintPanel } from './components/HintPanel';
import { GradePanel } from './components/GradePanel';
import { Sandbox } from './components/Sandbox';

type Route = 'learn' | 'sandbox';
type Tab = 'lesson' | 'schema' | 'hints';

function parseRoute(): Route {
  return window.location.hash.replace(/^#\/?/, '').startsWith('sandbox') ? 'sandbox' : 'learn';
}

export default function App() {
  const [state, setState] = useState<LabState>(() => loadState());
  const [route, setRoute] = useState<Route>(() => parseRoute());
  const [engine, setEngine] = useState<SqlJsStatic | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string>(() => {
    const saved = loadState().lastChallenge;
    return getChallenge(saved) ? saved : CHALLENGES[0].id;
  });
  const [code, setCode] = useState<string>(() => {
    const s = loadState();
    const ch = getChallenge(s.lastChallenge) ?? CHALLENGES[0];
    return s.drafts[ch.id] ?? ch.starter;
  });
  const [tab, setTab] = useState<Tab>('lesson');
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const [report, setReport] = useState<GradeReport | null>(null);
  const [, setDbNonce] = useState(0);

  const dbs = useRef<{ visible: Map<DatasetKey, Database>; hidden: Map<DatasetKey, Database> }>({
    visible: new Map(),
    hidden: new Map(),
  });

  const challenge = getChallenge(activeId) ?? CHALLENGES[0];
  const module = MODULES.find((m) => m.id === challenge.moduleId)!;
  const idx = CHALLENGES.findIndex((c) => c.id === challenge.id);
  const solvedCount = Object.keys(state.solved).length;
  const streak = useMemo(() => streakFrom(state.solved), [state.solved]);

  // ---- engine boot -------------------------------------------------------
  useEffect(() => {
    let alive = true;
    loadSqlEngine()
      .then((sql) => {
        if (alive) setEngine(sql);
      })
      .catch((err: Error) => {
        if (alive) setEngineError(err.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  // ---- theme -------------------------------------------------------------
  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  // ---- routing -----------------------------------------------------------
  useEffect(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // ---- persistence -------------------------------------------------------
  const latestDraft = useRef({ id: challenge.id, code });
  latestDraft.current = { id: challenge.id, code };

  useEffect(() => {
    const t = setTimeout(() => {
      setState((prev) => {
        const next: LabState = { ...prev, drafts: { ...prev.drafts, [challenge.id]: code }, lastChallenge: challenge.id };
        saveState(next);
        return next;
      });
    }, 300);
    return () => clearTimeout(t);
  }, [code, challenge.id]);

  // Flush the in-flight draft when the tab is closed or reloaded, so the last
  // few keystrokes are never lost to the debounce.
  useEffect(() => {
    const flush = () => {
      const current = loadState();
      saveState({
        ...current,
        drafts: { ...current.drafts, [latestDraft.current.id]: latestDraft.current.code },
        lastChallenge: latestDraft.current.id,
      });
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, []);

  const patch = useCallback((fn: (prev: LabState) => LabState) => {
    setState((prev) => {
      const next = fn(prev);
      saveState(next);
      return next;
    });
  }, []);

  // ---- databases ---------------------------------------------------------
  const visibleDbFor = useCallback(
    (key: DatasetKey): Database | null => {
      if (!engine) return null;
      let db = dbs.current.visible.get(key);
      if (!db) {
        db = buildDatabase(engine, getDataset(key, 'visible'));
        dbs.current.visible.set(key, db);
      }
      return db;
    },
    [engine],
  );

  const hiddenDbFor = useCallback(
    (key: DatasetKey): Database | null => {
      if (!engine) return null;
      let db = dbs.current.hidden.get(key);
      if (!db) {
        db = buildDatabase(engine, getDataset(key, 'hidden'));
        dbs.current.hidden.set(key, db);
      }
      return db;
    },
    [engine],
  );

  const visibleDb = visibleDbFor(challenge.dataset);
  const dataset = getDataset(challenge.dataset, 'visible');
  const schema = useMemo(
    () => Object.fromEntries(dataset.tables.map((t) => [t.name, t.columns.map((c) => c.name)])),
    [dataset],
  );

  // ---- actions -----------------------------------------------------------
  function goToChallenge(id: string) {
    if (id === challenge.id) return;
    const next = getChallenge(id);
    if (!next) return;
    patch((prev) => ({ ...prev, drafts: { ...prev.drafts, [challenge.id]: code }, lastChallenge: id }));
    setActiveId(id);
    setCode(state.drafts[id] ?? next.starter);
    setOutcome(null);
    setReport(null);
    setTab('lesson');
  }

  function run() {
    if (!visibleDb) return;
    const out = runQuery(visibleDb, code);
    setOutcome(out);
    setReport(null);
  }

  function submit() {
    if (!visibleDb) return;
    const hiddenDb = hiddenDbFor(challenge.dataset);
    if (!hiddenDb) return;
    const rep = grade({
      userSql: code,
      referenceSql: challenge.reference,
      orderMatters: challenge.orderMatters,
      visibleDb,
      hiddenDb,
    });
    setReport(rep);
    setOutcome(runQuery(visibleDb, code));
    if (rep.pass) {
      patch((prev) => ({
        ...prev,
        solved: {
          ...prev.solved,
          [challenge.id]: {
            at: `${todayKey()}T${new Date().toTimeString().slice(0, 8)}`,
            attempts: (prev.solved[challenge.id]?.attempts ?? 0) + 1,
          },
        },
      }));
    }
  }

  function resetDb() {
    const key = challenge.dataset;
    dbs.current.visible.get(key)?.close();
    dbs.current.visible.delete(key);
    dbs.current.hidden.get(key)?.close();
    dbs.current.hidden.delete(key);
    setOutcome(null);
    setReport(null);
    setDbNonce((n) => n + 1);
  }

  const isSolved = Boolean(state.solved[challenge.id]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">SQL</span>
          <span className="brand-name">Mastery Lab</span>
        </div>
        <nav className="routes">
          <button
            className={route === 'learn' ? 'route active' : 'route'}
            onClick={() => {
              window.location.hash = '#/learn';
              setRoute('learn');
            }}
          >
            Learn
          </button>
          <button
            className={route === 'sandbox' ? 'route active' : 'route'}
            onClick={() => {
              window.location.hash = '#/sandbox';
              setRoute('sandbox');
            }}
          >
            Sandbox
          </button>
        </nav>
        <div className="spacer" />
        <div className="stats">
          <span className="stat">
            <strong>{solvedCount}</strong>
            <span className="muted">/ {CHALLENGES.length} solved</span>
          </span>
          <span className="stat">
            <strong>{streak}</strong>
            <span className="muted">day streak</span>
          </span>
        </div>
        <button
          className="btn ghost icon"
          title="Toggle theme"
          onClick={() => patch((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))}
        >
          {state.theme === 'dark' ? '☀' : '☾'}
        </button>
        <button
          className="btn ghost icon"
          title="Reset all progress"
          onClick={() => {
            if (window.confirm('Reset all progress, drafts and solved challenges?')) {
              const fresh = resetState();
              setState(fresh);
              setActiveId(CHALLENGES[0].id);
              setCode(CHALLENGES[0].starter);
              setOutcome(null);
              setReport(null);
            }
          }}
        >
          ⟲
        </button>
      </header>

      {engineError && (
        <div className="boot-error">
          SQLite engine failed to load: {engineError}
        </div>
      )}

      {route === 'sandbox' ? (
        <Sandbox
          engine={engine}
          drafts={state.sandboxDrafts}
          onDraft={(key, sql) => patch((prev) => ({ ...prev, sandboxDrafts: { ...prev.sandboxDrafts, [key]: sql } }))}
        />
      ) : (
        <div className="learn">
          <aside className="rail">
            <div className="rail-head">Curriculum</div>
            <div className="rail-body">
              {MODULES.map((m) => {
                const items = CHALLENGES.filter((c) => c.moduleId === m.id);
                const done = items.filter((c) => state.solved[c.id]).length;
                return (
                  <div key={m.id} className="rail-module">
                    <div className="rail-module-head">
                      <span className="rail-module-title">
                        {m.id}. {m.title}
                      </span>
                      <span className={done === items.length ? 'rail-count done' : 'rail-count'}>
                        {done}/{items.length}
                      </span>
                    </div>
                    {items.map((c) => {
                      const active = c.id === challenge.id;
                      const solved = Boolean(state.solved[c.id]);
                      return (
                        <button
                          key={c.id}
                          className={active ? 'rail-item active' : 'rail-item'}
                          onClick={() => goToChallenge(c.id)}
                        >
                          <span className={solved ? 'dot-mark solved' : 'dot-mark'}>{solved ? '✓' : '·'}</span>
                          <span className="rail-item-title">{c.title}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </aside>

          <div className="pane left">
            <div className="tabs">
              <button className={tab === 'lesson' ? 'tab active' : 'tab'} onClick={() => setTab('lesson')}>
                Lesson &amp; prompt
              </button>
              <button className={tab === 'schema' ? 'tab active' : 'tab'} onClick={() => setTab('schema')}>
                Schema
              </button>
              <button className={tab === 'hints' ? 'tab active' : 'tab'} onClick={() => setTab('hints')}>
                Hints
              </button>
            </div>
            <div className="pane-body">
              {tab === 'lesson' && <LessonPanel challenge={challenge} module={module} />}
              {tab === 'schema' && <SchemaExplorer dataset={dataset} db={visibleDb} />}
              {tab === 'hints' && <HintPanel challenge={challenge} />}
            </div>
          </div>

          <section className="pane right">
            <div className="editor-bar">
              <button className="btn primary" onClick={run} disabled={!visibleDb}>
                Run <span className="kbd">⌘↵</span>
              </button>
              <button className="btn accent" onClick={submit} disabled={!visibleDb}>
                Submit &amp; grade
              </button>
              <button className="btn ghost" onClick={resetDb} disabled={!visibleDb}>
                Reset DB
              </button>
              <span className="spacer" />
              {isSolved && <span className="solved-pill">✓ solved</span>}
              <button className="btn ghost icon" onClick={() => goToChallenge(CHALLENGES[idx - 1]?.id)} disabled={idx <= 0} title="Previous challenge">
                ←
              </button>
              <button
                className="btn ghost icon"
                onClick={() => goToChallenge(CHALLENGES[idx + 1]?.id)}
                disabled={idx >= CHALLENGES.length - 1}
                title="Next challenge"
              >
                →
              </button>
            </div>

            <div className="editor-wrap">
              {visibleDb ? (
                <Editor
                  key={challenge.id}
                  value={code}
                  onChange={setCode}
                  onRun={run}
                  schema={schema}
                  placeholder={challenge.starter}
                />
              ) : (
                <div className="empty-state">Loading SQLite engine…</div>
              )}
            </div>

            <div className="output">
              {report && <GradePanel report={report} onDismiss={() => setReport(null)} />}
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
              {!outcome && !report && (
                <div className="empty-state">
                  Press Run (or Ctrl/Cmd + Enter) to see your result. Submit &amp; grade checks it against the reference on
                  visible and hidden data.
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
