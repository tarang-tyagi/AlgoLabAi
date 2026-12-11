import { TONE_CLASS, formatPercent, toneOf } from '../../utils/format';

/** Signed percentage with colour as a secondary cue. The sign and value carry the meaning. */
export function Pct({ value }: { value: number | null | undefined }) {
  return <span className={`num ${TONE_CLASS[toneOf(value)]}`}>{formatPercent(value)}</span>;
}
