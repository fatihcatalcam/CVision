import { useCallback, useEffect, useRef, useState } from 'react';
import { saveCvFix, type CardState, type CvFixPatch, type ResumeDocument, type TemplateId } from '../../services/cvFixApi';

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

interface Saveable {
  doc: ResumeDocument;
  cards: CardState[];
  template: TemplateId;
  /** Bumped on every change; 0 is the state the page opened with. */
  version: number;
}

function payload(s: Saveable): CvFixPatch {
  return {
    document: s.doc,
    template: s.template,
    cards: s.cards.map(({ id, status, answer }) => ({ id, status, answer })),
  };
}

/**
 * Save the editor a second after the last change.
 *
 * - One save at a time. A change made while a save is on its way waits for it
 *   and then the latest state goes out, so an older PATCH can never land after
 *   a newer one and roll the server back.
 * - Leaving the page (pagehide, or the tab going hidden) sends whatever is not
 *   yet saved with keepalive, so it survives the tab closing - also after a
 *   failed save. When that request lands the change counts as saved.
 *
 * "Unsaved" is derived (the saved version lags the current one), so no effect
 * sets state synchronously.
 */
export function useAutosave(id: string, state: Saveable, delayMs = 1000): { status: SaveStatus } {
  const [savedVersion, setSavedVersion] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'saving' | 'error'>('idle');
  const latest = useRef(state);
  const saved = useRef(0);
  const inFlight = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    latest.current = state;
  }, [state]);

  const markSaved = useCallback((version: number) => {
    if (version > saved.current) {
      saved.current = version;
      setSavedVersion(version);
    }
  }, []);

  const save = useCallback(async () => {
    if (inFlight.current) {
      again.current = true;
      return;
    }
    const snapshot = latest.current;
    if (snapshot.version <= saved.current) return;
    inFlight.current = true;
    setPhase('saving');
    try {
      await saveCvFix(id, payload(snapshot));
      markSaved(snapshot.version);
      setPhase('idle');
    } catch {
      setPhase('error');
    } finally {
      inFlight.current = false;
      if (again.current) {
        again.current = false;
        void save();
      }
    }
  }, [id, markSaved]);

  useEffect(() => {
    if (state.version === 0) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void save(); }, delayMs);
  }, [state.version, delayMs, save]);

  useEffect(() => {
    const flush = () => {
      const snapshot = latest.current;
      if (snapshot.version <= saved.current) return;
      if (timer.current) clearTimeout(timer.current);
      saveCvFix(id, payload(snapshot), { keepalive: true })
        .then(() => markSaved(snapshot.version))
        .catch(() => {});
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [id, markSaved]);

  const status: SaveStatus =
    phase === 'error' ? 'error'
      : phase === 'saving' ? 'saving'
        : savedVersion >= state.version ? 'saved' : 'unsaved';
  return { status };
}
