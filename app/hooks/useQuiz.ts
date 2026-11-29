// src/hooks/useQuiz.ts
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Card, QuizAnswerInput, QuizMode } from '../types';
import { buildQuizChoices } from '../lib/studyGame';

export function useQuiz(
  cards: Card[],
  testTimer: string,
  speak: (text: string) => void,
  onAnswer: (answer: QuizAnswerInput) => void,
) {
  const [quizMode, setQuizMode] = useState<QuizMode>('choice4');
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizWrongCardIds, setQuizWrongCardIds] = useState<number[]>([]);
  const [quizOptions, setQuizOptions] = useState<string[]>([]);
  const [quizSelected, setQuizSelected] = useState<string | null>(null);

  const [typingAnswer, setTypingAnswer] = useState('');
  const [isTypingCorrect, setIsTypingCorrect] = useState<boolean | null>(null);

  const [booleanCurrentDisplay, setBooleanCurrentDisplay] = useState<{ text: string; isCorrectOption: boolean }>({
    text: '',
    isCorrectOption: true,
  });
  const [booleanSelected, setBooleanSelected] = useState<'yes' | 'no' | null>(null);

  const [timeLeft, setTimeLeft] = useState<number>(0);
  const timerRef = useRef<number | null>(null);
  const advanceTimeoutRef = useRef<number | null>(null);

  const setupQuestion = useCallback((index: number) => {
    if (!cards || cards.length < 4 || index >= cards.length) return;
    const currentCard = cards[index];

    const options = buildQuizChoices(cards.map((card) => card.back), currentCard.back);
    setQuizOptions(options);

    const wrongAnswers = Array.from(new Set(cards.map((card) => card.back)))
      .filter((answer) => answer !== currentCard.back);
    const isCorrectOption = wrongAnswers.length === 0 || Math.random() > 0.5;
    if (isCorrectOption) {
      setBooleanCurrentDisplay({ text: currentCard.back, isCorrectOption: true });
    } else {
      const dummyText = wrongAnswers[Math.floor(Math.random() * wrongAnswers.length)];
      setBooleanCurrentDisplay({ text: dummyText, isCorrectOption: false });
    }
  }, [cards]);

  const moveNext = useCallback(() => {
    setQuizSelected(null);
    setTypingAnswer('');
    setIsTypingCorrect(null);
    setBooleanSelected(null);
    const next = quizIndex + 1;
    if (next < cards.length) setupQuestion(next);
    setQuizIndex(next);
  }, [cards.length, quizIndex, setupQuestion]);

  const clearAdvanceTimeout = useCallback(() => {
    if (advanceTimeoutRef.current !== null) {
      window.clearTimeout(advanceTimeoutRef.current);
      advanceTimeoutRef.current = null;
    }
  }, []);

  const scheduleMoveNext = useCallback((delay: number) => {
    clearAdvanceTimeout();
    advanceTimeoutRef.current = window.setTimeout(() => {
      advanceTimeoutRef.current = null;
      moveNext();
    }, delay);
  }, [clearAdvanceTimeout, moveNext]);

  const startQuiz = useCallback(() => {
    clearAdvanceTimeout();
    setQuizIndex(0);
    setQuizScore(0);
    setQuizWrongCardIds([]);
    setQuizSelected(null);
    setTypingAnswer('');
    setIsTypingCorrect(null);
    setBooleanSelected(null);
    setupQuestion(0);
  }, [clearAdvanceTimeout, setupQuestion]);

  const handleTimeOut = useCallback(() => {
    speak('Time out');
    const card = cards[quizIndex];
    if (!card) return;

    if (quizMode === 'choice4') {
      setQuizSelected('__TIMEOUT__');
      setQuizWrongCardIds((prev) => prev.includes(card.id) ? prev : [...prev, card.id]);
      onAnswer({ cardId: card.id, front: card.front, back: card.back, category: card.category, mode: quizMode, question: card.front, userAnswer: '時間切れ', correctAnswer: card.back, isCorrect: false });
      scheduleMoveNext(1500);
    } else if (quizMode === 'typing') {
      setIsTypingCorrect(false);
      setQuizWrongCardIds((prev) => prev.includes(card.id) ? prev : [...prev, card.id]);
      onAnswer({ cardId: card.id, front: card.front, back: card.back, category: card.category, mode: quizMode, question: card.back, userAnswer: '時間切れ', correctAnswer: card.front, isCorrect: false });
      scheduleMoveNext(1500);
    } else if (quizMode === 'boolean') {
      setBooleanSelected(booleanCurrentDisplay.isCorrectOption ? 'no' : 'yes');
      setQuizWrongCardIds((prev) => prev.includes(card.id) ? prev : [...prev, card.id]);
      onAnswer({ cardId: card.id, front: card.front, back: card.back, category: card.category, mode: quizMode, question: `${card.front} = ${booleanCurrentDisplay.text}`, userAnswer: '時間切れ', correctAnswer: booleanCurrentDisplay.isCorrectOption ? '真' : '偽', isCorrect: false });
      scheduleMoveNext(1500);
    }
  }, [booleanCurrentDisplay.isCorrectOption, booleanCurrentDisplay.text, cards, onAnswer, quizIndex, quizMode, scheduleMoveNext, speak]);

  useEffect(() => () => {
    if (advanceTimeoutRef.current !== null) window.clearTimeout(advanceTimeoutRef.current);
  }, []);

  useEffect(() => {
    if (quizIndex >= cards.length || quizSelected !== null || isTypingCorrect !== null || booleanSelected !== null) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    if (testTimer === 'none') {
      return;
    }

    const seconds = Number.parseInt(testTimer, 10) || 10;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTimeLeft(seconds);

    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
    }

    timerRef.current = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          handleTimeOut();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [booleanSelected, cards.length, handleTimeOut, isTypingCorrect, quizIndex, quizSelected, testTimer]);

  const handleChoice4Answer = (option: string) => {
    if (quizSelected) return;
    setQuizSelected(option);
    const card = cards[quizIndex];
    const isCorrect = option === card.back;
    onAnswer({ cardId: card.id, front: card.front, back: card.back, category: card.category, mode: quizMode, question: card.front, userAnswer: option, correctAnswer: card.back, isCorrect });
    if (isCorrect) {
      setQuizScore((prev) => prev + 1);
      speak('Correct');
    } else {
      setQuizWrongCardIds((prev) => prev.includes(card.id) ? prev : [...prev, card.id]);
      speak('Wrong');
    }
    scheduleMoveNext(1500);
  };

  const handleTypingSubmit = (answer: string) => {
    if (isTypingCorrect !== null) return;
    const cleanUserAnswer = answer.trim().toLowerCase();
    const card = cards[quizIndex];
    const cleanCorrectAnswer = card.front.trim().toLowerCase();

    const isCorrect = cleanUserAnswer === cleanCorrectAnswer;
    setIsTypingCorrect(isCorrect);
    onAnswer({ cardId: card.id, front: card.front, back: card.back, category: card.category, mode: quizMode, question: card.back, userAnswer: answer.trim(), correctAnswer: card.front, isCorrect });

    if (isCorrect) {
      setQuizScore((prev) => prev + 1);
      speak('Excellent');
    } else {
      setQuizWrongCardIds((prev) => prev.includes(card.id) ? prev : [...prev, card.id]);
      speak('Wrong');
    }

    scheduleMoveNext(1800);
  };

  const handleBooleanAnswer = (userChoice: 'yes' | 'no') => {
    if (booleanSelected) return;
    setBooleanSelected(userChoice);

    const isCorrectOption = booleanCurrentDisplay.isCorrectOption;
    const isUserCorrect = (userChoice === 'yes' && isCorrectOption) || (userChoice === 'no' && !isCorrectOption);
    const card = cards[quizIndex];
    onAnswer({ cardId: card.id, front: card.front, back: card.back, category: card.category, mode: quizMode, question: `${card.front} = ${booleanCurrentDisplay.text}`, userAnswer: userChoice === 'yes' ? '真' : '偽', correctAnswer: isCorrectOption ? '真' : '偽', isCorrect: isUserCorrect });

    if (isUserCorrect) {
      setQuizScore((prev) => prev + 1);
      speak('Correct');
    } else {
      setQuizWrongCardIds((prev) => prev.includes(card.id) ? prev : [...prev, card.id]);
      speak('Wrong');
    }

    scheduleMoveNext(1500);
  };

  return {
    quizMode,
    setQuizMode,
    quizIndex,
    quizScore,
    quizWrongCardIds,
    quizOptions,
    quizSelected,
    typingAnswer,
    setTypingAnswer,
    isTypingCorrect,
    booleanCurrentDisplay,
    booleanSelected,
    timeLeft,
    startQuiz,
    handleChoice4Answer,
    handleTypingSubmit,
    handleBooleanAnswer,
  };
}