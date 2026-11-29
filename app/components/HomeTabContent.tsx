import React from 'react';
import type { Card, QuizAttempt, User } from '../types';
import type { AdaptiveStudyPlan } from '../lib/quizReview';
import { buildWeakCategoryStudyPlan, getWeakCategories } from '../lib/quizReview';
import type { PresetDeck } from '../data/presets';

interface HomeTabContentProps {
  user: User | null;
  resumeSession: {
    cardIds: number[];
    index: number;
    updatedAt: string;
  } | null;
  resumeStudySession: () => void;
  userHobby: string;
  streak: number;
  dailyGoal: number;
  dailyMissions: {
    studyCount: number;
    testCompleted: boolean;
    speakCompleted: boolean;
  };
  cards: Card[];
  studyPlan: AdaptiveStudyPlan<Card>;
  quizAttempts: QuizAttempt[];
  subContainerClass: string;
  innerBoxClass: string;
  setActiveTab: (tab: 'home' | 'study' | 'test' | 'manage' | 'shared' | 'dashboard') => void;
  setSelectedCategory: (value: string) => void;
  startLearningPlan: (cardIds: number[], category?: string) => void;
  onAddPresetDeck: (deck: PresetDeck) => Promise<void>;
  quickQuizCard: Card | null;
  quickQuizStatus: 'idle' | 'correct' | 'wrong';
  quickQuizOptions: string[];
  selectedOption: string | null;
  setSelectedOption: (option: string | null) => void;
  generateQuickQuiz: () => void;
  speak: (text: string) => void;
  setQuickQuizStatus: (status: 'idle' | 'correct' | 'wrong') => void;
  PRESET_DECKS: PresetDeck[];
}

export default function HomeTabContent({
  user,
  resumeSession,
  resumeStudySession,
  userHobby,
  streak,
  dailyGoal,
  dailyMissions,
  cards,
  studyPlan,
  quizAttempts,
  subContainerClass,
  innerBoxClass,
  setActiveTab,
  setSelectedCategory,
  startLearningPlan,
  onAddPresetDeck,
  quickQuizCard,
  quickQuizStatus,
  quickQuizOptions,
  selectedOption,
  setSelectedOption,
  generateQuickQuiz,
  speak,
  setQuickQuizStatus,
  PRESET_DECKS,
}: HomeTabContentProps) {
  const progressPercent = Number.isFinite(dailyGoal) && dailyGoal > 0
    ? Math.min(100, Math.max(0, Math.round((dailyMissions.studyCount / dailyGoal) * 100)))
    : 0;

  const dueCardsCount = studyPlan.dueSrsCount;
  const weakCardsCount = cards.filter((card) => (card.interval ?? 1) >= 3 || (card.repetition ?? 0) <= 1).length;
  const uniqueAnswerCount = new Set(cards.map((card) => card.back)).size;
  const routineTasks = [
    { label: '復習を1問進める', done: dailyMissions.studyCount >= 1 },
    { label: 'クイズに1回挑戦', done: dailyMissions.testCompleted },
    { label: '音声チェックを1回試す', done: dailyMissions.speakCompleted },
  ];
  const routineProgress = Math.round((routineTasks.filter((task) => task.done).length / routineTasks.length) * 100);
  const plannedCards = studyPlan.cards;
  const plannedReviewCount = studyPlan.dueCardIds.length;
  const planMinutes = Math.max(2, Math.ceil(plannedCards.length * 0.75));
  const weakCategories = getWeakCategories(cards, quizAttempts, 3);
  const topWeakCategory = weakCategories[0];
  const weakCategoryCards = topWeakCategory
    ? buildWeakCategoryStudyPlan(cards, quizAttempts, topWeakCategory.category, dailyGoal)
    : [];

  return (
    <main className="flex-grow min-w-0 flex flex-col p-4 sm:p-6 lg:p-8 max-w-5xl w-full mx-auto relative z-10 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <section className="py-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/5 px-2.5 py-1 text-[9px] font-mono font-bold tracking-[0.16em] text-blue-500">今日の学習</div>
        <h2 className="mt-4 text-3xl sm:text-4xl font-black tracking-[-0.06em] leading-none bg-gradient-to-r from-slate-900 via-slate-700 to-blue-600 bg-clip-text text-transparent dark:from-slate-100 dark:via-slate-200 dark:to-blue-400">
          おかえりなさい、{user?.displayName || 'ゲスト'}さん
        </h2>
        <p className="text-[11px] sm:text-[12px] text-slate-400 font-medium mt-2">
          現在のマイブーム: <span className="text-purple-400 font-bold">{userHobby || '未設定'}</span>
        </p>
      </section>

      {resumeSession && resumeSession.index < resumeSession.cardIds.length && (
        <section className={`rounded-[28px] border p-5 bg-gradient-to-r from-blue-500/[0.08] via-violet-500/[0.05] to-transparent ${subContainerClass}`}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-[0.16em] text-blue-500">学習を中断中</p>
              <h3 className="mt-1 text-lg font-black text-slate-800 dark:text-slate-100">続きから学習できます</h3>
              <p className="mt-1 text-xs text-slate-500">
                残り {resumeSession.cardIds.length - resumeSession.index}枚 ・ {resumeSession.index + 1}枚目まで進行
              </p>
            </div>
            <button
              type="button"
              onClick={resumeStudySession}
              className="min-h-12 shrink-0 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-500"
            >
              学習を再開する
            </button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className={`p-5 rounded-[28px] border flex flex-col justify-between h-36 bg-gradient-to-br from-orange-50 via-white to-amber-50/80 ${subContainerClass}`}>
          <div className="flex items-center gap-2 text-[10px] font-bold tracking-wider text-slate-500">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500" /> 連続学習
          </div>
          <div className="flex items-end gap-1.5 my-2">
            <span className="text-4xl sm:text-5xl font-black bg-gradient-to-r from-orange-500 to-amber-500 bg-clip-text text-transparent">{streak}</span>
            <span className="text-xs font-bold text-slate-500 pb-1">日連続</span>
          </div>
          <p className="text-[9px] text-slate-500">今日も少しずつ続けましょう</p>
        </div>

        <div className={`p-5 rounded-[28px] border flex flex-col justify-between h-36 bg-gradient-to-br from-emerald-50 via-white to-teal-50/80 ${subContainerClass}`}>
          <div className="flex items-center gap-2 text-[10px] font-bold tracking-wider text-slate-500">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> 今日の目標
          </div>
          <div className="flex justify-between items-end my-1">
            <span className="text-4xl sm:text-5xl font-black bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text text-transparent">
              {progressPercent}%
            </span>
            <span className="text-[10px] font-mono text-slate-500 font-bold">
              {dailyMissions.studyCount} / {dailyGoal} 枚
            </span>
          </div>
          <div className={`w-full h-2 rounded-full overflow-hidden border border-transparent ${innerBoxClass}`}>
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      <section className={`overflow-hidden rounded-[28px] border bg-gradient-to-br from-cyan-500/[0.08] via-transparent to-emerald-500/[0.05] ${subContainerClass}`}>
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-cyan-600 dark:text-cyan-400">今日のおすすめ</p>
            <span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-xs font-bold text-cyan-700 dark:text-cyan-300">約{planMinutes}分</span>
          </div>
          <h3 className="mt-2 text-xl sm:text-2xl font-black tracking-tight text-slate-800 dark:text-slate-100">
            {plannedCards.length > 0 ? '復習カードから始めましょう' : '学習カードを追加しましょう'}
          </h3>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {plannedCards.length > 0
              ? `期限到来カード${studyPlan.dueSrsCount}枚・誤答の再確認${studyPlan.dueQuizCount}枚を優先し、残りは習得度の低いカードから学習します。`
              : 'カードを追加すると、今日の学習プランをここに表示します。'}
          </p>
          {topWeakCategory && (
            <p className="mt-2 text-xs font-bold text-rose-500">
              苦手カテゴリ「{topWeakCategory.category}」は誤答率 {topWeakCategory.wrongRate}%です。
            </p>
          )}

          <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
            <button
              onClick={() => plannedCards.length > 0 ? startLearningPlan(studyPlan.cardIds) : setActiveTab('manage')}
              className="min-h-12 rounded-xl bg-cyan-700 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-cyan-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500"
            >
              {plannedCards.length > 0 ? `${plannedCards.length}枚の学習を始める` : 'カードを追加する'}
            </button>
            {topWeakCategory && weakCategoryCards.length > 0 && (
              <button
                onClick={() => startLearningPlan(
                  weakCategoryCards.map((card) => card.id),
                  topWeakCategory.category,
                )}
                className="min-h-12 rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 text-sm font-bold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-300"
              >
                {topWeakCategory.category}を集中復習 ({weakCategoryCards.length}枚)
              </button>
            )}
            {plannedCards.length > 0 && <span className="text-xs text-slate-500">今日の目標 {plannedCards.length} / {dailyGoal} 枚</span>}
          </div>
        </div>
        {plannedCards.length > 0 && (
          <div className="grid grid-cols-2 border-t border-slate-200/70 dark:border-slate-700/70">
            <div className="px-5 py-3 sm:px-6">
              <p className="text-xs text-slate-500">復習待ち</p>
              <p className="mt-1 text-lg font-black text-slate-800 dark:text-slate-100">{plannedReviewCount}<span className="ml-1 text-xs font-medium text-slate-500">枚</span></p>
            </div>
            <div className="border-l border-slate-200/70 px-5 py-3 dark:border-slate-700/70 sm:px-6">
              <p className="text-xs text-slate-500">今日の学習カード</p>
              <p className="mt-1 text-lg font-black text-slate-800 dark:text-slate-100">{plannedCards.length}<span className="ml-1 text-xs font-medium text-slate-500">枚</span></p>
            </div>
          </div>
        )}
      </section>

      <section className={`rounded-[28px] border p-5 ${subContainerClass}`}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <p className="text-xs font-bold text-blue-500">毎日のミッション</p>
            <h3 className="mt-1 text-xl font-black tracking-tight">今日のルーティン</h3>
          </div>
          <div className="rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-xs font-bold text-blue-600 dark:text-blue-300">
            {routineProgress}% 完了
          </div>
        </div>

        <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-800">
          <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-500" style={{ width: `${routineProgress}%` }} />
        </div>

        <p className="mb-3 text-xs text-slate-500">
          苦手カード {weakCardsCount}枚 ・ 期限到来 {dueCardsCount}枚 ・ 誤答の復習 {studyPlan.dueQuizCount}枚
        </p>

        <div className="space-y-2">
          {routineTasks.map((task) => (
            <button
              key={task.label}
              onClick={() => {
                if (task.label.includes('クイズ')) {
                  setActiveTab('test');
                } else if (studyPlan.cardIds.length > 0) {
                  startLearningPlan(studyPlan.cardIds);
                } else {
                  setActiveTab('study');
                }
              }}
              className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition ${task.done ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200'}`}
            >
              <span className="flex items-center gap-2 text-sm font-bold">
                <span aria-hidden="true">{task.done ? '✓' : '○'}</span>
                {task.label}
              </span>
              <span className="shrink-0 text-xs font-bold">{task.done ? '完了' : '開始 →'}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="pt-2 grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          onClick={() => studyPlan.cardIds.length > 0
            ? startLearningPlan(studyPlan.cardIds)
            : setActiveTab('study')}
          className="min-h-[56px] p-4 rounded-2xl bg-gradient-to-r from-blue-700 to-cyan-600 text-white font-bold text-sm shadow-lg shadow-blue-500/20 hover:opacity-95 hover:-translate-y-0.5 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
        >
          <span>今日の復習を始める</span>
        </button>

        <button
          onClick={() => setActiveTab('manage')}
          className={`min-h-[56px] p-4 rounded-2xl border font-bold text-sm hover:shadow-lg hover:-translate-y-0.5 active:scale-[0.99] transition-all flex items-center justify-center gap-2 ${subContainerClass}`}
        >
          <span>カードを作成する</span>
        </button>
      </div>

      {dueCardsCount > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 sm:p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-600">復習待ち</p>
              <p className="mt-1 text-sm font-bold break-words">{cards.filter((card) => (card.interval ?? 1) <= 1 || card.repetition === 0).length}枚のカードが復習待ちです</p>
            </div>
            <button
              onClick={() => startLearningPlan(studyPlan.cardIds)}
              className="shrink-0 rounded-xl bg-amber-500 px-3 py-2 text-[10px] font-mono font-bold text-slate-950 transition hover:bg-amber-400 hover:-translate-y-0.5"
            >
              今すぐ開く
            </button>
          </div>
        </div>
      )}

      <section className={`p-5 rounded-[28px] border bg-gradient-to-br from-emerald-500/[0.03] via-transparent to-cyan-500/[0.04] ${subContainerClass}`}>
        <div className="flex justify-between items-center mb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-500">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> 今日のミニクイズ
          </div>
          {quickQuizStatus !== 'idle' && (
            <button onClick={generateQuickQuiz} className="text-xs font-bold text-blue-500 hover:text-blue-400 hover:underline transition">次の問題 →</button>
          )}
        </div>

        {cards.length < 4 || uniqueAnswerCount < 2 ? (
          <div className="py-4 text-center">
            <p className="text-[10px] text-slate-500 font-mono">
              {cards.length < 4 ? 'クイズを開始するには単語を4枚以上登録してください' : '異なる答えのカードを2種類以上用意してください'}
            </p>
          </div>
        ) : quickQuizCard && (
          <div className="space-y-3">
            <div className={`p-4 rounded-xl border font-mono text-center transition-all ${innerBoxClass} ${quickQuizStatus === 'correct' ? 'border-green-500/50 bg-green-500/5' : quickQuizStatus === 'wrong' ? 'border-red-500/50 bg-red-500/5' : ''}`}>
              <span className="text-[9px] text-slate-500 block mb-1">
                {quickQuizStatus === 'correct' ? '正解！' : quickQuizStatus === 'wrong' ? 'もう一度覚え直そう' : 'この単語の意味は？'}
              </span>
              <span className="text-sm font-black text-slate-800 tracking-wide uppercase">
                {quickQuizCard.front}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {quickQuizOptions.map((option, idx) => {
                const isCorrectOption = option === quickQuizCard.back;
                const isSelected = selectedOption === option;

                let btnClass = innerBoxClass;
                if (quickQuizStatus !== 'idle') {
                  if (isCorrectOption) btnClass = 'border-green-500 bg-green-500/20 text-green-400 font-bold';
                  else if (isSelected) btnClass = 'border-red-500 bg-red-500/20 text-red-400';
                  else btnClass = 'opacity-40 border-slate-800';
                }

                return (
                  <button
                    key={idx}
                    disabled={quickQuizStatus !== 'idle'}
                    onClick={() => {
                      setSelectedOption(option);
                      if (option === quickQuizCard.back) {
                        setQuickQuizStatus('correct');
                        speak('正解です');
                      } else {
                        setQuickQuizStatus('wrong');
                        speak('不正解です');
                      }
                    }}
                    className={`min-h-[52px] p-2.5 rounded-xl border text-[11px] font-medium text-left transition-all active:scale-[0.98] ${btnClass}`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="truncate">{option}</span>
                      {quickQuizStatus !== 'idle' && isCorrectOption && <span aria-label="正解">✓</span>}
                    </div>
                  </button>
                );
              })}
            </div>

            {quickQuizStatus !== 'idle' && quickQuizCard.example && (
              <p className="text-[10px] text-slate-500 italic text-center animate-in fade-in duration-500">
                例文: {quickQuizCard.example}
              </p>
            )}
          </div>
        )}
      </section>

      <section className={`p-5 rounded-2xl border ${subContainerClass}`}>
        <div className="flex justify-between items-center mb-3">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-red-500">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" /> 復習が必要
          </div>
          <span className="text-xs font-bold tabular-nums bg-red-500/10 text-red-500 border border-red-500/20 px-2.5 py-1 rounded-full">
            {cards.filter((c) => (c.interval ?? 1) <= 1 || c.repetition === 0).length} 枚
          </span>
        </div>

        {cards.filter((c) => (c.interval ?? 1) <= 1 || c.repetition === 0).length > 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">
              忘れる前に復習して、覚えたことを定着させましょう。
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {cards.filter((c) => (c.interval ?? 1) <= 1 || c.repetition === 0).slice(0, 3).map((card, idx) => (
                <div key={idx} className={`p-2.5 rounded-xl border text-center font-mono ${innerBoxClass}`}>
                  <div className="text-xs font-bold text-slate-800 truncate">{card.front}</div>
                  <div className="text-[9px] text-slate-500 truncate mt-0.5">{card.back}</div>
                </div>
              ))}
            </div>

            <button
              onClick={() => {
                setSelectedCategory('All');
                setActiveTab('study');
              }}
              className="w-full mt-2 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-xl text-[11px] font-mono font-bold tracking-wider transition flex items-center justify-center gap-2 uppercase"
            >
              <span>🎯 苦手な単語を今すぐ集中復習</span>
            </button>
          </div>
        ) : (
          <div className="text-center py-4">
            <span className="text-xl block mb-1">🎉</span>
            <p className="text-sm text-emerald-500 font-bold">復習するカードはありません</p>
            <p className="text-[10px] text-slate-500 mt-0.5">現在、復習が必要な単語はありません。素晴らしい記憶力です！</p>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-blue-500 px-1">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" /> おすすめの単語帳
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PRESET_DECKS.map((deck) => (
            <div key={deck.id} className={`p-5 rounded-2xl border flex flex-col justify-between shadow-xs transition-all hover:scale-[1.01] ${subContainerClass}`}>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xl">{deck.icon}</span>
                  <span className="text-xs font-bold tabular-nums text-purple-500 bg-purple-500/10 border border-purple-500/20 px-2.5 py-1 rounded-full">
                    {deck.cards.length} 枚
                  </span>
                </div>
                <h4 className="text-sm font-black tracking-tight text-slate-800">{deck.title}</h4>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{deck.description}</p>
              </div>

              <div className="mt-4">
                <button
                  onClick={() => { void onAddPresetDeck(deck); }}
                  className="min-h-[52px] w-full py-2 bg-slate-900 hover:bg-slate-850 text-slate-300 font-mono font-bold text-[11px] tracking-wide rounded-xl border border-slate-800 transition active:scale-[0.98]"
                >
                  📥 このパックを追加してすぐ学習する
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
