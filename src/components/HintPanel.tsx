import { useEffect, useState } from 'react';
import type { Challenge } from '../data/challenge-types';

interface Props {
  challenge: Challenge;
}

const TITLES = ['Nudge', 'Skeleton', 'Full solution'];

export function HintPanel({ challenge }: Props) {
  const [revealed, setRevealed] = useState(0);

  useEffect(() => {
    setRevealed(0);
  }, [challenge.id]);

  return (
    <div className="hints">
      <p className="muted small">
        Three levels, each one costs you a little of the learning. Try the editor first.
      </p>
      {[0, 1, 2].map((level) => {
        const open = revealed > level;
        return (
          <div key={level} className={open ? 'hint open' : 'hint'}>
            <div className="hint-head">
              <span className="hint-level">Level {level + 1}</span>
              <span className="hint-title">{TITLES[level]}</span>
              {!open && (
                <button className="btn ghost small" onClick={() => setRevealed(level + 1)}>
                  Reveal
                </button>
              )}
            </div>
            {open && (
              <div className="hint-body">
                {level === 0 ? (
                  <p className="hint-prose">{challenge.hints[level]}</p>
                ) : (
                  <pre className="code-block">{challenge.hints[level]}</pre>
                )}
                {level === 2 && (
                  <>
                    <div className="preview-label">Why it works</div>
                    <ul className="bullet-list">
                      {challenge.walkthrough.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
      {revealed < 3 && (
        <button className="btn ghost" onClick={() => setRevealed((r) => Math.min(3, r + 1))}>
          Reveal next hint
        </button>
      )}
    </div>
  );
}
