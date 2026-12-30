// Pure rules for which entry in the changelog version index carries aria-current.
// Exports: defaultActiveId(hash, upcomingIds, publishedIds), nextActiveId(current, intersectingPublishedIds, pinnedUpcoming, upcomingIds).

/**
 * The entry marked when the page opens: the hash target when it names a known upcoming or published section, otherwise the
 * newest published version (Latest) even when upcoming entries appear first in the list.
 */
export function defaultActiveId(
  hash: string,
  upcomingIds: readonly string[],
  publishedIds: readonly string[],
): string | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (raw && (upcomingIds.includes(raw) || publishedIds.includes(raw))) return raw;
  return publishedIds[0] ?? null;
}

/**
 * The entry marked when the IntersectionObserver reports published versions in view. Upcoming entries are never passed here:
 * they are marked only by defaultActiveId (when opened with their hash) or by clicking them. While an upcoming selection is
 * pinned (before the reader scrolls on to the published versions), programmatic scrolling does not overwrite its mark.
 */
export function nextActiveId(
  current: string | null,
  intersectingPublishedIds: readonly string[],
  pinnedUpcoming: boolean,
  upcomingIds: readonly string[],
): string | null {
  if (pinnedUpcoming && current !== null && upcomingIds.includes(current)) return current;
  return intersectingPublishedIds[0] ?? current;
}
