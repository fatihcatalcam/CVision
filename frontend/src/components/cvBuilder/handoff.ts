/**
 * The CV builder hands its PDF to the uploader through router state
 * (`navigate(..., { state: { builtCv: file } })`), so nothing is stored or
 * sent before the person presses the upload button themselves.
 */
export function builtCvFrom(state: unknown): File | undefined {
  const file = (state as { builtCv?: unknown } | null)?.builtCv;
  return file instanceof File ? file : undefined;
}
