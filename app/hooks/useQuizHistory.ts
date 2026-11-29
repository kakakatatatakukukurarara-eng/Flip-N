import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { QuizAnswerInput, QuizAttempt, SupabaseClientMinimal } from '../types';

const MAX_QUIZ_ATTEMPTS = 100;
export type QuizHistorySyncStatus = 'local' | 'syncing' | 'synced' | 'error';

type QuizAttemptRow = {
  id: string;
  user_id: string;
  card_id: number;
  front: string;
  back: string;
  category: string;
  mode: QuizAnswerInput['mode'];
  question: string;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  answered_at: string;
};

function getStorageKey(userId: string | null) {
  return `flipn_quiz_history_${userId || 'guest'}`;
}

function isMissingQuizAttemptsTable(error: unknown) {
  if (error === null || typeof error !== 'object') return false;
  const record = error as Record<string, unknown>;
  const code = typeof record.code === 'string' ? record.code : '';
  const message = typeof record.message === 'string' ? record.message : '';
  return code === 'PGRST205' ||
    code === '42P01' ||
    (message.includes('Could not find the table') && message.includes('quiz_attempts'));
}

function isQuizAttempt(value: unknown): value is QuizAttempt {
  if (value === null || typeof value !== 'object') return false;
  const attempt = value as Record<string, unknown>;
  return (
    typeof attempt.id === 'string' &&
    Number.isSafeInteger(attempt.cardId) &&
    typeof attempt.answeredAt === 'string' &&
    Number.isFinite(Date.parse(attempt.answeredAt)) &&
    typeof attempt.front === 'string' &&
    typeof attempt.back === 'string' &&
    typeof attempt.category === 'string' &&
    (attempt.mode === 'choice4' || attempt.mode === 'typing' || attempt.mode === 'boolean') &&
    typeof attempt.question === 'string' &&
    typeof attempt.userAnswer === 'string' &&
    typeof attempt.correctAnswer === 'string' &&
    typeof attempt.isCorrect === 'boolean'
  );
}

function readAttempts(storageKey: string): QuizAttempt[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isQuizAttempt).slice(0, MAX_QUIZ_ATTEMPTS);
  } catch {
    return [];
  }
}

function readRemoteAttempts(value: unknown): QuizAttempt[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((row): QuizAttempt[] => {
    if (row === null || typeof row !== 'object') return [];
    const record = row as Record<string, unknown>;
    const attempt = {
      id: record.id,
      cardId: record.card_id,
      front: record.front,
      back: record.back,
      category: record.category,
      mode: record.mode,
      question: record.question,
      userAnswer: record.user_answer,
      correctAnswer: record.correct_answer,
      isCorrect: record.is_correct,
      answeredAt: record.answered_at,
    };
    return isQuizAttempt(attempt) ? [attempt] : [];
  });
}

function toRemoteRow(userId: string, attempt: QuizAttempt): QuizAttemptRow {
  return {
    user_id: userId,
    id: attempt.id,
    card_id: attempt.cardId,
    front: attempt.front,
    back: attempt.back,
    category: attempt.category,
    mode: attempt.mode,
    question: attempt.question,
    user_answer: attempt.userAnswer,
    correct_answer: attempt.correctAnswer,
    is_correct: attempt.isCorrect,
    answered_at: attempt.answeredAt,
  };
}

function storeAttempts(storageKey: string, attempts: QuizAttempt[]) {
  window.localStorage.setItem(storageKey, JSON.stringify(attempts));
  window.dispatchEvent(new Event('flipn-quiz-history-updated'));
}

function subscribeToQuizHistory(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener('flipn-quiz-history-updated', listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener('flipn-quiz-history-updated', listener);
  };
}

export function useQuizHistory(userId: string | null, supabase: SupabaseClientMinimal) {
  const storageKey = getStorageKey(userId);
  const [syncState, setSyncState] = useState<{ userId: string | null; status: QuizHistorySyncStatus }>({
    userId,
    status: userId ? 'syncing' : 'local',
  });
  const syncingUserRef = useRef<string | null>(null);
  const missingTableUserRef = useRef<string | null>(null);
  const currentUserIdRef = useRef(userId);
  const syncStatus = syncState.userId === userId ? syncState.status : userId ? 'syncing' : 'local';
  const storedValue = useSyncExternalStore(
    subscribeToQuizHistory,
    () => {
      try {
        return window.localStorage.getItem(storageKey) || '[]';
      } catch {
        return '[]';
      }
    },
    () => '[]',
  );

  let attempts: QuizAttempt[] = [];
  try {
    const parsed: unknown = JSON.parse(storedValue);
    if (Array.isArray(parsed)) attempts = parsed as QuizAttempt[];
  } catch {
    attempts = [];
  }

  const syncAttempts = useCallback(async () => {
    if (!userId || syncingUserRef.current === userId || missingTableUserRef.current === userId) return;
    syncingUserRef.current = userId;

    try {
      const { data, error } = await supabase
        .from('quiz_attempts')
        .select('id, card_id, front, back, category, mode, question, user_answer, correct_answer, is_correct, answered_at')
        .eq('user_id', userId)
        .order('answered_at', { ascending: false })
        .limit(MAX_QUIZ_ATTEMPTS);
      if (error) throw error;

      const localAttempts = readAttempts(storageKey);
      const remoteAttempts = readRemoteAttempts(data);
      const remoteIds = new Set(remoteAttempts.map((attempt) => attempt.id));
      const mergedById = new Map<string, QuizAttempt>();
      for (const attempt of remoteAttempts) mergedById.set(attempt.id, attempt);
      for (const attempt of localAttempts) mergedById.set(attempt.id, attempt);

      const mergedAttempts = Array.from(mergedById.values())
        .sort((left, right) => Date.parse(right.answeredAt) - Date.parse(left.answeredAt))
        .slice(0, MAX_QUIZ_ATTEMPTS);
      const missingRemoteAttempts = mergedAttempts.filter((attempt) => !remoteIds.has(attempt.id));

      if (missingRemoteAttempts.length > 0) {
        const { error: insertError } = await supabase
          .from('quiz_attempts')
          .upsert(missingRemoteAttempts.map((attempt) => toRemoteRow(userId, attempt)), {
            onConflict: 'user_id,id',
            ignoreDuplicates: true,
          });
        if (insertError) throw insertError;
      }

      storeAttempts(storageKey, mergedAttempts);
      if (currentUserIdRef.current === userId) setSyncState({ userId, status: 'synced' });
    } catch (error) {
      if (isMissingQuizAttemptsTable(error)) {
        missingTableUserRef.current = userId;
        if (currentUserIdRef.current === userId) setSyncState({ userId, status: 'local' });
      } else {
        console.error('Failed to sync quiz history:', error);
        if (currentUserIdRef.current === userId) setSyncState({ userId, status: 'error' });
      }
    } finally {
      if (syncingUserRef.current === userId) syncingUserRef.current = null;
    }
  }, [storageKey, supabase, userId]);

  useEffect(() => {
    currentUserIdRef.current = userId;
    if (!userId) return;

    const sync = () => { void syncAttempts(); };
    sync();
    window.addEventListener('focus', sync);
    window.addEventListener('online', sync);
    return () => {
      window.removeEventListener('focus', sync);
      window.removeEventListener('online', sync);
    };
  }, [syncAttempts, userId]);

  const recordAttempt = useCallback((input: QuizAnswerInput) => {
    const attempt: QuizAttempt = {
      ...input,
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      answeredAt: new Date().toISOString(),
    };

    try {
      const currentAttempts = readAttempts(storageKey);
      storeAttempts(storageKey, [attempt, ...currentAttempts].slice(0, MAX_QUIZ_ATTEMPTS));
    } catch (error) {
      console.error('Failed to save quiz history:', error);
    }
    if (!userId) return;

    setSyncState({ userId, status: 'syncing' });
    if (missingTableUserRef.current === userId) {
      setSyncState({ userId, status: 'local' });
      return;
    }
    void supabase
      .from('quiz_attempts')
      .upsert(toRemoteRow(userId, attempt), { onConflict: 'user_id,id', ignoreDuplicates: true })
      .then((result: { error: { code?: string; message: string } | null }) => {
        const { error } = result;
        if (currentUserIdRef.current !== userId) return;
        if (isMissingQuizAttemptsTable(error)) {
          missingTableUserRef.current = userId;
          setSyncState({ userId, status: 'local' });
        } else {
          setSyncState({ userId, status: error ? 'error' : 'synced' });
          if (error) console.error('Failed to upload quiz attempt:', error);
        }
      })
      .catch((error: unknown) => {
        if (currentUserIdRef.current !== userId) return;
        if (isMissingQuizAttemptsTable(error)) {
          missingTableUserRef.current = userId;
          setSyncState({ userId, status: 'local' });
        } else {
          setSyncState({ userId, status: 'error' });
          console.error('Failed to upload quiz attempt:', error);
        }
      });
  }, [storageKey, supabase, userId]);

  return { attempts, recordAttempt, syncStatus };
}