export type OfflineMutation =
  | { id: string; type: 'card.insert'; payload: Record<string, unknown>; createdAt: string }
  | { id: string; type: 'card.update'; cardId: number; payload: Record<string, unknown>; createdAt: string }
  | { id: string; type: 'card.delete'; cardId: number; createdAt: string };

const QUEUE_KEY = 'flipn_offline_mutations';

export function readOfflineMutations(): OfflineMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    const value = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]') as unknown;
    return Array.isArray(value) ? value as OfflineMutation[] : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineMutation(mutation: OfflineMutation) {
  if (typeof window === 'undefined') return;
  const queue = readOfflineMutations();
  localStorage.setItem(QUEUE_KEY, JSON.stringify([...queue, mutation]));
  window.dispatchEvent(new Event('flipn-offline-queue-updated'));
}

export function clearOfflineMutation(id: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(QUEUE_KEY, JSON.stringify(readOfflineMutations().filter((mutation) => mutation.id !== id)));
  window.dispatchEvent(new Event('flipn-offline-queue-updated'));
}
