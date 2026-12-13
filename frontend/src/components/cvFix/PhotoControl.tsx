import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImagePlus, Loader2 } from 'lucide-react';
import { toSquareJpeg } from './photo';

/**
 * The optional photo, at the top of the Design tab. Free in a preview too:
 * like the template, it is how the CV looks. Without a photo this shows only
 * the add button; the CV itself keeps no empty frame for it.
 *
 * Where the photo is kept is the caller's: the CV fix saves it on the server,
 * the builder in this browser. `persist` runs before the change is shown, so a
 * failed save never shows a photo that was not kept.
 */

interface Props {
  photo: string | null;
  onChange: (photo: string | null) => void;
  persist: (photo: string | null) => Promise<unknown>;
}

export function PhotoControl({ photo, onChange, persist }: Props) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'unreadable' | 'failed' | null>(null);

  const save = async (next: string | null) => {
    try {
      await persist(next);
      onChange(next);
    } catch {
      setError('failed');
    }
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      let jpeg: string;
      try {
        jpeg = await toSquareJpeg(file);
      } catch {
        setError('unreadable');
        return;
      }
      await save(jpeg);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await save(null);
    } finally {
      setBusy(false);
    }
  };

  const button = 'px-3 py-1.5 text-xs font-medium rounded-[var(--radius-md)] border border-[#EAEAEA] dark:border-white/10 hover:border-[#BDBDBD] disabled:opacity-60 transition-colors';

  return (
    <div className="p-3 rounded-xl border border-[#EAEAEA] dark:border-white/10">
      <p className="text-sm font-semibold text-[#111111] dark:text-[#e8e7e4]">{t('cvFix.photo.title')}</p>
      <p className="mt-0.5 text-xs text-[#6B6A65]">{t('cvFix.photo.hint')}</p>
      <div className="mt-3 flex items-center gap-3">
        {photo && <img src={photo} alt="" className="w-12 h-12 rounded object-cover flex-shrink-0" />}
        {photo ? (
          <>
            <button type="button" className={button} disabled={busy} onClick={() => input.current?.click()}>
              {t('cvFix.photo.change')}
            </button>
            <button type="button" className={button} disabled={busy} onClick={remove}>
              {t('cvFix.photo.remove')}
            </button>
          </>
        ) : (
          <button type="button" className={`${button} inline-flex items-center gap-1.5`} disabled={busy} onClick={() => input.current?.click()}>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <ImagePlus className="w-3.5 h-3.5" aria-hidden />}
            {t('cvFix.photo.add')}
          </button>
        )}
        {busy && photo && <Loader2 className="w-4 h-4 animate-spin text-[#6B6A65]" aria-hidden />}
      </div>
      <input
        ref={input}
        data-testid="cv-fix-photo-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {error && <p role="alert" className="mt-2 text-xs text-[#b45309]">{t(`cvFix.photo.${error}`)}</p>}
    </div>
  );
}
