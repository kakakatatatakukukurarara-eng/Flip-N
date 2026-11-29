import React from 'react';
import { motion } from 'framer-motion';
import type { Card, QuizAttempt } from '../types';
import { getLocalDateString, summarizeWeakCards } from '../lib/studyGame';
import { getQuizReviewSchedule, type AdaptiveStudyPlan } from '../lib/quizReview';
import type { QuizHistorySyncStatus } from '../hooks/useQuizHistory';

interface DashboardTabContentProps {
  cards: Card[];
  streak: number;
  subContainerClass: string;
  isDark: boolean;
  dailyMissions: {
    studyCount: number;
    testCompleted: boolean;
    speakCompleted: boolean;
  };
  studyLogs: Record<string, number>;
  theme: 'dark' | 'light';
  setShowShareModal: (value: boolean) => void;
  mastery: number;
  mainTabMasteredCards: number;
  deckProgress: Array<{ deckId: string | null; title: string; total: number; mastered: number; due: number }>;
  studyPlan: AdaptiveStudyPlan<Card>;
  quizAttempts: QuizAttempt[];
  quizSyncStatus: QuizHistorySyncStatus;
  onReviewWrongCards: (cardIds: number[], category?: string) => void;
}

export default function DashboardTabContent({
  cards,
  streak,
  subContainerClass,
  isDark,
  dailyMissions,
  studyLogs,
  theme,
  setShowShareModal,
  mastery,
  mainTabMasteredCards,
  deckProgress,
  studyPlan,
  quizAttempts,
  quizSyncStatus,
  onReviewWrongCards,
}: DashboardTabContentProps) {
  const now = new Date();
  const dailyProgressPercent = Math.min(100, Math.round((dailyMissions.studyCount / 10) * 100));
  const weeklyActivity = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const dateKey = getLocalDateString(date);
    return {
      day: date.toLocaleDateString('ja-JP', { weekday: 'short' }),
      count: studyLogs[dateKey] || 0,
      dateKey,
    };
  });
  const weeklyMax = Math.max(...weeklyActivity.map((item) => item.count), 1);
  const quizAccuracy = quizAttempts.length > 0
    ? Math.round((quizAttempts.filter((attempt) => attempt.isCorrect).length / quizAttempts.length) * 100)
    : null;
  const [analyticsDays, setAnalyticsDays] = React.useState<7 | 30>(7);
  const currentDeckCardIds = new Set(cards.map((card) => card.id));
  const analyticsNow = new Date(now);
  analyticsNow.setHours(0, 0, 0, 0);
  const reviewSchedule = getQuizReviewSchedule(quizAttempts, Array.from(currentDeckCardIds));
  const dueReviews = reviewSchedule.filter((review) => Date.parse(review.dueAt) <= now.getTime());
  const analyticsDaysData = Array.from({ length: analyticsDays }, (_, index) => {
    const date = new Date(analyticsNow);
    date.setDate(date.getDate() - (analyticsDays - index - 1));
    const dateKey = getLocalDateString(date);
    const dayAttempts = quizAttempts.filter((attempt) => {
      const answeredAt = Date.parse(attempt.answeredAt);
      return Number.isFinite(answeredAt) && getLocalDateString(new Date(answeredAt)) === dateKey;
    });
    const correctCount = dayAttempts.filter((attempt) => attempt.isCorrect).length;
    return {
      date,
      dateKey,
      count: dayAttempts.length,
      accuracy: dayAttempts.length > 0 ? Math.round((correctCount / dayAttempts.length) * 100) : null,
      label: analyticsDays === 7
        ? date.toLocaleDateString('ja-JP', { weekday: 'short' })
        : index % 5 === 0 || index === analyticsDays - 1
          ? `${date.getMonth() + 1}/${date.getDate()}`
          : '',
    };
  });
  const periodAttempts = analyticsDaysData.reduce((total, item) => total + item.count, 0);
  const periodCorrect = analyticsDaysData.reduce((total, item) => (
    total + quizAttempts.filter((attempt) => {
      const answeredAt = Date.parse(attempt.answeredAt);
      return Number.isFinite(answeredAt) &&
        getLocalDateString(new Date(answeredAt)) === item.dateKey &&
        attempt.isCorrect;
    }).length
  ), 0);
  const periodAccuracy = periodAttempts > 0 ? Math.round((periodCorrect / periodAttempts) * 100) : null;
  const categoryStats = new Map<string, { total: number; wrong: number }>();
  for (const attempt of quizAttempts) {
    if (!currentDeckCardIds.has(attempt.cardId)) continue;
    const category = attempt.category?.trim() || 'General';
    const stats = categoryStats.get(category) ?? { total: 0, wrong: 0 };
    stats.total += 1;
    if (!attempt.isCorrect) stats.wrong += 1;
    categoryStats.set(category, stats);
  }
  const weakCategories = Array.from(categoryStats, ([category, stats]) => ({ category, ...stats }))
    .filter((stats) => stats.wrong > 0)
    .sort((left, right) => (right.wrong / right.total) - (left.wrong / left.total) || right.wrong - left.wrong)
    .slice(0, 5);
  const weakCards = summarizeWeakCards(cards, quizAttempts, 5)
    .filter((card) => card.wrongCount > 0);
  const forecastStart = new Date(now);
  forecastStart.setHours(0, 0, 0, 0);
  const reviewForecast = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(forecastStart);
    date.setDate(date.getDate() + index);
    const dateKey = getLocalDateString(date);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);
    const cardIds = new Set<number>();

    for (const card of cards) {
      if (!card.next_review_at) {
        if (index === 0) cardIds.add(card.id);
        continue;
      }
      const dueAt = Date.parse(card.next_review_at);
      if (!Number.isFinite(dueAt)) continue;
      if (index === 0 && dueAt <= endOfDay.getTime()) cardIds.add(card.id);
      if (index > 0 && getLocalDateString(new Date(dueAt)) === dateKey) cardIds.add(card.id);
    }

    for (const review of reviewSchedule) {
      const dueAt = Date.parse(review.dueAt);
      if (Number.isFinite(dueAt) && getLocalDateString(new Date(dueAt)) === dateKey) {
        cardIds.add(review.cardId);
      }
    }

    return {
      date,
      dateKey,
      count: cardIds.size,
      label: index === 0
        ? '今日'
        : date.toLocaleDateString('ja-JP', { weekday: 'short' }),
    };
  });
  const forecastMax = Math.max(...reviewForecast.map((item) => item.count), 1);

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex-1 min-w-0 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-[10px] font-mono font-bold tracking-[0.2em] text-blue-500 uppercase">Learning analytics</p>
          <h2 className="text-3xl sm:text-4xl font-black tracking-[-0.06em] mt-1">学習の進み具合</h2>
          <p className="text-xs text-slate-400 mt-1">デッキごとの習得状況と、最近の学習活動を確認できます。</p>
        </div>
        <button
          onClick={() => setShowShareModal(true)}
          className="sm:w-auto px-4 py-2.5 bg-gradient-to-r from-pink-500 via-violet-500 to-purple-600 hover:from-pink-400 hover:via-violet-400 hover:to-purple-500 text-white font-mono font-bold text-xs rounded-2xl shadow-[0_18px_30px_-18px_rgba(168,85,247,0.8)] transition flex items-center justify-center gap-2 uppercase tracking-wider"
        >
          📸 実績をシェア
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className={`min-w-0 p-5 rounded-3xl border text-center shadow-sm transition hover:-translate-y-0.5 ${subContainerClass}`}>
          <span className="text-[9px] font-mono font-bold text-slate-500 tracking-wider block uppercase mb-1">Total Deck Size</span>
          <span className="text-2xl font-black tracking-tight">{cards.length}</span>
          <span className="text-[8px] font-mono text-slate-400 block mt-0.5">CARDS INSTALLED</span>
        </div>
        <div className={`min-w-0 p-5 rounded-3xl border text-center shadow-sm transition hover:-translate-y-0.5 ${subContainerClass}`}>
          <span className="text-[9px] font-mono font-bold text-slate-500 tracking-wider block uppercase mb-1">Mastery Rate</span>
          <span className="text-2xl font-black tracking-tight text-blue-400">{mastery}%</span>
          <span className="text-[8px] font-mono text-slate-400 block mt-0.5">{mainTabMasteredCards} CARDS MASTERED</span>
        </div>
        <div className={`min-w-0 p-5 rounded-3xl border text-center shadow-sm transition hover:-translate-y-0.5 ${subContainerClass}`}>
          <span className="text-[9px] font-mono font-bold text-slate-500 tracking-wider block uppercase mb-1">Current Streak</span>
          <span className="text-2xl font-black tracking-tight text-orange-500">{streak} 🔥</span>
          <span className="text-[8px] font-mono text-slate-400 block mt-0.5">DAYS LEARNING IN A ROW</span>
        </div>
        <div className={`min-w-0 p-5 rounded-3xl border text-center shadow-sm transition hover:-translate-y-0.5 ${subContainerClass}`}>
          <span className="text-[9px] font-mono font-bold text-slate-500 tracking-wider block uppercase mb-1">Quiz Accuracy (Last 100)</span>
          <span className="text-2xl font-black tracking-tight text-emerald-500">{quizAccuracy === null ? '--' : `${quizAccuracy}%`}</span>
          <span className="text-[8px] font-mono text-slate-400 block mt-0.5">{quizAttempts.length} ANSWERS RECORDED</span>
        </div>
      </div>

      <div className={`rounded-2xl border p-4 shadow-sm ${subContainerClass}`}>
        <div className="flex min-w-0 flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[9px] font-mono font-bold tracking-[0.2em] uppercase text-amber-500">Focus today</p>
            <p className="mt-1 text-sm font-bold break-words">
              {studyPlan.cardIds.length > 0
                ? `今日の統合復習キューは${studyPlan.cardIds.length}枚です（期限到来 ${studyPlan.dueCardIds.length}枚）`
                : '復習候補はありません。順調です。'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs font-mono">
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-emerald-400">{dailyProgressPercent}%</span>
            <span className="text-slate-500">今日の進捗</span>
          </div>
        </div>
        {studyPlan.cardIds.length > 0 && (
          <button
            type="button"
            onClick={() => onReviewWrongCards(studyPlan.cardIds)}
            className="mt-4 min-h-11 rounded-xl bg-cyan-700 px-5 text-xs font-bold text-white transition hover:bg-cyan-600"
          >
            今日の統合プランを始める ({studyPlan.cardIds.length}枚)
          </button>
        )}
      </div>

      <section className={`min-w-0 rounded-2xl border p-5 ${subContainerClass}`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">誤答カードの復習プラン</h3>
            <p className="mt-1 text-[10px] text-slate-500">連続誤答に応じて1・3・7日後に再出題します。クイズで正解すると予定から外れます。</p>
          </div>
          <span className="text-xs font-mono text-slate-500">期限到来 {dueReviews.length} / 予定中 {reviewSchedule.length - dueReviews.length}</span>
        </div>
        {reviewSchedule.length > 0 && (
          <>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => onReviewWrongCards(reviewSchedule.map((review) => review.cardId))}
                className="min-h-10 rounded-xl border border-rose-500/30 px-4 text-xs font-bold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-300"
              >
                誤答すべてを復習する
              </button>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {reviewSchedule.slice(0, 6).map((review) => {
                const isDue = Date.parse(review.dueAt) <= now.getTime();
                return (
                  <div key={review.cardId} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200/70 px-3 py-2 dark:border-slate-700/70">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{review.front}</p>
                      <p className="mt-0.5 text-[10px] text-slate-500">{review.category} ・ 連続誤答 {review.consecutiveWrongAnswers}回</p>
                    </div>
                    <time className={`shrink-0 text-[10px] font-bold ${isDue ? 'text-rose-500' : 'text-slate-500'}`} dateTime={review.dueAt}>
                      {isDue ? '復習期限' : new Date(review.dueAt).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })}
                    </time>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-t border-slate-200/70 pt-4 dark:border-slate-700/70">
          <div>
            <h3 className="text-sm font-bold">クイズの正誤履歴</h3>
            <p className="mt-1 text-[10px] text-slate-500">
              {quizSyncStatus === 'local'
                ? '直近100問をこの端末のブラウザーに保存しています。'
                : quizSyncStatus === 'syncing'
                  ? 'クイズ履歴をSupabaseと同期しています。'
                  : quizSyncStatus === 'synced'
                    ? 'クイズ履歴はアカウントに同期されています。'
                    : '同期できませんでした。履歴はこの端末に保存されています。'}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">正解 {quizAttempts.filter((attempt) => attempt.isCorrect).length} / {quizAttempts.length}</span>
        </div>
        {quizAttempts.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500 dark:border-slate-700">クイズに回答すると、ここに正誤と回答内容が表示されます。</p>
        ) : (
          <div className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-1">
            {quizAttempts.slice(0, 20).map((attempt) => (
              <article key={attempt.id} className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-200/70 p-3 dark:border-slate-700/70">
                <span className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold ${attempt.isCorrect ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'}`}>
                  {attempt.isCorrect ? '正解' : '不正解'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="break-words text-xs font-bold">{attempt.question}</p>
                    <time className="shrink-0 text-[10px] text-slate-500" dateTime={attempt.answeredAt}>
                      {new Date(attempt.answeredAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </time>
                  </div>
                  <p className="mt-1 break-words text-[11px] text-slate-500">
                    あなたの回答: <span className="font-medium text-slate-700 dark:text-slate-300">{attempt.userAnswer}</span>
                    {!attempt.isCorrect && <> ・ 正解: <span className="font-bold text-emerald-600 dark:text-emerald-400">{attempt.correctAnswer}</span></>}
                  </p>
                  <p className="mt-1 text-[9px] text-slate-400">{attempt.category || 'General'} ・ {attempt.mode === 'choice4' ? '4択' : attempt.mode === 'typing' ? '入力' : '○ / ✕'}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={`grid min-w-0 gap-4 lg:grid-cols-2`}>
        <div className={`min-w-0 rounded-2xl border p-5 ${subContainerClass}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold">正答率の推移</h3>
              <p className="mt-1 text-[10px] text-slate-500">{periodAttempts}問中 {periodCorrect}問正解</p>
            </div>
            <div className="flex items-center rounded-lg border border-slate-200 p-0.5 dark:border-slate-700" aria-label="集計期間">
              {([7, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  aria-pressed={analyticsDays === days}
                  onClick={() => setAnalyticsDays(days)}
                  className={`min-h-8 rounded-md px-2.5 text-[10px] font-bold transition ${analyticsDays === days ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
                >
                  {days}日
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-black text-emerald-500">{periodAccuracy === null ? '--' : `${periodAccuracy}%`}</span>
            <span className="text-[10px] text-slate-500">直近{analyticsDays}日の正答率</span>
          </div>
          <div className="mt-4 flex h-28 items-end gap-1.5" role="img" aria-label={`直近${analyticsDays}日のクイズ正答率`}>
            {analyticsDaysData.map((item) => (
              <div key={item.dateKey} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${item.dateKey}: ${item.accuracy === null ? '回答なし' : `${item.accuracy}%`} (${item.count}問)`}>
                <div className="flex h-20 w-full items-end overflow-hidden rounded-t bg-slate-200/70 dark:bg-slate-800">
                  <div
                    className={`w-full rounded-t transition-all ${item.accuracy === null ? 'bg-slate-400/50' : item.accuracy >= 80 ? 'bg-emerald-500' : item.accuracy >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
                    style={{ height: `${Math.max(item.accuracy ?? 0, 4)}%` }}
                  />
                </div>
                <span className="h-3 whitespace-nowrap text-[8px] text-slate-500">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={`min-w-0 rounded-2xl border p-5 ${subContainerClass}`}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold">苦手カテゴリー</h3>
              <p className="mt-1 text-[10px] text-slate-500">現在のデッキの直近100回答から集計</p>
            </div>
            <span className="text-[10px] text-slate-500">誤答率</span>
          </div>
          {weakCategories.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700">まだ誤答データがありません。</p>
          ) : (
            <div className="mt-4 space-y-3">
              {weakCategories.map(({ category, total, wrong }) => {
                const wrongRate = Math.round((wrong / total) * 100);
                return (
                  <div key={category}>
                    <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                      <span className="min-w-0 truncate font-bold">{category}</span>
                      <span className="shrink-0 font-mono text-rose-500">{wrongRate}% ・ {wrong}/{total}問</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div className="h-full rounded-full bg-rose-500" style={{ width: `${wrongRate}%` }} />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const cardIds = cards
                          .filter((card) => (card.category?.trim() || 'General') === category)
                          .map((card) => card.id);
                        if (cardIds.length > 0) onReviewWrongCards(cardIds, category);
                      }}
                      className="mt-2 min-h-9 w-full rounded-lg border border-rose-500/30 px-3 text-[10px] font-bold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-300"
                    >
                      このカテゴリを集中復習
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className={`grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]`}>
        <div className={`min-w-0 rounded-2xl border p-5 ${subContainerClass}`}>
          <div>
            <h3 className="text-sm font-bold">復習負荷予測</h3>
            <p className="mt-1 text-[10px] text-slate-500">SRSカードと誤答復習予定をまとめた、今後7日間の件数です。</p>
          </div>
          <div className="mt-5 flex h-32 items-end gap-2" role="img" aria-label="今後7日間の復習負荷予測">
            {reviewForecast.map((item) => (
              <div key={item.dateKey} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${item.dateKey}: ${item.count}枚`}>
                <span className="text-[10px] font-bold text-slate-500">{item.count}</span>
                <div className="flex h-20 w-full items-end rounded-t-lg bg-slate-200/70 dark:bg-slate-800">
                  <div
                    className={`w-full rounded-t-lg transition-all ${item.count === 0 ? 'bg-slate-400/40' : item.count === forecastMax ? 'bg-cyan-500' : 'bg-blue-500/70'}`}
                    style={{ height: `${item.count === 0 ? 4 : Math.max(12, Math.round((item.count / forecastMax) * 100))}%` }}
                  />
                </div>
                <span className="text-[9px] font-bold text-slate-500">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={`min-w-0 rounded-2xl border p-5 ${subContainerClass}`}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold">要復習カード</h3>
              <p className="mt-1 text-[10px] text-slate-500">クイズの誤答が多いカードを優先表示</p>
            </div>
            {weakCards.length > 0 && <span className="text-[10px] text-slate-500">上位{weakCards.length}枚</span>}
          </div>
          {weakCards.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700">まだ復習候補はありません。</p>
          ) : (
            <div className="mt-4 space-y-2">
              {weakCards.map((card) => (
                <button
                  key={card.cardId}
                  type="button"
                  onClick={() => onReviewWrongCards([card.cardId])}
                  className="flex min-h-12 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200/70 px-3 py-2 text-left transition hover:border-rose-400/50 hover:bg-rose-500/5 dark:border-slate-700/70"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold">{card.front}</span>
                    <span className="mt-0.5 block truncate text-[9px] text-slate-500">{card.category} ・ 誤答{card.wrongCount}回</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-rose-500/10 px-2 py-1 text-[10px] font-bold text-rose-500">誤答率{card.accuracy}%</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className={`min-w-0 p-5 rounded-2xl border ${subContainerClass}`}>
        <h3 className="text-xs font-bold font-mono tracking-widest text-blue-500 mb-4 uppercase">DECK PROGRESS</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
          {deckProgress.length === 0 ? (
            <p className="text-xs text-slate-400">まだデッキにカードがありません。</p>
          ) : deckProgress.map((deck) => {
            const progress = deck.total > 0 ? Math.round((deck.mastered / deck.total) * 100) : 0;
            return (
              <div key={deck.deckId || 'unassigned'}>
                <div className="flex min-w-0 items-center justify-between gap-3 text-xs font-bold mb-1.5">
                  <span className="min-w-0 truncate">{deck.title}</span>
                  <span className="shrink-0 text-slate-400 font-mono">{progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
                </div>
                <div className="flex gap-3 mt-1 text-[10px] text-slate-500 font-mono">
                  <span>{deck.mastered}/{deck.total} mastered</span>
                  <span>{deck.due} due today</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-6 items-stretch">
      <div className={`min-w-0 min-h-[19rem] p-6 rounded-2xl border ${subContainerClass} space-y-4 flex flex-col`}>
        <div className="flex justify-between items-center">
          <div className="space-y-0.5">
            <h3 className="text-xs font-bold font-mono tracking-widest text-blue-500 uppercase">🎯 DAILY MISSIONS</h3>
            <p className="text-[11px] text-slate-400">毎日の学習目標を確認しましょう。</p>
          </div>
        </div>

        <div className="space-y-3 font-mono flex-1 flex flex-col justify-center">
          <div className="flex items-center justify-between text-xs">
            <span className={dailyMissions.studyCount >= 10 ? 'text-green-400 line-through' : 'text-slate-300'}>
              {dailyMissions.studyCount >= 10 ? '✅' : '⚡'} カードを10枚学習する
            </span>
            <span className="text-slate-500 text-[11px]">{dailyMissions.studyCount} / 10</span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className={dailyMissions.testCompleted ? 'text-green-400 line-through' : 'text-slate-300'}>
              {dailyMissions.testCompleted ? '✅' : '⚡'} クイズテストに1回挑戦する
            </span>
            <span className="text-slate-500 text-[11px]">{dailyMissions.testCompleted ? '1 / 1' : '0 / 1'}</span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className={dailyMissions.speakCompleted ? 'text-green-400 line-through' : 'text-slate-300'}>
              {dailyMissions.speakCompleted ? '✅' : '⚡'} 音声チェックを1回以上試す
            </span>
            <span className="text-slate-500 text-[11px]">{dailyMissions.speakCompleted ? '1 / 1' : '0 / 1'}</span>
          </div>
        </div>
      </div>

      <div className={`min-w-0 min-h-[19rem] p-6 rounded-2xl border ${theme === 'dark' ? 'bg-zinc-900/50 border-zinc-800' : 'bg-white border-zinc-200'} shadow-sm`}>
        <div className="flex items-center gap-2 mb-4">
          <svg className="w-5 h-5 text-emerald-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <h3 className="font-bold tracking-tight text-sm">学習ヒートマップ (直近12週間)</h3>
        </div>

        <div className="grid grid-cols-7 gap-1.5 p-1 w-full">
          {Array.from({ length: 84 }).map((_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (83 - i));
            const dateStr = getLocalDateString(d);
            const count = studyLogs[dateStr] || 0;

            let bgClass = theme === 'dark' ? 'bg-zinc-800/60' : 'bg-zinc-100';
            if (count > 0 && count <= 3) bgClass = 'bg-emerald-900/40 text-emerald-400';
            if (count > 3 && count <= 10) bgClass = 'bg-emerald-700/60 text-emerald-300';
            if (count > 10) bgClass = 'bg-emerald-500 text-white';

            return (
              <div
                key={i}
                className={`aspect-square w-full max-w-[18px] rounded-sm sm:rounded-[3px] ${bgClass} transition-all duration-300 hover:scale-125 cursor-pointer relative group justify-self-center`}
                title={`${dateStr}: ${count}問学習`}
              >
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:block bg-zinc-950 text-white text-[10px] py-1 px-2 rounded font-mono whitespace-nowrap z-50 shadow-xl border border-zinc-800">
                  {dateStr} ({count}問)
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex justify-end items-center gap-1.5 mt-3 text-[10px] text-zinc-500 font-mono">
          <span>Less</span>
          <div className={`w-2.5 h-2.5 rounded-sm ${theme === 'dark' ? 'bg-zinc-800' : 'bg-zinc-100'}`}></div>
          <div className="w-2.5 h-2.5 rounded-sm bg-emerald-900/40"></div>
          <div className="w-2.5 h-2.5 rounded-sm bg-emerald-700/60"></div>
          <div className="w-2.5 h-2.5 rounded-sm bg-emerald-500"></div>
          <span>More</span>
        </div>
      </div>
      </div>

      <div className={`border rounded-2xl p-5 ${subContainerClass}`}>
        <h3 className="text-xs font-bold font-mono tracking-widest text-slate-400 mb-6">WEEKLY LEARNING ACTIVITY</h3>

        <div className="h-36 flex items-end justify-between gap-2.5 px-1 pt-4">
          {weeklyActivity.map((item, index) => (
            <div key={index} className="flex-1 flex flex-col items-center gap-2 group relative">
              <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-7 bg-slate-800 text-white border border-slate-700 text-[9px] font-mono px-1.5 py-0.5 rounded shadow-xl z-10 pointer-events-none">
                {item.dateKey}: {item.count}枚
              </div>
              <div className={`w-full rounded-t-md relative overflow-hidden h-full flex items-end ${isDark ? 'bg-slate-800/40' : 'bg-slate-200/50'}`}>
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.5, delay: index * 0.04 }}
                  style={{ height: `${Math.max(item.count > 0 ? (item.count / weeklyMax) * 100 : 4, 4)}%` }}
                  className={`w-full origin-bottom rounded-t-md ${index === weeklyActivity.length - 1 ? 'bg-gradient-to-t from-blue-600 to-cyan-400 shadow-[0_0_10px_rgba(59,130,246,0.4)]' : isDark ? 'bg-slate-700 group-hover:bg-slate-600' : 'bg-slate-400 group-hover:bg-slate-500'}`}
                />
              </div>
              <span className={`text-[10px] font-mono ${index === weeklyActivity.length - 1 ? 'text-blue-500 font-bold' : 'text-slate-500'}`}>{item.day}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
