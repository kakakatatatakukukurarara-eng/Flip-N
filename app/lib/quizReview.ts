import type { QuizAttempt } from '../types';

export const QUIZ_REVIEW_INTERVALS_DAYS = [1, 3, 7] as const;

export interface ScheduledQuizReview {
  cardId: number;
  front: string;
  category: string;
  consecutiveWrongAnswers: number;
  dueAt: string;
}

export interface AdaptiveStudyCard {
  id: number;
  interval?: number;
  repetition?: number;
  next_review_at?: string | null;
}

export interface AdaptiveStudyPlan<T extends AdaptiveStudyCard> {
  cards: T[];
  cardIds: number[];
  dueCardIds: number[];
  dueSrsCount: number;
  dueQuizCount: number;
  scheduledQuizCount: number;
  target: number;
}

export interface WeakCategorySummary {
  category: string;
  total: number;
  wrong: number;
  wrongRate: number;
}

export function getWeakCategories(
  cards: AdaptiveStudyCard[],
  attempts: QuizAttempt[],
  limit = 5,
): WeakCategorySummary[] {
  const allowedCardIds = new Set(cards.map((card) => card.id));
  const categoryByCardId = new Map(cards.map((card) => [card.id, 'category' in card
    ? String((card as AdaptiveStudyCard & { category?: string }).category || 'General')
    : 'General']));
  const stats = new Map<string, { total: number; wrong: number }>();

  for (const attempt of attempts) {
    if (!allowedCardIds.has(attempt.cardId)) continue;
    const category = categoryByCardId.get(attempt.cardId)
      || attempt.category?.trim()
      || 'General';
    const current = stats.get(category) ?? { total: 0, wrong: 0 };
    current.total += 1;
    if (!attempt.isCorrect) current.wrong += 1;
    stats.set(category, current);
  }

  return Array.from(stats, ([category, values]) => ({
    category,
    ...values,
    wrongRate: values.total > 0 ? Math.round((values.wrong / values.total) * 100) : 0,
  }))
    .filter((stats) => stats.wrong > 0)
    .sort((left, right) => (
      right.wrongRate - left.wrongRate ||
      right.wrong - left.wrong ||
      left.category.localeCompare(right.category)
    ))
    .slice(0, Math.max(0, limit));
}

export function buildWeakCategoryStudyPlan<T extends AdaptiveStudyCard & { category?: string }>(
  cards: T[],
  attempts: QuizAttempt[],
  category: string,
  dailyGoal: number,
): T[] {
  const target = Math.max(1, Math.min(20, Number.isFinite(dailyGoal) && dailyGoal > 0 ? Math.round(dailyGoal) : 10));
  const wrongCounts = new Map<number, number>();

  for (const attempt of attempts) {
    if (!attempt.isCorrect) {
      wrongCounts.set(attempt.cardId, (wrongCounts.get(attempt.cardId) ?? 0) + 1);
    }
  }

  return cards
    .filter((card) => (card.category?.trim() || 'General') === category)
    .sort((left, right) => (
      (wrongCounts.get(right.id) ?? 0) - (wrongCounts.get(left.id) ?? 0) ||
      (left.interval ?? 1) - (right.interval ?? 1) ||
      (left.repetition ?? 0) - (right.repetition ?? 0) ||
      left.id - right.id
    ))
    .slice(0, target);
}

export function getQuizReviewSchedule(
  attempts: QuizAttempt[],
  cardIds: number[],
): ScheduledQuizReview[] {
  const allowedCardIds = new Set(cardIds);
  const chronologicalAttempts = attempts
    .map((attempt, index) => ({ attempt, index, answeredAt: Date.parse(attempt.answeredAt) }))
    .filter(({ attempt, answeredAt }) => (
      Number.isSafeInteger(attempt.cardId) &&
      allowedCardIds.has(attempt.cardId) &&
      Number.isFinite(answeredAt)
    ))
    .sort((left, right) => left.answeredAt - right.answeredAt || right.index - left.index);
  const schedule = new Map<number, ScheduledQuizReview>();

  for (const { attempt, answeredAt } of chronologicalAttempts) {
    if (attempt.isCorrect) {
      schedule.delete(attempt.cardId);
      continue;
    }

    const consecutiveWrongAnswers = (schedule.get(attempt.cardId)?.consecutiveWrongAnswers ?? 0) + 1;
    const intervalIndex = Math.min(consecutiveWrongAnswers - 1, QUIZ_REVIEW_INTERVALS_DAYS.length - 1);
    const dueAt = new Date(answeredAt + QUIZ_REVIEW_INTERVALS_DAYS[intervalIndex] * 24 * 60 * 60 * 1000);

    schedule.set(attempt.cardId, {
      cardId: attempt.cardId,
      front: attempt.front,
      category: attempt.category || 'General',
      consecutiveWrongAnswers,
      dueAt: dueAt.toISOString(),
    });
  }

  return Array.from(schedule.values()).sort((left, right) => left.dueAt.localeCompare(right.dueAt));
}

export function buildAdaptiveStudyPlan<T extends AdaptiveStudyCard>(
  cards: T[],
  attempts: QuizAttempt[],
  dailyGoal: number,
  now = Date.now(),
): AdaptiveStudyPlan<T> {
  const target = Math.max(1, Math.min(20, Number.isFinite(dailyGoal) && dailyGoal > 0 ? Math.round(dailyGoal) : 10));
  const cardIds = new Set(cards.map((card) => card.id));
  const quizSchedule = getQuizReviewSchedule(attempts, Array.from(cardIds));
  const scheduledById = new Map(quizSchedule.map((review) => [review.cardId, review]));
  const dueQuizIds = new Set(
    quizSchedule
      .filter((review) => Date.parse(review.dueAt) <= now)
      .map((review) => review.cardId),
  );
  const dueCards = cards.filter((card) => {
    if (!card.next_review_at) return true;
    const nextReviewAt = Date.parse(card.next_review_at);
    return Number.isFinite(nextReviewAt) && nextReviewAt <= now;
  });
  const dueSrsIds = new Set(dueCards.map((card) => card.id));
  const dueCandidates = cards
    .filter((card) => dueSrsIds.has(card.id) || dueQuizIds.has(card.id))
    .sort((left, right) => {
      const leftReview = scheduledById.get(left.id);
      const rightReview = scheduledById.get(right.id);
      const leftSrsDueAt = left.next_review_at ? Date.parse(left.next_review_at) : now;
      const rightSrsDueAt = right.next_review_at ? Date.parse(right.next_review_at) : now;
      const leftSrsOverdue = Number.isFinite(leftSrsDueAt) ? Math.max(0, now - leftSrsDueAt) : 0;
      const rightSrsOverdue = Number.isFinite(rightSrsDueAt) ? Math.max(0, now - rightSrsDueAt) : 0;
      const leftQuizOverdue = leftReview ? Math.max(0, now - Date.parse(leftReview.dueAt)) : 0;
      const rightQuizOverdue = rightReview ? Math.max(0, now - Date.parse(rightReview.dueAt)) : 0;
      const leftOverdue = Math.max(leftSrsOverdue, leftQuizOverdue);
      const rightOverdue = Math.max(rightSrsOverdue, rightQuizOverdue);

      return rightOverdue - leftOverdue ||
        (rightReview?.consecutiveWrongAnswers ?? 0) - (leftReview?.consecutiveWrongAnswers ?? 0) ||
        (left.interval ?? 1) - (right.interval ?? 1) ||
        (left.repetition ?? 0) - (right.repetition ?? 0) ||
        left.id - right.id;
    });

  const selectedCards = dueCandidates.slice(0, target);
  const selectedIds = new Set(selectedCards.map((card) => card.id));
  const newCards = cards
    .filter((card) => !selectedIds.has(card.id) && !scheduledById.has(card.id))
    .sort((left, right) => (
      (left.interval ?? 1) - (right.interval ?? 1) ||
      (left.repetition ?? 0) - (right.repetition ?? 0) ||
      left.id - right.id
    ));
  selectedCards.push(...newCards.slice(0, Math.max(0, target - selectedCards.length)));

  return {
    cards: selectedCards,
    cardIds: selectedCards.map((card) => card.id),
    dueCardIds: dueCandidates.map((card) => card.id),
    dueSrsCount: dueSrsIds.size,
    dueQuizCount: dueQuizIds.size,
    scheduledQuizCount: quizSchedule.length,
    target,
  };
}