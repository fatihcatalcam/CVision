import { useEffect, useRef, useState } from 'react';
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
 * Save the editor a second after the last change. If the page is hidden or
 * closed inside that second, the pending change goes out with keepalive so it
 * survives the tab closing.
 */
export function useAutosave(id: string, state: Saveable, delayMs = 1000): { status: SaveStatus } {
  // 'unsaved' is derived (the saved version lags the current one), so the
  // effect below never has to set state synchronously.
  const [savedVersion, setSavedVersion] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'saving' | 'error'>('idle');
  const latest = useRef(state);
  const pending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    latest.current = state;
  }, [state]);

  useEffect(() => {
    if (state.version === 0) return;
    pending.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      pending.current = false;
      const snapshot = latest.current;
      setPhase('saving');
      try {
        await saveCvFix(id, payload(snapshot));
        setSavedVersion(snapshot.version);
        setPhase('idle');
      } catch {
        setPhase('error');
      }
    }, delayMs);
  }, [id, state.version, delayMs]);

  useEffect(() => {
    const flush = () => {
      if (!pending.current) return;
      pending.current = false;
      if (timer.current) clearTimeout(timer.current);
      void saveCvFix(id, payload(latest.current), { keepalive: true }).catch(() => {});
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [id]);

  const status: SaveStatus =
    phase === 'error' ? 'error'
      : phase === 'saving' ? 'saving'
        : savedVersion === state.version || state.version === 0 ? 'saved' : 'unsaved';
  return { status };
}
