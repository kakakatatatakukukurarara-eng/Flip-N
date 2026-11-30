"use client";

import confetti from 'canvas-confetti';
import React, { useState, useEffect, useRef, useMemo, useCallback, useEffectEvent } from 'react';
import { createClient } from '@supabase/supabase-js';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import { createWorker } from 'tesseract.js';
import SharePreviewModal from './SharePreviewModal';
import { useProfile } from './hooks/useProfile';
import ProfileModal from './components/ProfileModal';
import { useSettings } from './hooks/useSettings';
import SettingsModal from './components/SettingsModal';
import { useAuth } from './hooks/useAuth';
import AuthModal from './components/AuthModal';
import { useQuiz } from './hooks/useQuiz';
import { useQuizHistory } from './hooks/useQuizHistory';
import { useStudyProgress } from './hooks/useStudyProgress';
import { useDeckSharing } from './hooks/useDeckSharing';
import QuizContainer from './components/QuizContainer';
import StudyContainer from './components/StudyContainer';
import AppHeader from './components/AppHeader';
import HomeTabContent from './components/HomeTabContent';
import ManageTabContent from './components/ManageTabContent';
import SharedTabContent from './components/SharedTabContent';
import DashboardTabContent from './components/DashboardTabContent';
import CourseSelectorModal from './components/CourseSelectorModal';
import CardExplainModal, { type CardExplanation } from './components/CardExplainModal';
import { COURSE_PRESETS, PRESET_DECKS } from './data/presets';
import { parseCsvRows, stringifyCsvRows } from './lib/csv';
import { buildQuizChoices } from './lib/studyGame';
import { buildAdaptiveStudyPlan } from './lib/quizReview';
import { findDuplicateCardValues, normalizeCardText } from './lib/cardManagement';
import { clearOfflineMutation, enqueueOfflineMutation, readOfflineMutations } from './lib/offlineQueue';
import type { Deck } from './types';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseAnonKey);
const UNASSIGNED_DECK_VALUE = '__unassigned__';

async function getAIRequestHeaders() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw new Error('AI機能を使うにはログインが必要です。');

  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
  };
}

interface Card {
  id: number;
  front: string;
  back: string;
  example: string | null;
  category: string;
  interval: number;
  next_review_at: string;
  user_id?: string;
  efactor?: number;
  repetition?: number;
  is_public: boolean;
  deck_id?: string | null;
}

interface PreviewCard {
  front: string;
  back: string;
  example: string;
  category: string;
}

interface DeckProgress {
  deckId: string | null;
  title: string;
  total: number;
  mastered: number;
  due: number;
}

interface PageUser {
  id: string;
  displayName?: string;
}

interface StudySessionSnapshot {
  cardIds: number[];
  index: number;
  selectedCategory: string;
  searchQuery: string;
  updatedAt: string;
}

const STUDY_SESSION_STORAGE_KEY = 'flipn-study-session-v1';

function normalizeSpeechText(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

function calculatePronunciationScore(target: string, spoken: string) {
  const expected = normalizeSpeechText(target);
  const actual = normalizeSpeechText(spoken);
  if (!expected || !actual) return 0;
  if (expected === actual) return 100;

  const previous = Array.from({ length: actual.length + 1 }, (_, index) => index);
  for (let row = 1; row <= expected.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= actual.length; column += 1) {
      current[column] = Math.min(
        current[column - 1] + 1,
        previous[column] + 1,
        previous[column - 1] + (expected[row - 1] === actual[column - 1] ? 0 : 1),
      );
    }
    for (let column = 0; column <= actual.length; column += 1) previous[column] = current[column];
  }

  const distance = previous[actual.length];
  return Math.max(0, Math.round((1 - distance / Math.max(expected.length, actual.length)) * 100));
}

export default function UltimateStudyExperience() {
  const [user, setUser] = useState<PageUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  // 🎮 ミニクイズ用のState
  const [quickQuizCard, setQuickQuizCard] = useState<Card | null>(null); // 出題するカード
  const [quickQuizOptions, setQuickQuizOptions] = useState<string[]>([]); // 選択肢
  const [quickQuizStatus, setQuickQuizStatus] = useState<'idle' | 'correct' | 'wrong'>('idle'); // 判定ステータス
  const [selectedOption, setSelectedOption] = useState<string | null>(null); // ユーザーが選んだ選択肢

  // 4. 新機能管理用の画面開閉State

  const menuRef = useRef<HTMLDivElement>(null);
  const avatarButtonRef = useRef<HTMLButtonElement>(null);

  const [cards, setCards] = useState<Card[]>([]);
  // 🗂️ デッキ（単語帳）用のState
  const [decks, setDecks] = useState<Deck[]>([]);
  const [allDeckCards, setAllDeckCards] = useState<Pick<Card, 'deck_id' | 'interval' | 'next_review_at'>[]>([]);
  const [currentDeckId, setCurrentDeckId] = useState<string | null>(null);
  const [targetDeckId, setTargetDeckId] = useState<string | null>(null);
  const [newDeckTitle, setNewDeckTitle] = useState('');
  const [newDeckDesc, setNewDeckDesc] = useState('');
  const [isDeckPublic, setIsDeckPublic] = useState(false);
  const [sharedCards, setSharedCards] = useState<Card[]>([]);
  const migratedGuestUserRef = useRef<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [resumeSession, setResumeSession] = useState<StudySessionSnapshot | null>(null);
  const hasRestoredStudySessionRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [offlineQueueCount, setOfflineQueueCount] = useState(() =>
    typeof window === 'undefined' ? 0 : readOfflineMutations().length
  );
  const [activeTab, setActiveTab] = useState<'home' | 'study' | 'test' | 'manage' | 'shared' | 'dashboard'>('home');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [isHydrated, setIsHydrated] = useState(false);
  const toastTimeoutRef = useRef<number | null>(null);
  const studyAnswerInFlightRef = useRef(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') !== 'study') return;
    // The notification URL is external state that selects the initial app tab.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveTab('study');
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.hash}`);
  }, []);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('user_theme');
    const resolvedTheme = savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'dark';
    // Hydration-safe initial theme restore: sync once after the browser is ready.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(resolvedTheme);
    setIsHydrated(true);
  }, []);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage(message);
    setToastType(type);
    if (toastTimeoutRef.current !== null) window.clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimeoutRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => () => {
    if (toastTimeoutRef.current !== null) window.clearTimeout(toastTimeoutRef.current);
  }, []);

  const { attempts: quizAttempts, recordAttempt, syncStatus: quizHistorySyncStatus } = useQuizHistory(user?.id ?? null, supabase);

  const {
    isProfileOpen,
    setIsProfileOpen,
    editDisplayName,
    setEditDisplayName,
    dailyGoal,
    setDailyGoal,
    userHobby,
    setUserHobby,
    avatarUrl,
    setAvatarUrl,
    handleSaveProfile
  } = useProfile(user, supabase, showToast);
  const adaptiveStudyPlan = useMemo(
    () => buildAdaptiveStudyPlan(cards, quizAttempts, dailyGoal),
    [cards, dailyGoal, quizAttempts],
  );

  const {
    isSettingsOpen,
    setIsSettingsOpen,
    isAutoPlay,
    setIsAutoPlay,
    audioSpeed,
    setAudioSpeed,
    testTimer,
    setTestTimer,
    reminderEnabled,
    setReminderEnabled,
    reminderTime,
    setReminderTime,
    handleSaveSettings,
  } = useSettings(user, supabase, showToast);

  const {
    authMode,
    setAuthMode,
    email,
    setEmail,
    password,
    setPassword,
    handleAuth,
    handleOAuthLogin,
    handleLogout, // 💡 ヘッダーやメニューのログアウトボタン部分でこれを使うようになります！
    handleResetPassword,
    handleDeleteAccount,
  } = useAuth(supabase, showToast);

  const {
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
  } = useQuiz(cards, testTimer, speak, recordAttempt);

  // 🎮 ミニクイズを生成する関数
  const generateQuickQuiz = useCallback(() => {
    if (cards.length < 4 || new Set(cards.map((card) => card.back)).size < 2) return;

    const correctCard = cards[Math.floor(Math.random() * cards.length)];
    const options = buildQuizChoices(cards.map((card) => card.back), correctCard.back);

    setQuickQuizCard(correctCard);
    setQuickQuizOptions(options);
    setQuickQuizStatus('idle');
    setSelectedOption(null);
  }, [cards]);

  // 🌟 ホーム画面が開いた時にクイズを1問作る
  useEffect(() => {
    if (activeTab === 'home' && cards.length >= 4 && !quickQuizCard) {
      const id = window.setTimeout(() => {
        generateQuickQuiz();
      }, 0);
      return () => window.clearTimeout(id);
    }
  }, [activeTab, cards.length, quickQuizCard, generateQuickQuiz]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      // メニューの外側、かつ、アイコンボタンの外側をクリックした場合のみ閉じる
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node) &&
        avatarButtonRef.current &&
        !avatarButtonRef.current.contains(event.target as Node)
      ) {
        setIsUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 📁 CSV / Ankiインポート処理
  const handleCSVImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      try {
        const rows = parseCsvRows(text);
        const normalizedHeader = (rows[0] || []).map((value) => value.trim().toLowerCase());
        const findColumn = (aliases: string[]) => normalizedHeader.findIndex((value) => aliases.includes(value));
        const frontHeader = findColumn(['front', '表', '学習する言葉', '単語']);
        const backHeader = findColumn(['back', '裏', '日本語の意味', '意味']);
        const hasHeader = frontHeader >= 0 && backHeader >= 0;
        const columns = hasHeader
          ? {
              front: frontHeader,
              back: backHeader,
              example: findColumn(['example', '例文']),
              category: findColumn(['category', 'カテゴリ', 'カテゴリー']),
            }
          : { front: 0, back: 1, example: 2, category: 3 };
        const newCards: Array<Pick<Card, 'front' | 'back' | 'example' | 'category' | 'is_public' | 'interval' | 'next_review_at' | 'user_id' | 'deck_id'>> = [];

        for (const row of rows.slice(hasHeader ? 1 : 0)) {
          const front = row[columns.front]?.trim() || '';
          const back = row[columns.back]?.trim() || '';
          if (!front || !back) continue;

          newCards.push({
            front,
            back,
            example: row[columns.example]?.trim() || '',
            category: row[columns.category]?.trim() || 'Imported',
            is_public: false,
            interval: 1,
            next_review_at: new Date().toISOString(),
            user_id: user?.id,
            deck_id: currentDeckId,
          });
        }

        if (newCards.length > 0 && user) {
          const knownCards = new Set(cards.map((card) => `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`));
          const importedCards = findDuplicateCardValues(newCards.map((card) => ({ id: 0, front: card.front, back: card.back })))
            .map((card) => newCards.find((newCard) => normalizeCardText(newCard.front) === normalizeCardText(card.front) && normalizeCardText(newCard.back) === normalizeCardText(card.back)))
            .filter((card): card is (typeof newCards)[number] => Boolean(card))
            .filter((card) => {
              const key = `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`;
              if (knownCards.has(key)) return false;
              knownCards.add(key);
              return true;
            });
          if (importedCards.length === 0) {
            showToast('インポートできる新しいカードがありません。', 'info');
            return;
          }
          const { error } = await supabase.from('cards').insert(importedCards);
          if (error) {
            showToast('CSVの保存に失敗しました。', 'error');
            return;
          }
          await fetchCards();
          showToast(`${newCards.length}個の単語をCSVからインポートしました！`, 'success');
        } else if (newCards.length === 0) {
          showToast('インポートできるカードがありません。CSVの列を確認してください。', 'error');
        } else {
          showToast('CSVからカードを保存するにはログインが必要です。', 'error');
        }
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'CSVを読み取れませんでした。', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleCSVExport = () => {
    if (cards.length === 0) return;

    const rows = [
      ['front', 'back', 'example', 'category'],
      ...cards.map((card) => [card.front, card.back, card.example || '', card.category || '']),
    ];
    const blob = new Blob([`\uFEFF${stringifyCsvRows(rows)}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const deckTitle = decks.find((deck) => deck.id === currentDeckId)?.title || 'unassigned';
    const safeDeckTitle = deckTitle.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'cards';
    link.href = url;
    link.download = `flipn-${safeDeckTitle}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`${cards.length}枚のカードを書き出しました。`, 'success');
  };


  // 📄 page.tsx の State定義が集まっている場所
  const [showShareModal, setShowShareModal] = useState(false); // 🌟 モーダルの開閉管理
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const {
    streak,
    dailyMissions,
    studyLogs,
    incrementMissionProgress,
    syncStreak,
    recordStudy,
    fetchStudyLogs,
  } = useStudyProgress(user, supabase, (message, type = 'info') => {
    setToastType(type);
    setToastMessage(message);
  });

  const { handleShareDeck, fetchAndPromptImport } = useDeckSharing(
    user,
    supabase,
    currentDeckId,
    cards,
    setCards,
    (message, type = 'info') => {
      setToastType(type);
      setToastMessage(message);
    }
  );

  // 🌟 2. URLのパラメータから自動でインポート画面を起動する処理 (useEffect)
  useEffect(() => {
    if (!isAuthReady) return;

    const queryParams = new URLSearchParams(window.location.search);
    const deckId = queryParams.get('deck_id');

    if (deckId) {
      queryParams.delete('deck_id');
      const remainingParams = queryParams.toString();
      const cleanUrl = `${window.location.pathname}${remainingParams ? `?${remainingParams}` : ''}${window.location.hash}`;
      window.history.replaceState({}, document.title, cleanUrl);
      void fetchAndPromptImport(deckId);
    }
  }, [fetchAndPromptImport, isAuthReady]);

  useEffect(() => {
    setEditDisplayName('');
    setUserHobby('');
    setDailyGoal(20);
    setAvatarUrl('');
    setIsProfileOpen(false);
    setIsSettingsOpen(false);

    if (!user?.id) return;

    let isCurrent = true;
    const fetchUserSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        if (error) throw error;
        if (data && isCurrent) {
          setEditDisplayName(data.display_name || '');
          setUserHobby(data.user_hobby || '');
          setDailyGoal(data.daily_goal ?? 20);
          setAvatarUrl(data.avatar_url || '');
          setIsAutoPlay(data.is_autoplay ?? true);
          setAudioSpeed(data.audio_speed || '1.0');
          setTestTimer(data.test_timer || 'none');
        }
      } catch (error) {
        if (isCurrent) {
          console.error('プロフィール情報の取得に失敗:', error);
          showToast('プロフィールの取得に失敗しました。', 'error');
        }
      }
    };

    void fetchUserSettings();
    return () => {
      isCurrent = false;
    };
  }, [
    user?.id,
    showToast,
    setEditDisplayName,
    setUserHobby,
    setDailyGoal,
    setAvatarUrl,
    setIsAutoPlay,
    setAudioSpeed,
    setTestTimer,
    setIsProfileOpen,
    setIsSettingsOpen,
  ]);

  const [isRecording, setIsRecording] = useState(false);
  const [pronunciationScore, setPronunciationScore] = useState<number | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('info');
  const [undoDeletedCard, setUndoDeletedCard] = useState<Card | null>(null);

  const [showCourseSelector, setShowCourseSelector] = useState(false);

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateX = useTransform(y, [-100, 100], [30, -30]);
  const rotateY = useTransform(x, [-100, 100], [-30, 30]);

  const [isFlipped, setIsFlipped] = useState(false);

  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [newExample, setNewExample] = useState('');
  const [newCategory, setNewCategory] = useState('General');
  const [newIsPublic, setNewIsPublic] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [studyPlanCardIds, setStudyPlanCardIds] = useState<number[] | null>(null);
  const [personalizedStudyCategory, setPersonalizedStudyCategory] = useState<string | null>(null);

  const frontInputRef = useRef<HTMLInputElement>(null);

  const [editingCardId, setEditingCardId] = useState<number | null>(null);
  const [editFront, setEditFront] = useState('');
  const [editBack, setEditBack] = useState('');
  const [editExample, setEditExample] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(false);

  const [aiText, setAiText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiPreviewCards, setAiPreviewCards] = useState<PreviewCard[]>([]);

  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [explainCard, setExplainCard] = useState<Card | null>(null);
  const [cardExplanation, setCardExplanation] = useState<CardExplanation | null>(null);
  const [isExplainingCard, setIsExplainingCard] = useState(false);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user) {
      showToast('画像からカードを生成するにはログインが必要です。', 'info');
      return;
    }

    setIsProcessingImage(true);
    showToast("⏳ 画像をスキャンして文字を抽出中...", "info");

    try {
      const worker = await createWorker('eng');
      const { data: { text } } = await worker.recognize(file);
      await worker.terminate();

      if (!text || text.trim().length < 3) {
        showToast("文字を検出できませんでした。はっきり写してください。", "error");
        setIsProcessingImage(false);
        return;
      }

      showToast("📝 文字の抽出に成功！AI単語カードを生成中...", "info");

      const response = await fetch("/api/generate", {
        method: "POST",
        headers: await getAIRequestHeaders(),
        body: JSON.stringify({
          text,
          userHobby: userHobby || '日常会話',
          category: selectedCategory !== 'All' ? selectedCategory : 'Camera Scan'
        }),
      });

      const data = await response.json();

      if (response.ok && Array.isArray(data.flashcards) && data.flashcards.length > 0) {
        const formatted: PreviewCard[] = data.flashcards.map((c: { front?: string; back?: string; example?: string; category?: string }) => ({
          front: c.front || '',
          back: c.back || '',
          example: c.example || '',
          category: c.category || 'Camera Scan'
        }));
        setAiPreviewCards(formatted);
        showToast(`📸 ${formatted.length}個の単語をAIで生成しました！`, "success");
      } else {
        showToast(data?.error || "画像からのAI生成に失敗しました。", "error");
      }
    } catch (error) {
      console.error(error);
      showToast("❌ カメラ画像の解析に失敗しました", "error");
    } finally {
      setIsProcessingImage(false);
    }
  };

  async function handleExplainCard(card: Card) {
    if (!user) {
      showToast('カード解説を使うにはログインが必要です。', 'info');
      return;
    }

    setExplainCard(card);
    setCardExplanation(null);
    setIsExplainingCard(true);

    try {
      const response = await fetch('/api/explain', {
        method: 'POST',
        headers: await getAIRequestHeaders(),
        body: JSON.stringify({ front: card.front, back: card.back, example: card.example, hobby: userHobby }),
      });
      const data = await response.json() as { explanation?: CardExplanation; error?: string };
      if (!response.ok || !data.explanation) throw new Error(data.error || 'AI深掘りに失敗しました。');
      setCardExplanation(data.explanation);
    } catch (error) {
      setExplainCard(null);
      showToast(error instanceof Error ? error.message : 'AI深掘りに失敗しました。', 'error');
    } finally {
      setIsExplainingCard(false);
    }
  }

  useEffect(() => {
    if ('serviceWorker' in navigator && 'Notification' in window) {
      navigator.serviceWorker.register('/sw.js')
        .then((reg) => console.log('Service Worker registered:', reg))
        .catch((err) => console.error('Service Worker failed:', err));
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    supabase.auth.getSession().then(async ({ data: { session }, error }) => {
      if (error) {
        console.warn('保存済みの認証セッションを復元できませんでした。再ログインが必要です。', error.message);
        await supabase.auth.signOut({ scope: 'local' });
      }
      if (isMounted) {
        setUser(error ? null : session?.user ?? null);
        setIsAuthReady(true);
      }
    }).catch(async (error) => {
      console.warn('認証セッションの確認に失敗しました。', error);
      await supabase.auth.signOut({ scope: 'local' });
      if (isMounted) {
        setUser(null);
        setIsAuthReady(true);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setIsAuthReady(true);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) {
      return;
    }
    if (migratedGuestUserRef.current === user.id) return;
    migratedGuestUserRef.current = user.id;

    void (async () => {
      try {
        const guestShared = JSON.parse(localStorage.getItem('guest_shared_cards') || '[]') as unknown;
        const guestCustom = JSON.parse(localStorage.getItem('guest_custom_cards') || '[]') as unknown;
        const guestCards = [
          ...(Array.isArray(guestShared) ? guestShared as Card[] : []),
          ...(Array.isArray(guestCustom) ? guestCustom as Card[] : []),
        ];

        if (guestCards.length > 0) {
          const { data: existingCards } = await supabase
            .from('cards')
            .select('id, front, back')
            .eq('user_id', user.id);
          const knownCards = new Set((existingCards || []).map((card: { front: string; back: string }) =>
            `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`
          ));
          const uniqueGuestCards = guestCards.filter((card) => {
            const key = `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`;
            if (knownCards.has(key)) return false;
            knownCards.add(key);
            return true;
          });

          if (uniqueGuestCards.length > 0) {
            const cardsToInsert = uniqueGuestCards.map((card) => ({
              front: card.front,
              back: card.back,
              example: card.example,
              category: card.category || 'Imported',
              user_id: user.id,
              interval: card.interval || 1,
              efactor: card.efactor || 2.5,
              repetition: card.repetition || 0,
              next_review_at: card.next_review_at || new Date().toISOString(),
              is_public: false,
              deck_id: null,
            }));
            const { data: insertedCards, error } = await supabase
              .from('cards')
              .insert(cardsToInsert)
              .select('*');
            if (error) throw error;

            const guestProgress = JSON.parse(localStorage.getItem('guest_study_progress') || '{}') as Record<string, Record<string, unknown>>;
            for (const guestCard of uniqueGuestCards) {
              const progress = guestProgress[String(guestCard.id)];
              if (!progress) continue;
              const insertedCard = (insertedCards || []).find((card: Card) =>
                normalizeCardText(card.front) === normalizeCardText(guestCard.front) &&
                normalizeCardText(card.back) === normalizeCardText(guestCard.back)
              );
              if (insertedCard) {
                await supabase.from('cards').update(progress).eq('id', insertedCard.id).eq('user_id', user.id);
              }
            }
            notifyGuestCardsMigrated(uniqueGuestCards.length);
          }

          localStorage.removeItem('guest_shared_cards');
          localStorage.removeItem('guest_custom_cards');
          localStorage.removeItem('guest_study_progress');
        }

        const guestQuizKey = 'flipn_quiz_history_guest';
        const userQuizKey = `flipn_quiz_history_${user.id}`;
        const guestAttempts = JSON.parse(localStorage.getItem(guestQuizKey) || '[]') as unknown;
        if (Array.isArray(guestAttempts) && guestAttempts.length > 0) {
          const userAttempts = JSON.parse(localStorage.getItem(userQuizKey) || '[]') as unknown;
          const merged = [
            ...guestAttempts,
            ...(Array.isArray(userAttempts) ? userAttempts : []),
          ].filter((attempt, index, all) => all.findIndex((item) => JSON.stringify(item) === JSON.stringify(attempt)) === index)
            .slice(0, 100);
          localStorage.setItem(userQuizKey, JSON.stringify(merged));
          localStorage.removeItem(guestQuizKey);
        }

        const guestMissionKey = 'flipn_daily_missions_guest';
        const guestMissions = localStorage.getItem(guestMissionKey);
        if (guestMissions) {
          localStorage.setItem(`flipn_daily_missions_${user.id}`, guestMissions);
          localStorage.removeItem(guestMissionKey);
        }

        const guestChallengeKey = 'flipn_challenge_start_guest';
        const challengeStart = localStorage.getItem(guestChallengeKey);
        if (challengeStart) {
          localStorage.setItem(`flipn_challenge_start_${user.id}`, challengeStart);
          localStorage.setItem(`flipn_challenge_start_${user.id}_baseline`, localStorage.getItem(`${guestChallengeKey}_baseline`) || '0');
          localStorage.removeItem(guestChallengeKey);
          localStorage.removeItem(`${guestChallengeKey}_baseline`);
        }

        const localLogs = JSON.parse(localStorage.getItem('study_logs_local') || '{}') as Record<string, number>;
        const { data: remoteLogs } = await supabase
          .from('study_logs')
          .select('study_date, card_count')
          .eq('user_id', user.id);
        const mergedLogs = new Map<string, number>();
        for (const row of (remoteLogs || []) as Array<{ study_date: string; card_count: number }>) {
          mergedLogs.set(row.study_date, row.card_count);
        }
        for (const [date, count] of Object.entries(localLogs)) {
          mergedLogs.set(date, Math.max(mergedLogs.get(date) || 0, count));
        }
        if (mergedLogs.size > 0) {
          await supabase.from('study_logs').upsert(
            Array.from(mergedLogs, ([study_date, card_count]) => ({ user_id: user.id, study_date, card_count })),
            { onConflict: 'user_id,study_date' },
          );
          localStorage.removeItem('study_logs_local');
        }

        await refreshCurrentCards();
      } catch (error) {
        console.error('Failed to migrate guest data:', error);
        migratedGuestUserRef.current = null;
      }
    })();
  }, [user]);

  useEffect(() => {
    const updateQueueCount = () => setOfflineQueueCount(readOfflineMutations().length);
    updateQueueCount();
    window.addEventListener('flipn-offline-queue-updated', updateQueueCount);
    window.addEventListener('online', updateQueueCount);
    return () => {
      window.removeEventListener('flipn-offline-queue-updated', updateQueueCount);
      window.removeEventListener('online', updateQueueCount);
    };
  }, []);

  useEffect(() => {
    if (!user || !navigator.onLine) return;
    const queue = readOfflineMutations();
    if (queue.length === 0) return;

    void (async () => {
      for (const mutation of queue) {
        try {
          if (mutation.type === 'card.insert') {
            const { error } = await supabase.from('cards').insert([mutation.payload]);
            if (error) throw error;
          } else if (mutation.type === 'card.update') {
            const { error } = await supabase.from('cards').update(mutation.payload).eq('id', mutation.cardId).eq('user_id', user.id);
            if (error) throw error;
          } else {
            const { error } = await supabase.from('cards').delete().eq('id', mutation.cardId).eq('user_id', user.id);
            if (error) throw error;
          }
          clearOfflineMutation(mutation.id);
        } catch (error) {
          console.error('Failed to flush offline mutation:', error);
          break;
        }
      }
      setOfflineQueueCount(readOfflineMutations().length);
      if (readOfflineMutations().length === 0) {
        notifyOfflineSynced();
        await refreshCurrentCards();
      }
    })();
  }, [user, offlineQueueCount]);

  const refreshUserDecksAndSharedCards = useEffectEvent((currentUser: PageUser | null) => {
    void fetchMyDecks(currentUser);
    void fetchSharedCards();
  });

  const refreshCurrentCards = useEffectEvent(async () => {
    await fetchCards();
  });

  const notifyOfflineSynced = useEffectEvent(() => {
    showToast('オフライン中の変更を同期しました。', 'success');
  });

  const notifyGuestCardsMigrated = useEffectEvent((cardCount: number) => {
    showToast(`${cardCount}枚のゲストカードをアカウントへ移行しました。`, 'success');
  });

  useEffect(() => {
    refreshUserDecksAndSharedCards(user);
  }, [user]);

  useEffect(() => {
    refreshCurrentCards();
  }, [user, currentDeckId]);

  const deckProgress: DeckProgress[] = [
    { deckId: null, title: '未分類のカード', total: 0, mastered: 0, due: 0 },
    ...decks.map((deck) => ({ deckId: deck.id, title: deck.title, total: 0, mastered: 0, due: 0 })),
  ].map((progress) => {
    const deckCards = allDeckCards.filter((card) => card.deck_id === progress.deckId);
    const now = Date.now();
    return {
      ...progress,
      total: deckCards.length,
      mastered: deckCards.filter((card) => (card.interval || 0) > 1).length,
      due: deckCards.filter((card) => !card.next_review_at || new Date(card.next_review_at).getTime() <= now).length,
    };
  }).filter((progress) => progress.total > 0 || progress.deckId !== null);

  async function fetchCards() {
    setLoading(true);
    if (!user) {
      let guestSharedCards: Card[] = [];
      let guestCustomCards: Card[] = [];
      let guestStudyProgress: Record<string, Pick<Card, 'interval' | 'efactor' | 'repetition' | 'next_review_at'>> = {};
      try {
        const storedCards: unknown = JSON.parse(localStorage.getItem('guest_shared_cards') || '[]');
        if (Array.isArray(storedCards)) guestSharedCards = storedCards as Card[];
        const storedCustomCards: unknown = JSON.parse(localStorage.getItem('guest_custom_cards') || '[]');
        if (Array.isArray(storedCustomCards)) guestCustomCards = storedCustomCards as Card[];
        const storedProgress: unknown = JSON.parse(localStorage.getItem('guest_study_progress') || '{}');
        if (storedProgress && typeof storedProgress === 'object') {
          guestStudyProgress = storedProgress as typeof guestStudyProgress;
        }
      } catch (error) {
        console.error('Failed to load guest shared cards:', error);
      }
      setCards([
        ...COURSE_PRESETS.daily.map((c, i) => {
          const card = { id: -i, ...c, interval: 1, next_review_at: '' } as Card;
          return { ...card, ...guestStudyProgress[String(card.id)] };
        }),
        ...guestSharedCards.map((card) => ({ ...card, ...guestStudyProgress[String(card.id)] })),
        ...guestCustomCards.map((card) => ({ ...card, ...guestStudyProgress[String(card.id)] })),
      ]);
      setLoading(false);
      return;
    }
    try {
      const { data } = await supabase
        .from('cards')
        .select('*')
        .eq('user_id', user.id);

      const { count: deckCount, error: deckCountError } = await supabase
        .from('decks')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id);

      if (deckCountError) throw deckCountError;

      const filteredQuery = currentDeckId
        ? supabase.from('cards').select('*').eq('user_id', user.id).eq('deck_id', currentDeckId)
        : supabase.from('cards').select('*').eq('user_id', user.id).is('deck_id', null);
      const { data: filteredData, error } = await filteredQuery.order('next_review_at', { ascending: true });

      if (error) throw error;
      const isFirstTimeUser = !currentDeckId && (data?.length || 0) === 0 && (deckCount || 0) === 0;
      if (filteredData && filteredData.length === 0 && isFirstTimeUser) {
        setShowCourseSelector(true);
        setCards([]);
      } else if (filteredData) {
        setShowCourseSelector(false);
        setCards(filteredData);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchMyDecks(currentUser: { id: string } | null) {
    if (!currentUser) {
      setDecks([]);
      setCurrentDeckId(null);
      return;
    }

    const { data, error } = await supabase
      .from('decks')
      .select('id, title, description, is_public, user_id')
      .eq('user_id', currentUser.id);

    if (error) {
      console.error('Failed to fetch decks:', error.message, error.details, error.hint, error.code);
      showToast(`デッキ一覧を取得できません: ${error.message}`, 'error');
      return;
    }

    const nextDecks = (data || []) as Deck[];
    setDecks(nextDecks);
    setCurrentDeckId((previous) => previous && nextDecks.some((deck) => deck.id === previous)
      ? previous
      : nextDecks[0]?.id || null);

    const { data: cardData } = await supabase
      .from('cards')
      .select('deck_id, interval, next_review_at')
      .eq('user_id', currentUser.id);
    setAllDeckCards(cardData || []);
  }

  async function fetchSharedCards() {
    if (!user) return;
    try {
      const { data } = await supabase
        .from('cards')
        .select('*')
        .eq('is_public', true)
        .neq('user_id', user.id);
      if (data) setSharedCards(data);
    } catch (error) {
      console.error(error);
    }
  }

  async function handleImportCard(sharedCard: Card) {
    if (!user) return;
    const key = `${normalizeCardText(sharedCard.front)}\u0000${normalizeCardText(sharedCard.back)}`;
    if (cards.some((card) => `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}` === key)) {
      showToast('このカードはすでに登録されています。', 'info');
      return;
    }
    try {
      const { error } = await supabase.from('cards').insert([
        {
          front: sharedCard.front,
          back: sharedCard.back,
          example: sharedCard.example,
          category: sharedCard.category || 'Imported',
          user_id: user.id,
          interval: 1,
          is_public: false,
          deck_id: currentDeckId,
        }
      ]);
      if (!error) {
        showToast('カードを自分の単語帳に保存しました！', 'success');
        fetchCards();
        fetchSharedCards();
        confetti({ particleCount: 40, spread: 40 });
      } else {
        showToast('インポートに失敗しました。', 'error');
      }
    } catch {
      showToast('エラーが発生しました。', 'error');
    }
  }

  // 🗂️ 1. 自分のデッキ一覧をSupabaseから取得する
  // ➕ 3. 新しいデッキ（単語帳）を作成する
  async function handleCreateDeck(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      showToast('デッキを作成するにはログインが必要です。', 'error');
      return;
    }
    if (!newDeckTitle.trim()) {
      showToast('単語帳の名前を入力してください。', 'error');
      return;
    }

    try {
      const { data, error } = await supabase
        .from('decks')
        .insert([
          {
            user_id: user.id,
            title: newDeckTitle.trim(),
            description: newDeckDesc.trim(),
            is_public: isDeckPublic
          }
        ])
        .select()
        .single();

      if (error || !data) {
        console.error('Failed to create deck:', error?.message, error?.details, error?.hint, error?.code);
        showToast(`デッキを作成できませんでした: ${error?.message || '保存結果が返りませんでした'}`, 'error');
        return;
      }

      setDecks(prev => [data as Deck, ...prev]);
      setCurrentDeckId(data.id);
      setNewDeckTitle('');
      setNewDeckDesc('');
      setIsDeckPublic(false);
      showToast('新しい単語帳を作成しました！', 'success');
    } catch (error) {
      console.error('Failed to create deck:', error);
      showToast('デッキ作成中にエラーが発生しました。Supabaseの設定を確認してください。', 'error');
    }
  }

  async function handleUpdateDeck(deckId: string, title: string, description: string, isPublic: boolean) {
    if (!user) {
      showToast('デッキを編集するにはログインが必要です。', 'error');
      return;
    }
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      showToast('デッキ名を入力してください。', 'error');
      return;
    }

    try {
      const { data, error } = await supabase
        .from('decks')
        .update({
          title: trimmedTitle,
          description: description.trim(),
          is_public: isPublic,
        })
        .eq('id', deckId)
        .eq('user_id', user.id)
        .select('id, title, description, is_public, user_id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('更新したデッキを読み込めませんでした。');

      setDecks((previous) => previous.map((deck) => deck.id === deckId ? data as Deck : deck));
      showToast('デッキを更新しました。', 'success');
    } catch (error) {
      console.error('Failed to update deck:', error);
      showToast(error instanceof Error ? error.message : 'デッキを更新できませんでした。', 'error');
    }
  }

  async function handleDeleteDeck(deckId: string) {
    if (!user) {
      showToast('デッキを削除するにはログインが必要です。', 'error');
      return;
    }

    try {
      const { error: cardsError } = await supabase
        .from('cards')
        .update({ deck_id: null })
        .eq('user_id', user.id)
        .eq('deck_id', deckId);
      if (cardsError) throw cardsError;

      const { error: deckError } = await supabase
        .from('decks')
        .delete()
        .eq('id', deckId)
        .eq('user_id', user.id);
      if (deckError) throw deckError;

      setDecks((previous) => previous.filter((deck) => deck.id !== deckId));
      setCurrentDeckId((previous) => previous === deckId ? null : previous);
      setTargetDeckId((previous) => previous === deckId ? null : previous);
      await Promise.all([fetchMyDecks(user), fetchCards()]);
      showToast('デッキを削除し、カードを未分類に戻しました。', 'success');
    } catch (error) {
      console.error('Failed to delete deck:', error);
      showToast(error instanceof Error ? error.message : 'デッキを削除できませんでした。', 'error');
    }
  }

  async function moveCardsToDeck(copyCards: boolean) {
    if (!user || !targetDeckId || cards.length === 0) return;
    const resolvedTargetDeckId = targetDeckId === UNASSIGNED_DECK_VALUE ? null : targetDeckId;
    if (currentDeckId === resolvedTargetDeckId) {
      showToast('移動先のデッキを選択してください。', 'error');
      return;
    }

    try {
      if (copyCards) {
        const cardsToCopy = cards.map((card) => {
          const { id, ...cardData } = card;
          void id;
          return {
            ...cardData,
            user_id: user.id,
            deck_id: resolvedTargetDeckId,
          };
        });
        const { error } = await supabase.from('cards').insert(cardsToCopy);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('cards')
          .update({ deck_id: resolvedTargetDeckId })
          .in('id', cards.map((card) => card.id))
          .eq('user_id', user.id);
        if (error) throw error;
      }

      await fetchMyDecks(user);
      if (copyCards) {
        await fetchCards();
      } else {
        setCurrentDeckId(resolvedTargetDeckId);
        setCurrentIndex(0);
        setIsFlipped(false);
      }
      showToast(copyCards ? `${cards.length}枚を別デッキへコピーしました。` : `${cards.length}枚を別デッキへ移動しました。`, 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'デッキ操作に失敗しました。';
      showToast(message, 'error');
    }
  }

  async function handleAddPresetDeck(deck: (typeof PRESET_DECKS)[number]) {
    const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
    const existing = new Set(cards.map((card) => `${normalize(card.front)}\u0000${normalize(card.back)}`));
    const newPresetCards = deck.cards.filter((card) => {
      const key = `${normalize(card.front)}\u0000${normalize(card.back)}`;
      if (!card.front.trim() || !card.back.trim() || existing.has(key)) return false;
      existing.add(key);
      return true;
    });

    if (newPresetCards.length === 0) {
      showToast(`「${deck.title}」のカードはすでに追加済みです。`, 'info');
      return;
    }

    const nextReviewAt = new Date().toISOString();
    try {
      if (user) {
        const { error } = await supabase.from('cards').insert(newPresetCards.map((card) => ({
          front: card.front,
          back: card.back,
          example: card.example || null,
          category: card.category || deck.category,
          user_id: user.id,
          interval: 1,
          efactor: 2.5,
          repetition: 0,
          next_review_at: nextReviewAt,
          is_public: false,
          deck_id: currentDeckId,
        })));
        if (error) throw error;
        await fetchCards();
      } else {
        const storedCards: unknown = JSON.parse(localStorage.getItem('guest_custom_cards') || '[]');
        if (!Array.isArray(storedCards)) throw new Error('保存済みカードのデータ形式が正しくありません。');
        const baseId = Math.max(Date.now(), ...cards.map((card) => card.id + 1));
        const addedCards: Card[] = newPresetCards.map((card, index) => ({
          id: baseId + index,
          front: card.front,
          back: card.back,
          example: card.example || null,
          category: card.category || deck.category,
          interval: 1,
          efactor: 2.5,
          repetition: 0,
          next_review_at: nextReviewAt,
          is_public: false,
          deck_id: null,
        }));
        localStorage.setItem('guest_custom_cards', JSON.stringify([...storedCards, ...addedCards]));
        setCards((previous) => [...previous, ...addedCards]);
      }

      setSelectedCategory(deck.category);
      setCurrentIndex(0);
      setIsFlipped(false);
      setActiveTab('study');
      showToast(`「${deck.title}」から${newPresetCards.length}枚を保存しました。`, 'success');
    } catch (error) {
      console.error('おすすめカードパックの保存に失敗しました:', error);
      showToast(error instanceof Error ? error.message : 'カードパックを保存できませんでした。', 'error');
    }
  }

  async function handleBulkDeleteCards(cardIds: number[]) {
    if (!user) {
      showToast('カードを一括削除するにはログインが必要です。', 'error');
      return false;
    }

    try {
      const { error } = await supabase
        .from('cards')
        .delete()
        .in('id', cardIds)
        .eq('user_id', user.id);
      if (error) throw error;
      await fetchCards();
      showToast(`${cardIds.length}枚のカードを削除しました。`, 'success');
      return true;
    } catch (error) {
      console.error('カードの一括削除に失敗しました:', error);
      showToast(error instanceof Error ? error.message : 'カードを一括削除できませんでした。', 'error');
      return false;
    }
  }

  async function handleBulkMoveCards(copyCards: boolean, cardIds: number[]) {
    if (!user || !targetDeckId || cardIds.length === 0) {
      showToast('移動先のデッキを選択してください。', 'error');
      return false;
    }
    const resolvedTargetDeckId = targetDeckId === UNASSIGNED_DECK_VALUE ? null : targetDeckId;
    if (currentDeckId === resolvedTargetDeckId) {
      showToast('移動先のデッキを選択してください。', 'error');
      return false;
    }

    const selectedCards = cards.filter((card) => cardIds.includes(card.id));
    if (selectedCards.length !== cardIds.length) {
      showToast('選択したカードを確認できませんでした。画面を更新してください。', 'error');
      return false;
    }

    try {
      if (copyCards) {
        const { error } = await supabase.from('cards').insert(selectedCards.map((card) => {
          const { id, ...cardData } = card;
          void id;
          return { ...cardData, user_id: user.id, deck_id: resolvedTargetDeckId };
        }));
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('cards')
          .update({ deck_id: resolvedTargetDeckId })
          .in('id', cardIds)
          .eq('user_id', user.id);
        if (error) throw error;
      }
      await Promise.all([fetchMyDecks(user), fetchCards()]);
      showToast(copyCards ? `${cardIds.length}枚を別デッキへコピーしました。` : `${cardIds.length}枚を別デッキへ移動しました。`, 'success');
      return true;
    } catch (error) {
      console.error('カードの一括デッキ操作に失敗しました:', error);
      showToast(error instanceof Error ? error.message : 'カードのデッキ操作に失敗しました。', 'error');
      return false;
    }
  }

  async function handleBulkCategoryUpdate(cardIds: number[], category: string) {
    if (!user) {
      showToast('カードを一括編集するにはログインが必要です。', 'error');
      return false;
    }
    const normalizedCategory = category.trim();
    if (!normalizedCategory) {
      showToast('変更後のカテゴリを入力してください。', 'error');
      return false;
    }

    try {
      const { error } = await supabase
        .from('cards')
        .update({ category: normalizedCategory })
        .in('id', cardIds)
        .eq('user_id', user.id);
      if (error) throw error;
      await fetchCards();
      showToast(`${cardIds.length}枚のカテゴリを変更しました。`, 'success');
      return true;
    } catch (error) {
      console.error('カードの一括カテゴリ変更に失敗しました:', error);
      showToast(error instanceof Error ? error.message : 'カテゴリを一括変更できませんでした。', 'error');
      return false;
    }
  }

  async function handleResponse(quality: number) {
    if (!displayCards || displayCards.length === 0) {
      setIsFlipped(false);
      return;
    }

    const currentCard = displayCards[currentIndex];
    if (!currentCard) {
      setIsFlipped(false);
      setCurrentIndex(0);
      return;
    }

    if (studyAnswerInFlightRef.current) return;
    studyAnswerInFlightRef.current = true;
    recordStudy();
    incrementMissionProgress('study');

    if (!user) {
      setIsFlipped(false);
      let interval = currentCard.interval || 1;
      let efactor = currentCard.efactor || 2.5;
      let repetition = currentCard.repetition || 0;

      if (quality >= 3) {
        if (repetition === 0) {
          interval = 1;
        } else if (repetition === 1) {
          interval = 6;
        } else {
          interval = Math.round(interval * efactor);
        }
        repetition += 1;
      } else {
        repetition = 0;
        interval = 1;
      }

      efactor = efactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
      if (efactor < 1.3) efactor = 1.3;

      const nextReviewDate = new Date();
      nextReviewDate.setDate(nextReviewDate.getDate() + interval);
      const progress = {
        interval,
        efactor,
        repetition,
        next_review_at: nextReviewDate.toISOString(),
      };

      try {
        const storedProgress: unknown = JSON.parse(localStorage.getItem('guest_study_progress') || '{}');
        const nextProgress = storedProgress && typeof storedProgress === 'object'
          ? storedProgress as Record<string, typeof progress>
          : {};
        nextProgress[String(currentCard.id)] = progress;
        localStorage.setItem('guest_study_progress', JSON.stringify(nextProgress));
      } catch (error) {
        console.error('Failed to persist guest study progress:', error);
      }

      setCards((prev) => prev.map((card) => (
        card.id === currentCard.id ? { ...card, ...progress } : card
      )));
      window.setTimeout(() => {
        setCurrentIndex((prev) => prev + 1 >= displayCards.length ? displayCards.length : prev + 1);
        studyAnswerInFlightRef.current = false;
      }, 200);
      return;
    }

    const nextIndex = currentIndex + 1;
    const safeNextIndex = Math.min(nextIndex, displayCards.length);

    let interval = currentCard.interval || 1;
    let efactor = currentCard.efactor || 2.5;
    let repetition = currentCard.repetition || 0;

    if (quality >= 3) {
      if (repetition === 0) {
        interval = 1;
      } else if (repetition === 1) {
        interval = 6;
      } else {
        interval = Math.round(interval * efactor);
      }
      repetition += 1;
    } else {
      repetition = 0;
      interval = 1;
    }

    efactor = efactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
    if (efactor < 1.3) efactor = 1.3;

    const nextReviewDate = new Date();
    nextReviewDate.setDate(nextReviewDate.getDate() + interval);

    try {
      const { error } = await supabase
        .from('cards')
        .update({
          interval,
          efactor,
          repetition,
          next_review_at: nextReviewDate.toISOString()
        })
        .eq('id', currentCard.id);
      if (error) throw error;
    } catch (error) {
      console.error(error);
      enqueueOfflineMutation({
        id: `review-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: 'card.update',
        cardId: currentCard.id,
        payload: {
          interval,
          efactor,
          repetition,
          next_review_at: nextReviewDate.toISOString(),
        },
        createdAt: new Date().toISOString(),
      });
      setCards((previous) => previous.map((card) => card.id === currentCard.id
        ? { ...card, interval, efactor, repetition, next_review_at: nextReviewDate.toISOString() }
        : card));
      showToast('学習結果をオフライン保存しました。接続時に同期します。', 'info');
      setIsFlipped(false);
      studyAnswerInFlightRef.current = false;
      setCurrentIndex(safeNextIndex);
      return;
    }

    studyAnswerInFlightRef.current = false;
    setCurrentIndex(safeNextIndex);
    setIsFlipped(false);
  }

  async function handleSelectCourse(courseType: 'daily' | 'business') {
    if (!user) return;
    const knownCards = new Set(cards.map((card) => `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`));
    const initialData = COURSE_PRESETS[courseType]
      .filter((card) => {
        const key = `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`;
        if (knownCards.has(key)) return false;
        knownCards.add(key);
        return true;
      })
      .map(card => ({
      ...card,
      user_id: user.id,
      interval: 1,
      deck_id: currentDeckId,
    }));

    try {
      await supabase.from('cards').insert(initialData);
      setShowCourseSelector(false);
      showToast('コースのインポートが完了しました！', 'success');
      fetchCards();
    } catch {
      showToast('インポートに失敗しました。', 'error');
    }
  }

  async function handleGenerateAI() {
    if (!user) { showToast('カードを生成するにはログインが必要です。', 'info'); return; }
    if (!aiText.trim()) { showToast('テキストを入力してください。', 'error'); return; }

    setIsGenerating(true);
    showToast('✨ AIが解析中...', 'info');

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: await getAIRequestHeaders(),
        body: JSON.stringify({ text: aiText, userHobby: userHobby || '日常会話' })
      });
      const data = await res.json();

      if (res.ok && Array.isArray(data.flashcards)) {
        const formatted: PreviewCard[] = data.flashcards.map((c: { front?: string; back?: string; example?: string; category?: string }) => ({
          front: c.front || '',
          back: c.back || '',
          example: c.example || '',
          category: c.category || 'AI Generated'
        }));
        setAiPreviewCards(formatted);
        showToast('✨ プレビュー画面が出現しました！', 'success');
      } else {
        showToast(data?.error || '生成処理が失敗しました。', 'error');
      }
    } catch {
      showToast('AI生成でエラーが発生しました。APIキー設定を確認してください。', 'error');
    } finally {
      setIsGenerating(false);
    }
  }

  const handleUpdatePreviewField = (index: number, field: keyof PreviewCard, value: string) => {
    const updated = [...aiPreviewCards];
    updated[index][field] = value;
    setAiPreviewCards(updated);
  };

  const handleExcludePreviewCard = (index: number) => {
    setAiPreviewCards(prev => prev.filter((_, i) => i !== index));
    showToast('カードを除外しました', 'info');
  };

  async function handleConfirmAndSaveAI() {
    if (aiPreviewCards.length === 0) return;
    if (!user) {
      showToast('カードを保存するにはログインが必要です。', 'error');
      return;
    }
    showToast('🚀 データベースへ一発保存中...', 'info');

    const knownCards = new Set(cards.map((card) => `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`));
    const uniquePreviewCards = findDuplicateCardValues(aiPreviewCards.map((card) => ({ id: 0, front: card.front, back: card.back })))
      .filter((card) => {
        const key = `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`;
        if (knownCards.has(key)) return false;
        knownCards.add(key);
        return true;
      })
      .map((uniqueCard) => aiPreviewCards.find((card) => normalizeCardText(card.front) === normalizeCardText(uniqueCard.front) && normalizeCardText(card.back) === normalizeCardText(uniqueCard.back)))
      .filter((card): card is PreviewCard => Boolean(card));
    if (uniquePreviewCards.length === 0) {
      showToast('保存できる新しいAIカードがありません。', 'info');
      return;
    }

    const cardsToInsert = uniquePreviewCards.map(c => ({
      front: c.front.trim(),
      back: c.back.trim(),
      example: c.example.trim() || null,
      category: c.category.trim() || 'AI Generated',
      user_id: user.id,
      interval: 1,
      is_public: false,
      deck_id: currentDeckId,
    }));

    try {
      const { error } = await supabase.from('cards').insert(cardsToInsert);
      if (!error) {
        showToast(`✅ ${cardsToInsert.length}枚のカードを保存しました！`, 'success');
        setAiPreviewCards([]);
        setAiText('');
        fetchCards();
        setTimeout(() => confetti({ particleCount: 100, spread: 60 }), 300);
      } else {
        showToast('データベースへの保存に失敗しました。', 'error');
      }
    } catch {
      showToast('保存エラーが発生しました。', 'error');
    }
  }

  // ⭕ ユーザー（ログイン状態）が変わるたびにストリークを同期
  const syncProgressForCurrentUser = useEffectEvent((currentUser: PageUser | null) => {
    void syncStreak(currentUser);
    void fetchStudyLogs(currentUser);
  });

  useEffect(() => {
    syncProgressForCurrentUser(user);
  }, [user]);



  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    if (typeof window !== 'undefined') {
      localStorage.setItem('user_theme', nextTheme);
    }
  };

  const displayCards = useMemo(() => {
    const now = Date.now();

    return cards
      .filter((card) => {
        const matchesCategory = selectedCategory === 'All' || card.category === selectedCategory;
        const matchesSearch = card.front.toLowerCase().includes(searchQuery.toLowerCase()) ||
          card.back.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesStudyPlan = studyPlanCardIds === null || studyPlanCardIds.includes(card.id);
        return matchesCategory && matchesSearch && matchesStudyPlan;
      })
      .sort((a, b) => {
        if (studyPlanCardIds !== null) {
          return studyPlanCardIds.indexOf(a.id) - studyPlanCardIds.indexOf(b.id);
        }

        const aDue = !a.next_review_at || new Date(a.next_review_at).getTime() <= now ? 0 : 1;
        const bDue = !b.next_review_at || new Date(b.next_review_at).getTime() <= now ? 0 : 1;

        if (aDue !== bDue) return aDue - bDue;

        const aWeakness = (a.interval || 1) + (a.repetition || 0) * 2;
        const bWeakness = (b.interval || 1) + (b.repetition || 0) * 2;

        if (aWeakness !== bWeakness) return aWeakness - bWeakness;
        return (a.front || '').localeCompare(b.front || '');
      });
  }, [cards, selectedCategory, searchQuery, studyPlanCardIds]);

  useEffect(() => {
    if (loading || !isHydrated || hasRestoredStudySessionRef.current) return;
    hasRestoredStudySessionRef.current = true;

    try {
      const stored = JSON.parse(localStorage.getItem(STUDY_SESSION_STORAGE_KEY) || 'null') as Partial<StudySessionSnapshot> | null;
      if (!stored || !Array.isArray(stored.cardIds)) return;

      const availableCardIds = new Set(cards.map((card) => card.id));
      const cardIds = stored.cardIds.filter((cardId) => availableCardIds.has(cardId));
      if (cardIds.length === 0) {
        localStorage.removeItem(STUDY_SESSION_STORAGE_KEY);
        return;
      }

      const index = Number.isInteger(stored.index) ? Math.max(0, Math.min(Number(stored.index), cardIds.length - 1)) : 0;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResumeSession({
        cardIds,
        index,
        selectedCategory: typeof stored.selectedCategory === 'string' ? stored.selectedCategory : 'All',
        searchQuery: typeof stored.searchQuery === 'string' ? stored.searchQuery : '',
        updatedAt: typeof stored.updatedAt === 'string' ? stored.updatedAt : new Date().toISOString(),
      });
    } catch (error) {
      console.error('学習セッションを復元できませんでした:', error);
      localStorage.removeItem(STUDY_SESSION_STORAGE_KEY);
    }
  }, [cards, isHydrated, loading]);

  useEffect(() => {
    if (activeTab !== 'study' || loading || displayCards.length === 0) return;
    if (currentIndex >= displayCards.length) {
      localStorage.removeItem(STUDY_SESSION_STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResumeSession(null);
      return;
    }

    const snapshot: StudySessionSnapshot = {
      cardIds: displayCards.map((card) => card.id),
      index: currentIndex,
      selectedCategory,
      searchQuery,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STUDY_SESSION_STORAGE_KEY, JSON.stringify(snapshot));
    setResumeSession(snapshot);
  }, [activeTab, loading, displayCards, currentIndex, selectedCategory, searchQuery]);

  function startLearningPlan(cardIds: number[], category?: string) {
    if (cardIds.length === 0) return;
    localStorage.removeItem(STUDY_SESSION_STORAGE_KEY);
    setResumeSession(null);
    setStudyPlanCardIds(cardIds);
    setPersonalizedStudyCategory(category && category !== 'All' ? category : null);
    setSelectedCategory(category && category !== 'All' ? category : 'All');
    setSearchQuery('');
    setCurrentIndex(0);
    setIsFlipped(false);
    setActiveTab('study');
  }

  function resumeStudySession() {
    if (!resumeSession) return;
    setStudyPlanCardIds(resumeSession.cardIds);
    setSelectedCategory(resumeSession.selectedCategory);
    setPersonalizedStudyCategory(resumeSession.selectedCategory === 'All' ? null : resumeSession.selectedCategory);
    setSearchQuery(resumeSession.searchQuery);
    setCurrentIndex(resumeSession.index);
    setIsFlipped(false);
    setActiveTab('study');
  }

  function clearStudyPlan() {
    setStudyPlanCardIds(null);
    setPersonalizedStudyCategory(null);
    setCurrentIndex(0);
    setIsFlipped(false);
    localStorage.removeItem(STUDY_SESSION_STORAGE_KEY);
    setResumeSession(null);
  }

  function finishStudyPlan() {
    clearStudyPlan();
    setActiveTab('home');
  }

  const handleStudyShortcut = useEffectEvent((quality: number) => {
    handleResponse(quality);
  });

  useEffect(() => {
    if (activeTab !== 'study' || displayCards.length === 0 || currentIndex >= displayCards.length) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input, textarea, select, [contenteditable="true"]'))) return;

      if (event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
        setIsFlipped(prev => !prev);
      } else if (event.key === 'ArrowRight' || event.key === 'l') {
        handleStudyShortcut(5);
      } else if (event.key === 'ArrowUp' || event.key === 'k') {
        handleStudyShortcut(3);
      } else if (event.key === 'ArrowLeft' || event.key === 'h') {
        handleStudyShortcut(0);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, currentIndex, displayCards]);

  function speak(text: string) {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = /^[A-Za-z0-9\s,.:?!'"-]+$/.test(text) ? 'en-US' : 'ja-JP';
      const playbackRate = Number.parseFloat(audioSpeed);
      utterance.rate = Number.isFinite(playbackRate) ? playbackRate : 1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
  }

  const autoSpeakCardBack = useEffectEvent(() => {
    const back = displayCards[currentIndex]?.back;
    if (back) speak(back);
  });

  useEffect(() => {
    if (isAutoPlay && activeTab === 'study' && isFlipped) autoSpeakCardBack();
  }, [activeTab, currentIndex, isAutoPlay, isFlipped]);

  const restartQuizForCurrentCards = useEffectEvent(() => startQuiz());
  const completeQuizMission = useEffectEvent(() => incrementMissionProgress('test'));

  useEffect(() => {
    if (activeTab === 'test') {
      completeQuizMission();
      restartQuizForCurrentCards();
    }
  }, [activeTab, cards]);

  function startPronunciationAnalysis() {
    const SpeechRecognitionCtor = (window as typeof window & {
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    }).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      showToast('音声認識未対応ブラウザです。', 'info');
      return;
    }
    setIsRecording(true);
    setPronunciationScore(null);
    const recognition = new SpeechRecognitionCtor();
    const targetText = displayCards[currentIndex]?.front || '';
    recognition.lang = /[\u3040-\u30ff]/.test(targetText)
      ? 'ja-JP'
      : /[\uac00-\ud7af]/.test(targetText)
        ? 'ko-KR'
        : /[\u4e00-\u9fff]/.test(targetText)
          ? 'zh-CN'
          : /[\u0400-\u04ff]/.test(targetText)
            ? 'ru-RU'
            : 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
      const speechToText = event.results[0][0].transcript;
      const targetWord = displayCards[currentIndex]?.front;
      if (!targetWord) return;
      const score = calculatePronunciationScore(targetWord, speechToText);
      setPronunciationScore(score);
      speak(score >= 80 ? 'Excellent!' : 'Try again.');

      incrementMissionProgress('speak');
    };

    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);
    recognition.start();
  }

  async function handleAddCard(e: React.FormEvent) {
    e.preventDefault();
    if (!user) { showToast('カードを追加するにはログインが必要です。', 'info'); return; }

    const trimmedFront = newFront.trim();
    const trimmedBack = newBack.trim();
    if (!trimmedFront || !trimmedBack) return;
    const key = `${normalizeCardText(trimmedFront)}\u0000${normalizeCardText(trimmedBack)}`;
    if (cards.some((card) => `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}` === key)) {
      showToast('同じ表面・裏面のカードがすでに登録されています。', 'info');
      return;
    }

    try {
      const { error } = await supabase.from('cards').insert([
        {
          front: trimmedFront,
          back: trimmedBack,
          example: newExample.trim() || null,
          category: newCategory.trim() || 'General',
          user_id: user.id,
          is_public: newIsPublic,
          deck_id: currentDeckId,
        }
      ]);
      if (!error) {
        setNewFront('');
        setNewBack('');
        setNewExample('');
        setNewIsPublic(false);
        showToast('カードを追加しました', 'success');
        fetchCards();
        frontInputRef.current?.focus();
      } else {
        showToast('カードの追加に失敗しました。', 'error');
      }
    } catch {
      enqueueOfflineMutation({
        id: `insert-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: 'card.insert',
        payload: {
          front: trimmedFront,
          back: trimmedBack,
          example: newExample.trim() || null,
          category: newCategory.trim() || 'General',
          user_id: user.id,
          is_public: newIsPublic,
          deck_id: currentDeckId,
          interval: 1,
          next_review_at: new Date().toISOString(),
        },
        createdAt: new Date().toISOString(),
      });
      setCards((previous) => [...previous, {
        id: -Date.now(),
        front: trimmedFront,
        back: trimmedBack,
        example: newExample.trim() || null,
        category: newCategory.trim() || 'General',
        user_id: user.id,
        is_public: newIsPublic,
        deck_id: currentDeckId,
        interval: 1,
        next_review_at: new Date().toISOString(),
      }]);
      setNewFront('');
      setNewBack('');
      setNewExample('');
      showToast('オフライン保存しました。接続時に同期します。', 'info');
    }
  }

  function startEditing(card: Card) {
    setEditingCardId(card.id);
    setEditFront(card.front);
    setEditBack(card.back);
    setEditExample(card.example || '');
    setEditCategory(card.category || 'General');
    setEditIsPublic(card.is_public || false);
  }

  async function handleUpdateCard(id: number) {
    if (!user) {
      showToast('カードを編集するにはログインが必要です。', 'info');
      return;
    }

    const front = editFront.trim();
    const back = editBack.trim();
    if (!front || !back) {
      showToast('単語と意味を入力してください。', 'error');
      return;
    }

    try {
      const { error } = await supabase
        .from('cards')
        .update({
          front,
          back,
          example: editExample.trim() || null,
          category: editCategory.trim() || 'General',
          is_public: editIsPublic
        })
        .eq('id', id);
      if (!error) {
        setEditingCardId(null);
        showToast('カードを更新しました', 'success');
        fetchCards();
      } else {
        enqueueOfflineMutation({
          id: `update-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          type: 'card.update',
          cardId: id,
          payload: { front, back, example: editExample.trim() || null, category: editCategory.trim() || 'General', is_public: editIsPublic },
          createdAt: new Date().toISOString(),
        });
        showToast('カードの更新をオフライン保存しました。接続時に同期します。', 'info');
      }
    } catch {
      enqueueOfflineMutation({
        id: `update-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: 'card.update',
        cardId: id,
        payload: { front, back, example: editExample.trim() || null, category: editCategory.trim() || 'General', is_public: editIsPublic },
        createdAt: new Date().toISOString(),
      });
      showToast('カードの更新をオフライン保存しました。接続時に同期します。', 'info');
    }
  }

  async function handleDeleteCard(id: number) {
    if (!user) {
      showToast('カードを削除するにはログインが必要です。', 'info');
      return;
    }

    const deletedCard = cards.find((card) => card.id === id);
    if (!confirm('このカードを削除しますか？')) return;
    try {
      const { error } = await supabase.from('cards').delete().eq('id', id).eq('user_id', user.id);
      if (error) throw error;
      setUndoDeletedCard(deletedCard || null);
      setCards((previous) => previous.filter((card) => card.id !== id));
      showToast('カードを削除しました', 'success');
      fetchCards();
    } catch (error) {
      console.error('カードの削除に失敗しました:', error);
      if (deletedCard) setUndoDeletedCard(deletedCard);
      setCards((previous) => previous.filter((card) => card.id !== id));
      enqueueOfflineMutation({
        id: `delete-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: 'card.delete',
        cardId: id,
        createdAt: new Date().toISOString(),
      });
      showToast('カードをオフライン削除しました。接続時に同期します。', 'info');
    }
  }

  async function undoDeleteCard() {
    if (!undoDeletedCard || !user) return;
    const { id, user_id, ...cardData } = undoDeletedCard;
    void id;
    void user_id;
    try {
      const { data, error } = await supabase
        .from('cards')
        .insert([{ ...cardData, user_id: user.id, deck_id: undoDeletedCard.deck_id ?? null }])
        .select('*')
        .single();
      if (error) throw error;
      if (data) setCards((previous) => [...previous, data as Card]);
      for (const mutation of readOfflineMutations()) {
        if (mutation.type === 'card.delete' && mutation.cardId === undoDeletedCard.id) {
          clearOfflineMutation(mutation.id);
        }
      }
      setUndoDeletedCard(null);
      showToast('カードの削除を取り消しました。', 'success');
    } catch (error) {
      console.error('Failed to undo card deletion:', error);
      showToast('削除の取り消しに失敗しました。', 'error');
    }
  }

  async function toggleCardPublic(cardId: number, currentStatus: boolean) {
    if (!user) {
      showToast('公開設定を変更するにはログインが必要です。', 'info');
      return;
    }

    try {
      const { error } = await supabase
        .from('cards')
        .update({ is_public: !currentStatus })
        .eq('id', cardId);

      if (!error) {
        showToast(!currentStatus ? 'カードを一般公開しました！' : 'カードを非公開にしました', 'success');
        fetchCards();
      } else {
        showToast('設定の変更に失敗しました。', 'error');
      }
    } catch {
      showToast('エラーが発生しました。', 'error');
    }
  }

  const uniqueCategories = Array.from(new Set(cards.map(c => c.category || 'General')));

  const isDark = theme === 'dark';
  const bgClass = isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800';
  const cardClass = isDark ? 'bg-slate-900/85 border-slate-700/80 text-slate-100 shadow-[0_24px_60px_-28px_rgba(15,23,42,1)]' : 'bg-white/95 border-slate-200 text-slate-800 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.22)]';
  const inputBgClass = isDark ? 'bg-slate-800 text-white border-slate-700' : 'bg-white text-slate-900 border-slate-200';
  const subContainerClass = isDark ? 'bg-slate-900/85 border-slate-700/80 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.96)] rounded-[28px] ring-1 ring-slate-800/60' : 'bg-white/95 border-slate-200/90 shadow-[0_24px_60px_-30px_rgba(15,23,42,0.2)] rounded-[28px] ring-1 ring-slate-200/80';
  const innerBoxClass = isDark ? 'bg-slate-950/60 border-slate-800 rounded-2xl ring-1 ring-slate-800/60' : 'bg-slate-50/90 border-slate-200 rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]';

  const mainTabMasteredCards = cards.filter((c: Card) => (c.interval || 0) > 1).length;
  const mastery = cards.length > 0 ? Math.round((mainTabMasteredCards / cards.length) * 100) : 0;

  if (loading || !isHydrated) {
    return (
      <div className="flex items-center justify-center min-h-screen text-xs font-bold tracking-widest bg-slate-950 text-slate-600">
        LOADING...
      </div>
    );
  }

  return (
    <div className={`min-h-screen font-sans flex flex-col justify-between antialiased transition-colors duration-300 ${bgClass}`}>

      <AppHeader
        user={user}
        isDark={isDark}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        setAuthMode={setAuthMode}
        handleLogout={handleLogout}
        toggleTheme={toggleTheme}
        streak={streak}
        dailyGoal={dailyGoal}
        dailyMissions={dailyMissions}
        userHobby={userHobby}
        avatarUrl={avatarUrl}
        isUserMenuOpen={isUserMenuOpen}
        setIsUserMenuOpen={setIsUserMenuOpen}
        setIsProfileOpen={setIsProfileOpen}
        setIsSettingsOpen={setIsSettingsOpen}
        avatarButtonRef={avatarButtonRef}
        menuRef={menuRef}
        decks={decks}
        currentDeckId={currentDeckId}
        setCurrentDeckId={setCurrentDeckId}
      />

      {/* 🔐 認証モーダル（外部コンポーネント化） */}
      {authMode && (
        <AuthModal
          authMode={authMode}
          setAuthMode={setAuthMode}
          email={email}
          setEmail={setEmail}
          password={password}
          setPassword={setPassword}
          isDark={isDark} // ※ theme === 'dark' などの変数に合わせてください
          handleAuth={handleAuth}
          handleOAuthLogin={handleOAuthLogin}
        />
      )}

      <CourseSelectorModal
        isOpen={showCourseSelector}
        onClose={() => setShowCourseSelector(false)}
        onSelectCourse={handleSelectCourse}
        subContainerClass={subContainerClass}
        cardClass={cardClass}
      />


      {activeTab === 'home' && (
        <HomeTabContent
          user={user}
          resumeSession={resumeSession}
          resumeStudySession={resumeStudySession}
          userHobby={userHobby}
          streak={streak}
          dailyGoal={dailyGoal}
          dailyMissions={dailyMissions}
          cards={cards}
          studyPlan={adaptiveStudyPlan}
          quizAttempts={quizAttempts}
          subContainerClass={subContainerClass}
          innerBoxClass={innerBoxClass}
          setActiveTab={setActiveTab}
          setSelectedCategory={setSelectedCategory}
          startLearningPlan={startLearningPlan}
          onAddPresetDeck={handleAddPresetDeck}
          quickQuizCard={quickQuizCard}
          quickQuizStatus={quickQuizStatus}
          quickQuizOptions={quickQuizOptions}
          selectedOption={selectedOption}
          setSelectedOption={setSelectedOption}
          generateQuickQuiz={generateQuickQuiz}
          speak={speak}
          setQuickQuizStatus={setQuickQuizStatus}
          PRESET_DECKS={PRESET_DECKS}
        />
      )}
      {activeTab === 'study' && (
        <StudyContainer
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          uniqueCategories={uniqueCategories}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          displayCards={displayCards}
          currentIndex={currentIndex}
          setCurrentIndex={setCurrentIndex}
          isFlipped={isFlipped}
          setIsFlipped={setIsFlipped}
          x={x}
          y={y}
          rotateX={rotateX}
          rotateY={rotateY}
          inputBgClass={inputBgClass}
          subContainerClass={subContainerClass}
          innerBoxClass={innerBoxClass}
          cardClass={cardClass}
          speak={speak}
          startPronunciationAnalysis={startPronunciationAnalysis}
          isRecording={isRecording}
          pronunciationScore={pronunciationScore}
          handleResponse={handleResponse}
          isStudyPlan={studyPlanCardIds !== null}
          studyPlanLabel={personalizedStudyCategory
            ? `苦手カテゴリ集中復習: ${personalizedStudyCategory}`
            : '今日の学習プランを実行中'}
          clearStudyPlan={clearStudyPlan}
          finishStudyPlan={finishStudyPlan}
        />
      )}

      {/* 📝 テストタブ（外部コンポーネント化＆タイマー・ロジック完全実装版） */}
      {activeTab === 'test' && (
        <QuizContainer
          cards={cards}
          isDark={isDark} // (または theme === 'dark' など定義名に合わせてください)
          testTimer={testTimer}
          quizMode={quizMode}
          setQuizMode={setQuizMode}
          quizIndex={quizIndex}
          quizScore={quizScore}
          quizWrongCardIds={quizWrongCardIds}
          quizOptions={quizOptions}
          quizSelected={quizSelected}
          typingAnswer={typingAnswer}
          setTypingAnswer={setTypingAnswer}
          isTypingCorrect={isTypingCorrect}
          booleanCurrentDisplay={booleanCurrentDisplay}
          booleanSelected={booleanSelected}
          timeLeft={timeLeft}
          startQuiz={startQuiz}
          handleChoice4Answer={handleChoice4Answer}
          handleTypingSubmit={handleTypingSubmit}
          handleBooleanAnswer={handleBooleanAnswer}
          onReviewWrongCards={startLearningPlan}
        />
      )}


      {activeTab === 'manage' && (
        <ManageTabContent
          cards={cards}
          decks={decks}
          currentDeckId={currentDeckId}
          newDeckTitle={newDeckTitle}
          setNewDeckTitle={setNewDeckTitle}
          newDeckDesc={newDeckDesc}
          setNewDeckDesc={setNewDeckDesc}
          isDeckPublic={isDeckPublic}
          setIsDeckPublic={setIsDeckPublic}
          handleCreateDeck={handleCreateDeck}
          setCurrentDeckId={setCurrentDeckId}
          targetDeckId={targetDeckId}
          setTargetDeckId={setTargetDeckId}
          moveCardsToDeck={moveCardsToDeck}
          handleUpdateDeck={handleUpdateDeck}
          handleDeleteDeck={handleDeleteDeck}
          subContainerClass={subContainerClass}
          inputBgClass={inputBgClass}
          cardClass={cardClass}
          isDark={isDark}
          aiText={aiText}
          setAiText={setAiText}
          isGenerating={isGenerating}
          handleGenerateAI={handleGenerateAI}
          fileInputRef={fileInputRef}
          handleImageChange={handleImageChange}
          isProcessingImage={isProcessingImage}
          aiPreviewCards={aiPreviewCards}
          handleConfirmAndSaveAI={handleConfirmAndSaveAI}
          handleExcludePreviewCard={handleExcludePreviewCard}
          handleUpdatePreviewField={handleUpdatePreviewField}
          handleCSVImport={handleCSVImport}
          handleCSVExport={handleCSVExport}
          newFront={newFront}
          setNewFront={setNewFront}
          newBack={newBack}
          setNewBack={setNewBack}
          newExample={newExample}
          setNewExample={setNewExample}
          newCategory={newCategory}
          setNewCategory={setNewCategory}
          newIsPublic={newIsPublic}
          setNewIsPublic={setNewIsPublic}
          frontInputRef={frontInputRef}
          handleAddCard={handleAddCard}
          editingCardId={editingCardId}
          editFront={editFront}
          setEditFront={setEditFront}
          editBack={editBack}
          setEditBack={setEditBack}
          editExample={editExample}
          setEditExample={setEditExample}
          editCategory={editCategory}
          setEditCategory={setEditCategory}
          editIsPublic={editIsPublic}
          setEditIsPublic={setEditIsPublic}
          startEditing={startEditing}
          handleUpdateCard={handleUpdateCard}
          setEditingCardId={setEditingCardId}
          handleDeleteCard={handleDeleteCard}
          canManageCards={Boolean(user)}
          onBulkDelete={handleBulkDeleteCards}
          onBulkMove={handleBulkMoveCards}
          onBulkCategoryUpdate={handleBulkCategoryUpdate}
          toggleCardPublic={toggleCardPublic}
          handleShareDeck={handleShareDeck}
          onExplainCard={handleExplainCard}
        />
      )}

      {activeTab === 'shared' && (
        <SharedTabContent
          user={user}
          sharedCards={sharedCards}
          studyLogs={studyLogs}
          subContainerClass={subContainerClass}
          cardClass={cardClass}
          isDark={isDark}
          handleImportCard={handleImportCard}
          setActiveTab={setActiveTab}
        />
      )}

      {activeTab === 'dashboard' && (
        <DashboardTabContent
          cards={cards}
          streak={streak}
          subContainerClass={subContainerClass}
          isDark={isDark}
          dailyMissions={dailyMissions}
          studyLogs={studyLogs}
          theme={theme}
          setShowShareModal={setShowShareModal}
          mastery={mastery}
          mainTabMasteredCards={mainTabMasteredCards}
          deckProgress={deckProgress}
          studyPlan={adaptiveStudyPlan}
          quizAttempts={quizAttempts}
          quizSyncStatus={quizHistorySyncStatus}
          onReviewWrongCards={startLearningPlan}
        />
      )}

      {/* フッター */}
      <footer className={`py-4 text-center text-[9px] border-t font-mono font-bold tracking-widest ${isDark ? 'bg-slate-900 border-slate-800 text-slate-600' : 'bg-white border-slate-200 text-slate-400'}`}>
        FLIP-N ULTIMATE // POWERED BY NOBUHIRO SYSTEM
        {offlineQueueCount > 0 && (
          <span className="ml-2 text-blue-500">{' // OFFLINE '}{offlineQueueCount}件同期待ち</span>
        )}
      </footer>

      {/* トースト通知 */}
      {toastMessage && (
        <motion.div
          initial={{ opacity: 0, y: 50, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex items-start gap-2.5 px-4 py-3 rounded-xl border text-xs font-mono font-bold tracking-wide shadow-xl max-w-[min(42rem,calc(100vw-2rem))] w-max max-h-48 overflow-y-auto transition-all ${toastType === 'error' ? 'bg-red-500/10 border-red-500/30 text-red-400' : toastType === 'success' ? 'bg-green-500/10 border-green-500/30 text-green-400' : 'bg-blue-500/10 border-blue-500/30 text-blue-400'}`}
        >
          {toastType === 'success' && <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
          {toastType === 'error' && <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
          {toastType === 'info' && <svg className="w-4 h-4 text-blue-400 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
          <span className="whitespace-pre-wrap break-words">{toastMessage}</span>
          {undoDeletedCard && (
            <button type="button" onClick={() => void undoDeleteCard()} className="shrink-0 rounded-lg border border-white/20 px-2 py-1 text-[10px] font-bold text-white hover:bg-white/10">
              元に戻す
            </button>
          )}
        </motion.div>
      )}

      {showShareModal && (
        <SharePreviewModal
          streak={streak}
          studyLogs={studyLogs}
          deckSize={cards.length}
          mastery={mastery}
          isDark={isDark} // 🌟 これを追記してダークモードの情報を渡す！
          onClose={() => setShowShareModal(false)}
        />
      )}

      {explainCard && (
        <CardExplainModal
          card={explainCard}
          explanation={cardExplanation}
          isLoading={isExplainingCard}
          isDark={isDark}
          onClose={() => { setExplainCard(null); setCardExplanation(null); }}
        />
      )}

      {/* ========== PROFILE モーダル (機能連動版) ========== */}
      {isProfileOpen && (
        <ProfileModal
          isDark={theme === 'dark'} // もし page.tsx 側が isDark という変数なら isDark={isDark} にしてください
          user={user}
          onClose={() => setIsProfileOpen(false)}
          editDisplayName={editDisplayName}
          setEditDisplayName={setEditDisplayName}
          dailyGoal={dailyGoal}
          setDailyGoal={setDailyGoal}
          userHobby={userHobby}
          setUserHobby={setUserHobby}
          avatarUrl={avatarUrl}
          setAvatarUrl={setAvatarUrl}
          onSave={() => handleSaveProfile(setUser)}
          onResetPassword={(email) => handleResetPassword(email)}
          onDeleteAccount={handleDeleteAccount}
        />
      )}

      {/* ========== SETTINGS モーダル (項目増量＆機能連動版) ========== */}
      {isSettingsOpen && (
        <SettingsModal
          isDark={isDark}
          isLoggedIn={Boolean(user)}
          isAutoPlay={isAutoPlay}
          setIsAutoPlay={setIsAutoPlay}
          audioSpeed={audioSpeed}
          setAudioSpeed={setAudioSpeed}
          testTimer={testTimer}
          setTestTimer={setTestTimer}
          reminderEnabled={reminderEnabled}
          setReminderEnabled={setReminderEnabled}
          reminderTime={reminderTime}
          setReminderTime={setReminderTime}
          setIsSettingsOpen={setIsSettingsOpen}
          handleSaveSettings={handleSaveSettings}
        />
      )}

    </div>
  );
}
