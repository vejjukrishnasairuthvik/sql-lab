import { useState } from 'react';
import type { Challenge, Module } from '../data/challenge-types';
import { datasetLabel } from '../data/datasets';

interface Props {
  challenge: Challenge;
  module: Module;
}

export function LessonPanel({ challenge, module }: Props) {
  const [showConcept, setShowConcept] = useState(false);
  const [showModule, setShowModule] = useState(false);

  return (
    <div className="lesson">
      <div className="lesson-kicker">
        Module {module.id} · {module.title}
      </div>
      <h2 className="lesson-title">{challenge.title}</h2>
      <p className="lesson-prompt">{challenge.prompt}</p>

      <div className="spec">
        <div className="spec-row">
          <span className="spec-label">Output columns</span>
          <span className="spec-value">
            {challenge.expectedColumns.map((c) => (
              <code key={c} className="chip">
                {c}
              </code>
            ))}
          </span>
        </div>
        <div className="spec-row">
          <span className="spec-label">Ordering</span>
          <span className="spec-value">
            {challenge.orderMatters ? (
              <code className="chip warn">{challenge.ordering}</code>
            ) : (
              <span className="muted">no specific order required</span>
            )}
          </span>
        </div>
        <div className="spec-row">
          <span className="spec-label">Dataset</span>
          <span className="spec-value">{datasetLabel(challenge.dataset)}</span>
        </div>
        <div className="spec-row">
          <span className="spec-label">Grading</span>
          <span className="spec-value muted">
            your result vs the reference, on the visible data and on a hidden edge-case dataset
          </span>
        </div>
      </div>

      <button className="collapse-head" onClick={() => setShowConcept((v) => !v)}>
        <span className="chev">{showConcept ? '▾' : '▸'}</span> Concept refresh · {challenge.concept.title}
      </button>
      {showConcept && (
        <div className="collapse-body">
          <ul className="bullet-list">
            {challenge.concept.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          {challenge.concept.snippet && <pre className="code-block">{challenge.concept.snippet}</pre>}
        </div>
      )}

      <button className="collapse-head" onClick={() => setShowModule((v) => !v)}>
        <span className="chev">{showModule ? '▾' : '▸'}</span> Module {module.id} concept lesson
      </button>
      {showModule && (
        <div className="collapse-body">
          <p className="muted small">{module.goal}</p>
          {module.lesson.map((b) => (
            <div key={b.heading} className="lesson-block">
              <h4>{b.heading}</h4>
              <p>{b.body}</p>
              {b.code && <pre className="code-block">{b.code}</pre>}
            </div>
          ))}
          <div className="callout warn">
            <div className="callout-title">Common pitfalls</div>
            <ul className="bullet-list">
              {module.pitfalls.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <div className="callout dialect">
            <div className="callout-title">Dialect note</div>
            <p>{module.dialect}</p>
          </div>
        </div>
      )}
    </div>
  );
}
