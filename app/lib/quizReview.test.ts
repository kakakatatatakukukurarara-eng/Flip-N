import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdaptiveStudyPlan, buildWeakCategoryStudyPlan, getWeakCategories } from './quizReview.ts';
import type { QuizAttempt } from '../types.ts';

const now = Date.parse('2026-11-26T12:00:00.000Z');

function attempt(cardId: number, isCorrect: boolean, answeredAt: string): QuizAttempt {
  return {
    id: `${cardId}-${answeredAt}`,
    cardId,
    front: `card ${cardId}`,
    back: `answer ${cardId}`,
    category: 'test',
    mode: 'choice4',
    question: `question ${cardId}`,
    userAnswer: isCorrect ? `answer ${cardId}` : 'wrong',
    correctAnswer: `answer ${cardId}`,
    isCorrect,
    answeredAt,
  };
}

test('adaptive plan merges due cards and quiz mistakes without duplicates', () => {
  const cards = [
    { id: 1, interval: 3, repetition: 2, next_review_at: '2026-11-25T12:00:00.000Z' },
    { id: 2, interval: 8, repetition: 4, next_review_at: '2026-11-30T12:00:00.000Z' },
    { id: 3, interval: 9, repetition: 5, next_review_at: '2026-11-30T12:00:00.000Z' },
    { id: 4, interval: 1, repetition: 0, next_review_at: '2026-11-30T12:00:00.000Z' },
    { id: 5, interval: 4, repetition: 1, next_review_at: '2026-11-30T12:00:00.000Z' },
  ];
  const attempts = [
    attempt(2, false, '2026-11-25T12:00:00.000Z'),
    attempt(3, false, '2026-11-26T12:01:00.000Z'),
  ];

  const plan = buildAdaptiveStudyPlan(cards, attempts, 3, now);

  assert.deepEqual(plan.cardIds, [1, 2, 4]);
  assert.deepEqual(plan.dueCardIds, [1, 2]);
  assert.equal(plan.dueSrsCount, 1);
  assert.equal(plan.dueQuizCount, 1);
  assert.equal(plan.scheduledQuizCount, 2);
});

test('adaptive plan prioritizes the most overdue cards and caps the daily goal', () => {
  const cards = [
    { id: 1, next_review_at: '2026-11-25T12:00:00.000Z' },
    { id: 2, next_review_at: '2026-11-20T12:00:00.000Z' },
    { id: 3, next_review_at: '2026-11-15T12:00:00.000Z' },
  ];

  const plan = buildAdaptiveStudyPlan(cards, [], 100, now);

  assert.equal(plan.target, 20);
  assert.deepEqual(plan.cardIds, [3, 2, 1]);
});

test('adaptive plan does not pull future quiz reviews into the queue', () => {
  const cards = [
    { id: 1, interval: 8, repetition: 4, next_review_at: '2026-11-30T12:00:00.000Z' },
    { id: 2, interval: 1, repetition: 0, next_review_at: '2026-11-30T12:00:00.000Z' },
  ];

  const plan = buildAdaptiveStudyPlan(
    cards,
    [attempt(1, false, '2026-11-26T12:01:00.000Z')],
    10,
    now,
  );

  assert.deepEqual(plan.cardIds, [2]);
});

test('weak categories are ranked by wrong answer rate', () => {
  const cards = [
    { id: 1, category: '動詞' },
    { id: 2, category: '動詞' },
    { id: 3, category: '名詞' },
  ];
  const attempts = [
    attempt(1, false, '2026-11-25T12:00:00.000Z'),
    attempt(2, false, '2026-11-26T12:00:00.000Z'),
    attempt(3, true, '2026-11-26T12:01:00.000Z'),
  ];

  assert.deepEqual(getWeakCategories(cards, attempts), [
    { category: '動詞', total: 2, wrong: 2, wrongRate: 100 },
  ]);
});

test('weak category plan prioritizes wrong cards and caps the goal', () => {
  const cards = [
    { id: 1, category: '動詞', interval: 1, repetition: 0 },
    { id: 2, category: '動詞', interval: 5, repetition: 3 },
    { id: 3, category: '名詞', interval: 1, repetition: 0 },
  ];
  const attempts = [
    attempt(2, false, '2026-11-25T12:00:00.000Z'),
  ];

  assert.deepEqual(
    buildWeakCategoryStudyPlan(cards, attempts, '動詞', 1).map((card) => card.id),
    [2],
  );
});
