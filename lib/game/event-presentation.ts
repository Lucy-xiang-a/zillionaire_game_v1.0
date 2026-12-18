export type EventCardPhase = "fan" | "lift" | "flip" | "shown";

/**
 * The unselected fan remains visible while the picked card lifts. Once the
 * selected back has settled and starts to flip, only that card remains in the
 * DOM so its translucent/back faces cannot show through the final card.
 */
export function eventFanIndexes(
  phase: EventCardPhase,
  picked: number | null,
  count: number,
): number[] {
  const indexes = Array.from({ length: count }, (_, index) => index);
  if (picked === null || phase === "fan" || phase === "lift") return indexes;
  return indexWithin(picked, count) ? [picked] : [];
}

export function eventFanCardOpacity(
  phase: EventCardPhase,
  picked: number | null,
  index: number,
): number {
  if (picked === null || phase === "fan") return 1;
  if (index === picked) return 1;
  return phase === "lift" ? 0.16 : 0;
}

function indexWithin(index: number, count: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < count;
}
