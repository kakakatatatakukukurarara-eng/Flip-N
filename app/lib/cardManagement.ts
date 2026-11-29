type CardIdentity = {
  id: number;
  front: string;
  back: string;
};

type CardValue = {
  front: string;
  back: string;
};

export function normalizeCardText(value: string) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function findDuplicateCardValues<T extends CardValue>(cards: T[]) {
  const seen = new Set<string>();
  return cards.filter((card) => {
    const key = `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function findDuplicateCardIds(cards: CardIdentity[]) {
  const seen = new Set<string>();
  const duplicateIds = new Set<number>();

  for (const card of cards) {
    const key = `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`;
    if (seen.has(key)) duplicateIds.add(card.id);
    else seen.add(key);
  }

  return duplicateIds;
}
