export interface IdleInfo { days: number | null; basis: 'saida' | 'entrada' | 'none' }
const DAY = 86_400_000;
/** Days since last 'saida'; if never sold, since last 'entrada' (flagged). */
export function idleDays(lastExit: string | null | undefined, lastEntry: string | null | undefined, now = Date.now()): IdleInfo {
  const ref = lastExit ?? lastEntry;
  if (!ref) return { days: null, basis: 'none' };
  return { days: Math.max(0, Math.floor((now - new Date(ref).getTime()) / DAY)), basis: lastExit ? 'saida' : 'entrada' };
}
