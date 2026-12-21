/**
 * Pick the table-of-contents entry for the section currently at the top of the
 * host document scroller.
 *
 * Mirrors the `dsh-markdown-editor` outline logic: a heading counts as active
 * once its top is within 100px of the scroller top. At the end of a scroll
 * container the last heading may never reach that line, so the bottom state
 * selects the last connected heading instead.
 */
export const TOC_ACTIVE_THRESHOLD = 100

export function pickActiveHeadingIndex(
  tops: readonly number[],
  options: { threshold?: number; atBottom?: boolean } = {},
): number {
  if (tops.length === 0) return -1

  if (options.atBottom === true) {
    for (let index = tops.length - 1; index >= 0; index -= 1) {
      const top = tops[index]
      if (top !== undefined && Number.isFinite(top)) return index
    }
    return -1
  }

  const threshold = options.threshold ?? TOC_ACTIVE_THRESHOLD
  let active = 0
  for (let index = 0; index < tops.length; index += 1) {
    const top = tops[index]
    if (top === undefined || Number.isNaN(top)) continue
    if (top <= threshold) active = index
    else break
  }
  return active
}
