import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * The CV builder hands its PDF to the uploader through router state
 * (`navigate(..., { state: { builtCv: file } })`), so nothing is stored or
 * sent before the person presses the upload button themselves.
 */
export function builtCvFrom(state: unknown): File | undefined {
  const file = (state as { builtCv?: unknown } | null)?.builtCv;
  return file instanceof File ? file : undefined;
}

/**
 * Take the built PDF once and drop it from history, so a reload or Back
 * (from the analysis it started) does not offer to upload, and charge for,
 * the same file again. The page keeps it in state for its uploader.
 */
export function useBuiltCv(): File | undefined {
  const location = useLocation();
  const navigate = useNavigate();
  const [file] = useState(() => builtCvFrom(location.state));
  useEffect(() => {
    if (builtCvFrom(location.state)) {
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location, navigate]);
  return file;
}
