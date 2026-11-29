/**
 * The element a card path points at, or the closest enclosing one for a field
 * that has no element of its own ("experience[exp_1].start" -> the job).
 * Only dot segments are dropped: a list item that does not exist is not found.
 */
export function resolveTarget(root: ParentNode, path: string): HTMLElement | null {
  let p = path;
  for (;;) {
    const el = root.querySelector<HTMLElement>(`[data-cv-path="${CSS.escape(p)}"]`);
    if (el) return el;
    const dot = p.lastIndexOf('.');
    if (dot < 0) return null;
    p = p.slice(0, dot);
  }
}
