import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeWeakCards, buildReviewPlanFromWrongAnswers } from './studyGame.ts';

test('summarizeWeakCards aggregates wrong answers by card', () => {
  const cards = [
    { id: 1, front: 'apple', back: 'りんご', category: 'food' },
    { id: 2, front: 'banana', back: 'バナナ', category: 'food' },
    { id: 3, front: 'cat', back: '猫', category: 'animal' },
  ];

  const attempts: Array<{ cardId: number; isCorrect: boolean; answeredAt: string }> = [
    { cardId: 1, isCorrect: false, answeredAt: '2026-11-10T09:00:00.000Z' },
    { cardId: 1, isCorrect: false, answeredAt: '2026-11-10T10:00:00.000Z' },
    { cardId: 1, isCorrect: true, answeredAt: '2026-11-10T11:00:00.000Z' },
    { cardId: 2, isCorrect: true, answeredAt: '2026-11-10T12:00:00.000Z' },
    { cardId: 3, isCorrect: false, answeredAt: '2026-11-10T13:00:00.000Z' },
  ];

  const result = summarizeWeakCards(cards, attempts, 5);

  assert.equal(result[0].cardId, 1);
  assert.equal(result[0].wrongCount, 2);
  assert.equal(result[0].accuracy, 67);
  assert.equal(result[1].cardId, 3);
  assert.equal(result[2].cardId, 2);
});

test('buildReviewPlanFromWrongAnswers prioritizes most difficult cards', () => {
  const cards = [
    { id: 1, front: 'apple', back: 'りんご', category: 'food' },
    { id: 2, front: 'banana', back: 'バナナ', category: 'food' },
    { id: 3, front: 'cat', back: '猫', category: 'animal' },
  ];

  const attempts: Array<{ cardId: number; isCorrect: boolean; answeredAt: string }> = [
    { cardId: 1, isCorrect: false, answeredAt: '2026-11-10T09:00:00.000Z' },
    { cardId: 1, isCorrect: false, answeredAt: '2026-11-10T10:00:00.000Z' },
    { cardId: 3, isCorrect: false, answeredAt: '2026-11-10T11:00:00.000Z' },
    { cardId: 2, isCorrect: true, answeredAt: '2026-11-10T12:00:00.000Z' },
  ];

  assert.deepEqual(buildReviewPlanFromWrongAnswers(cards, attempts), [1, 3, 2]);
});
