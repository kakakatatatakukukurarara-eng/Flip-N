export interface StudyStats {
  streak: number;
  dailyMissions: {
    studyCount: number;
    testCompleted: boolean;
    speakCompleted: boolean;
  };
}

export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDateDifferenceInDays(fromDate: string, toDate: string) {
  const parseDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

    const [year, month, day] = value.split('-').map(Number);
    const timestamp = Date.UTC(year, month - 1, day);
    return new Date(timestamp).toISOString().slice(0, 10) === value ? timestamp : null;
  };

  const fromTimestamp = parseDate(fromDate);
  const toTimestamp = parseDate(toDate);
  if (fromTimestamp === null || toTimestamp === null) return Number.NaN;

  return (toTimestamp - fromTimestamp) / 86400000;
}

export function calculateStudyStreak(streak: number, lastStudyDate: string, today: string) {
  const daysSinceLastStudy = getDateDifferenceInDays(lastStudyDate, today);

  if (daysSinceLastStudy === 0) return Math.max(streak, 1);
  if (daysSinceLastStudy === 1) return streak + 1;
  return 1;
}

export function buildQuizChoices(answers: string[], correctAnswer: string, maxChoices = 4) {
  const distractors = Array.from(new Set(answers)).filter((answer) => answer !== correctAnswer);

  for (let index = distractors.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [distractors[index], distractors[randomIndex]] = [distractors[randomIndex], distractors[index]];
  }

  const choices = [correctAnswer, ...distractors.slice(0, Math.max(0, maxChoices - 1))];
  for (let index = choices.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [choices[index], choices[randomIndex]] = [choices[randomIndex], choices[index]];
  }

  return choices;
}

export function createInitialDailyMissions() {
  return {
    studyCount: 0,
    testCompleted: false,
    speakCompleted: false,
  };
}

export function incrementMissionProgress(
  dailyMissions: StudyStats['dailyMissions'],
  key: 'study' | 'test' | 'speak'
) {
  const updated = { ...dailyMissions };

  if (key === 'study') {
    updated.studyCount = Math.min(dailyMissions.studyCount + 1, 10);
  }
  if (key === 'test') {
    updated.testCompleted = true;
  }
  if (key === 'speak') {
    updated.speakCompleted = true;
  }

  return updated;
}

export function buildStudyLogsMap(logs: Record<string, number>) {
  return Object.entries(logs).reduce<Record<string, number>>((acc, [date, count]) => {
    acc[date] = count;
    return acc;
  }, {});
}

export interface StudyCardSummary {
  id: number;
  front: string;
  back: string;
  category: string;
}

export interface StudyAttemptSummary {
  cardId: number;
  isCorrect: boolean;
  answeredAt: string;
}

export interface WeakCardSummary {
  cardId: number;
  front: string;
  back: string;
  category: string;
  wrongCount: number;
  accuracy: number;
}

export function summarizeWeakCards(
  cards: StudyCardSummary[],
  attempts: StudyAttemptSummary[],
  limit = 5,
): WeakCardSummary[] {
  return cards
    .map((card) => {
      const cardAttempts = attempts.filter((attempt) => attempt.cardId === card.id);
      const wrongCount = cardAttempts.filter((attempt) => !attempt.isCorrect).length;
      const accuracy = cardAttempts.length === 0
        ? 0
        : Math.round((wrongCount / cardAttempts.length) * 100);

      return {
        cardId: card.id,
        front: card.front,
        back: card.back,
        category: card.category,
        wrongCount,
        accuracy,
      };
    })
    .sort((left, right) => (
      right.wrongCount - left.wrongCount ||
      left.accuracy - right.accuracy ||
      left.cardId - right.cardId
    ))
    .slice(0, Math.max(0, limit));
}

export function buildReviewPlanFromWrongAnswers(
  cards: StudyCardSummary[],
  attempts: StudyAttemptSummary[],
) {
  const wrongCounts = new Map<number, number>();

  for (const attempt of attempts) {
    if (!attempt.isCorrect) {
      wrongCounts.set(attempt.cardId, (wrongCounts.get(attempt.cardId) ?? 0) + 1);
    }
  }

  return [...cards]
    .sort((left, right) => (
      (wrongCounts.get(right.id) ?? 0) - (wrongCounts.get(left.id) ?? 0) ||
      left.id - right.id
    ))
    .map((card) => card.id);
}
