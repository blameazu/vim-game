import { useCallback, useMemo, useRef, useState } from 'react';
import type { PlayRecord } from './core/types';
import { addRecord, browserStore, loadSave, writeSave, type SaveData } from './core/storage';
import { LEVELS, levelById, nextLevel } from './levels';
import { strings } from './i18n';
import { LevelSelect } from './ui/LevelSelect';
import { GameScreen } from './ui/GameScreen';
import { ResultScreen } from './ui/ResultScreen';

type Screen =
  | { name: 'select' }
  | { name: 'play'; levelId: string; attempt: number }
  | { name: 'result'; levelId: string; record: PlayRecord };

function isTouchOnly(): boolean {
  if (typeof matchMedia !== 'function') return false;
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
}

export function App() {
  const store = useMemo(() => browserStore(), []);
  const [save, setSave] = useState<SaveData>(() => loadSave(store));
  const [storageOk, setStorageOk] = useState(store !== null);
  const [screen, setScreen] = useState<Screen>({ name: 'select' });
  const touchOnly = useMemo(isTouchOnly, []);

  const saveRef = useRef(save);
  const record = useCallback(
    (r: PlayRecord) => {
      const next = addRecord(saveRef.current, r);
      saveRef.current = next;
      setSave(next);
      if (!writeSave(store, next)) setStorageOk(false);
    },
    [store],
  );

  const play = useCallback((levelId: string) => {
    setScreen((s) => ({ name: 'play', levelId, attempt: s.name === 'play' ? s.attempt + 1 : 0 }));
  }, []);
  const toSelect = useCallback(() => setScreen({ name: 'select' }), []);

  let body: React.ReactNode = null;
  if (screen.name === 'select') {
    body = <LevelSelect levels={LEVELS} save={save} onPlay={play} />;
  } else {
    const level = levelById(screen.levelId);
    if (!level) body = <LevelSelect levels={LEVELS} save={save} onPlay={play} />;
    else if (screen.name === 'play') {
      body = (
        <GameScreen
          key={`${level.id}:${screen.attempt}`}
          level={level}
          levelNumber={LEVELS.indexOf(level) + 1}
          onComplete={(r) => {
            record(r);
            setScreen({ name: 'result', levelId: level.id, record: r });
          }}
          onAbandon={record}
          onRestart={() => play(level.id)}
          onExit={toSelect}
        />
      );
    } else {
      const next = nextLevel(level.id);
      body = (
        <ResultScreen
          level={level}
          record={screen.record}
          hasNext={!!next}
          onRetry={() => play(level.id)}
          onNext={() => next && play(next.id)}
          onLevels={toSelect}
        />
      );
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <span className="logo" aria-hidden="true">
          &gt;_
        </span>
        <span className="app-title">{strings.appTitle}</span>
        <span className="dim small tagline">{strings.appTagline}</span>
      </header>
      {touchOnly && (
        <p className="notice" role="note">
          ⌨ {strings.mobileNotice}
        </p>
      )}
      {!storageOk && (
        <p className="notice" role="note">
          ⓘ {strings.storageNotice}
        </p>
      )}
      {body}
    </div>
  );
}
