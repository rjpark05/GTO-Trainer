import { RANKS, SUITS, rankOf, suitOf, type Card as CardId } from '@/engine/cards';

const SYMBOL: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };

/** Inline card text like "K♠", red for hearts and diamonds. */
export function CardText({ card }: { card: CardId }) {
  const s = SUITS[suitOf(card)];
  return (
    <span class={`cardtxt suit-${s}`}>
      {RANKS[rankOf(card)]}
      {SYMBOL[s]}
    </span>
  );
}

/** A face-up playing card, or a card back when `card` is null. */
export function PlayingCard({ card, small }: { card: CardId | null; small?: boolean }) {
  if (card === null) return <span class={`pcard back${small ? ' small' : ''}`} aria-label="hidden card" />;
  const s = SUITS[suitOf(card)];
  return (
    <span class={`pcard suit-${s}${small ? ' small' : ''}`} aria-label={`${RANKS[rankOf(card)]}${s}`}>
      <span class="r">{RANKS[rankOf(card)]}</span>
      <span class="s">{SYMBOL[s]}</span>
    </span>
  );
}
