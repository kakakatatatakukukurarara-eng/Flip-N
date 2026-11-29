// src/components/QuizContainer.tsx
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Card } from '../types';

type QuizMode = 'choice4' | 'typing' | 'boolean';

interface QuizContainerProps {
    cards: Card[];
    isDark: boolean;
    testTimer: string;
    quizMode: QuizMode;
    setQuizMode: (mode: QuizMode) => void;
    quizIndex: number;
    quizScore: number;
    quizWrongCardIds: number[];
    quizOptions: string[];
    quizSelected: string | null;
    typingAnswer: string;
    setTypingAnswer: (val: string) => void;
    isTypingCorrect: boolean | null;
    booleanCurrentDisplay: { text: string; isCorrectOption: boolean };
    booleanSelected: 'yes' | 'no' | null;
    timeLeft: number;
    startQuiz: () => void;
    handleChoice4Answer: (option: string) => void;
    handleTypingSubmit: (answer: string) => void;
    handleBooleanAnswer: (choice: 'yes' | 'no') => void;
    onReviewWrongCards: (cardIds: number[]) => void;
}

export default function QuizContainer({
    cards,
    isDark,
    testTimer,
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
    onReviewWrongCards,
}: QuizContainerProps) {

    const subContainerClass = isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-100 shadow-xl shadow-slate-200/30 rounded-3xl';
    const inputBgClass = isDark ? 'bg-slate-900 text-slate-100 border-slate-700' : 'bg-slate-50 text-slate-800 border-slate-200/60 focus:bg-white focus:border-slate-300';

    const isAnswered =
        (quizMode === 'choice4' && quizSelected !== null) ||
        (quizMode === 'typing' && isTypingCorrect !== null) ||
        (quizMode === 'boolean' && booleanSelected !== null);

    const isCurrentCorrect =
        (quizMode === 'choice4' && quizSelected === cards[quizIndex]?.back) ||
        (quizMode === 'typing' && isTypingCorrect === true) ||
        (quizMode === 'boolean' && (
            (booleanSelected === 'yes' && booleanCurrentDisplay.isCorrectOption) ||
            (booleanSelected === 'no' && !booleanCurrentDisplay.isCorrectOption)
        ));

    const maxSeconds = parseInt(testTimer, 10) || 10;
    const timerPercentage = testTimer !== 'none' && maxSeconds > 0 ? (timeLeft / maxSeconds) * 100 : 0;
    const accuracy = cards.length > 0 ? Math.round((quizScore / cards.length) * 100) : 0;
    const wrongCards = cards.filter((card) => quizWrongCardIds.includes(card.id));

    if (!cards || cards.length < 4) {
        return (
            <main className="flex-grow flex flex-col items-center justify-center p-4 sm:p-6 max-w-sm w-full mx-auto relative z-10">
                <div className={`w-full p-8 text-center border font-sans text-xs font-semibold text-slate-400 ${subContainerClass}`}>
                    クイズを開始するには最低4枚のカードが必要です。
                </div>
            </main>
        );
    }

    return (
        <main className="flex-grow flex flex-col items-center justify-center p-4 sm:p-6 max-w-xl w-full mx-auto relative z-10 space-y-6">

            {/* 🌟 モードセレクター（メリハリを出しつつクリーンに） */}
            {quizIndex < cards.length && (
                <div className={`w-full p-1 rounded-2xl flex border ${isDark ? 'bg-slate-950 border-slate-900' : 'bg-slate-50 border-slate-200/40'}`}>
                    {[
                        { id: 'choice4' as const, label: '選択' },
                        { id: 'typing' as const, label: '入力' },
                        { id: 'boolean' as const, label: '○ / ✕' }
                    ].map((mode) => (
                        <button
                            key={mode.id}
                            disabled={isAnswered}
                            onClick={() => setQuizMode(mode.id)}
                            className={`flex-1 py-2 rounded-xl text-[12px] font-bold tracking-tight transition-all duration-200 ${quizMode === mode.id
                                    ? isDark ? 'bg-slate-800 text-slate-100' : 'bg-white text-slate-800 shadow-xs border border-slate-200/30'
                                    : 'text-slate-400/90 hover:text-slate-600'
                                }`}
                        >
                            {mode.label}
                        </button>
                    ))}
                </div>
            )}

            {quizIndex >= cards.length ? (
                /* 🏆 テスト完了画面 */
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`w-full overflow-hidden rounded-3xl border text-center ${subContainerClass}`}>
                    <div className="border-b border-slate-200/70 px-6 py-7 dark:border-slate-800">
                        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-2xl">✦</span>
                        <p className="mt-3 text-[10px] font-bold tracking-[0.18em] text-amber-500">QUIZ COMPLETED</p>
                        <h4 className="mt-1 text-2xl font-black text-slate-800 dark:text-slate-100">
                            {accuracy >= 80 ? 'よくできました！' : accuracy >= 50 ? 'あと少しで定着です' : '復習してもう一度'}
                        </h4>
                        <p className="mt-2 text-xs text-slate-500">{cards.length}問中 {quizScore}問正解</p>
                    </div>

                    <div className="grid grid-cols-2 divide-x divide-slate-200/70 border-b border-slate-200/70 dark:divide-slate-800 dark:border-slate-800">
                        <div className="px-4 py-5">
                            <p className="text-[9px] font-bold tracking-wider text-slate-500">正答率</p>
                            <p className={`mt-1 text-3xl font-black ${accuracy >= 80 ? 'text-emerald-500' : accuracy >= 50 ? 'text-amber-500' : 'text-rose-500'}`}>{accuracy}%</p>
                        </div>
                        <div className="px-4 py-5">
                            <p className="text-[9px] font-bold tracking-wider text-slate-500">苦手カード</p>
                            <p className="mt-1 text-3xl font-black text-rose-500">{wrongCards.length}</p>
                        </div>
                    </div>

                    {wrongCards.length > 0 ? (
                        <div className="px-5 py-5 text-left">
                            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">今回の苦手カード</p>
                            <div className="mt-3 space-y-2">
                                {wrongCards.slice(0, 5).map((card) => (
                                    <div key={card.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200/70 px-3 py-2.5 dark:border-slate-800">
                                        <div className="min-w-0">
                                            <p className="truncate text-xs font-bold">{card.front}</p>
                                            <p className="mt-0.5 truncate text-[10px] text-slate-500">{card.back}</p>
                                        </div>
                                        <span className="shrink-0 rounded-full bg-rose-500/10 px-2 py-1 text-[9px] font-bold text-rose-500">復習候補</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <p className="px-5 py-5 text-xs font-bold text-emerald-500">今回の苦手カードはありません！</p>
                    )}

                    <div className="flex flex-col gap-2 px-5 pb-6 sm:flex-row">
                        {wrongCards.length > 0 && (
                            <button
                                type="button"
                                onClick={() => onReviewWrongCards(wrongCards.map((card) => card.id))}
                                className="min-h-12 flex-1 rounded-xl border border-rose-500/30 text-xs font-bold text-rose-500 transition hover:bg-rose-500/10"
                            >
                                苦手カードを復習する
                            </button>
                        )}
                        <button onClick={startQuiz} className="min-h-12 flex-1 rounded-xl bg-slate-800 px-5 text-xs font-bold text-white transition hover:bg-slate-700">
                            もう一度挑戦する
                        </button>
                    </div>
                </motion.div>
            ) : (
                <div className="w-full space-y-5">

                    {/* 上部ステータス */}
                    <div className="flex justify-between items-center text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 px-0.5">
                        <span className="tracking-wide">QUESTION {quizIndex + 1} OF {cards.length}</span>
                        <span className="tracking-wide">SCORE {quizScore}</span>
                    </div>

                    {/* ⏱️ タイマーバー */}
                    {testTimer !== 'none' && (
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1 rounded-full overflow-hidden relative -mt-3">
                            <motion.div
                                animate={{ width: `${timerPercentage}%` }}
                                transition={{ duration: 0.3 }}
                                className={`h-full ${timeLeft <= 3 ? 'bg-rose-400' : 'bg-slate-400'}`}
                            />
                        </div>
                    )}

                    {/* 📝 問題カードエリア（輪郭をはっきりさせた白カード） */}
                    <div className={`p-7 sm:p-8 rounded-3xl border text-center ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200/50 shadow-xs'}`}>
                        {quizMode === 'choice4' && (
                            <h3 className="text-[18px] sm:text-[20px] font-black tracking-tight text-slate-800 dark:text-slate-50">{cards[quizIndex].front}</h3>
                        )}

                        {quizMode === 'typing' && (
                            <div className="space-y-1.5">
                                <h3 className="text-[18px] sm:text-[20px] font-black tracking-tight text-slate-800 dark:text-slate-50">{cards[quizIndex].back}</h3>
                                {cards[quizIndex].example && (
                                    <p className="text-sm text-slate-400 font-medium italic pt-1">{cards[quizIndex].example}</p>
                                )}
                            </div>
                        )}

                        {quizMode === 'boolean' && (
                            <div className="space-y-3 py-0.5 max-w-[320px] mx-auto">
                                <div className="flex justify-between items-baseline border-b border-slate-100 dark:border-slate-900 pb-1.5 gap-3">
                                    <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-wider">Front</span>
                                    <p className="text-base font-bold text-slate-800 dark:text-slate-50">{cards[quizIndex].front}</p>
                                </div>
                                <div className="flex justify-between items-baseline gap-3">
                                    <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-wider">Back</span>
                                    <p className="text-base font-bold text-slate-700 dark:text-slate-200">{booleanCurrentDisplay.text}</p>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ----------------------------------------------------
             操作パネル（はっきり分かりやすく、でも強すぎない配色）
          ---------------------------------------------------- */}

                    {/* 4択クイズ */}
                    {quizMode === 'choice4' && (
                        <div className="flex flex-col gap-2">
                            {quizOptions.map((option, idx) => {
                                const isSelected = quizSelected === option;
                                const isCorrect = option === cards[quizIndex].back;

                                let btnStyle = isDark
                                    ? 'bg-slate-900/60 border-slate-800 text-slate-200'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50/50 shadow-xs';

                                if (quizSelected) {
                                    if (isCorrect) {
                                        // はっきり認識できるがキツくない、心地よいエメラルド
                                        btnStyle = 'bg-emerald-50/70 border-emerald-300 text-emerald-600 font-bold shadow-xs';
                                    } else if (isSelected) {
                                        // はっきり認識できるがキツくない、心地よいローズ
                                        btnStyle = 'bg-rose-50/70 border-rose-300 text-rose-600 font-bold shadow-xs';
                                    } else {
                                        btnStyle = 'opacity-20 border-transparent bg-transparent text-slate-300 pointer-events-none';
                                    }
                                }

                                return (
                                    <button
                                        key={idx}
                                        disabled={quizSelected !== null}
                                        onClick={() => handleChoice4Answer(option)}
                                        className={`w-full min-h-[54px] py-2.5 px-4 rounded-xl border text-left text-[12px] font-bold tracking-tight transition-all duration-150 ${btnStyle}`}
                                    >
                                        {option}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* タイピング入力 */}
                    {quizMode === 'typing' && (
                        <input
                            type="text"
                            autoFocus
                            placeholder="答えを入力..."
                            value={typingAnswer}
                            onChange={(e) => setTypingAnswer(e.target.value)}
                            disabled={isTypingCorrect !== null}
                            className={`w-full px-4 py-3 rounded-xl text-sm font-mono font-bold border text-center transition-all duration-200 ${inputBgClass} ${isTypingCorrect === true ? 'border-emerald-300 bg-emerald-50/70 text-emerald-600 font-bold' :
                                    isTypingCorrect === false ? 'border-rose-300 bg-rose-50/70 text-rose-600 font-bold' :
                                        'focus:border-blue-400 focus:ring-4 focus:ring-blue-500/5'
                                }`}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && typingAnswer.trim()) {
                                    handleTypingSubmit(typingAnswer);
                                }
                            }}
                        />
                    )}

                    {/* ○×テスト（True / False） */}
                    {quizMode === 'boolean' && (
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                disabled={booleanSelected !== null}
                                onClick={() => handleBooleanAnswer('yes')}
                                className={`min-h-[54px] py-2.5 rounded-xl font-bold transition-all border text-sm shadow-xs ${booleanSelected
                                        ? booleanCurrentDisplay.isCorrectOption
                                            ? 'bg-emerald-50/70 border-emerald-300 text-emerald-600'
                                            : booleanSelected === 'yes' ? 'bg-rose-50/70 border-rose-300 text-rose-600' : 'opacity-20 border-transparent'
                                        : isDark
                                            ? 'bg-slate-900 border-slate-800 text-slate-200'
                                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                    }`}
                            >
                                真
                            </button>
                            <button
                                disabled={booleanSelected !== null}
                                onClick={() => handleBooleanAnswer('no')}
                                className={`min-h-[54px] py-2.5 rounded-xl font-bold transition-all border text-sm shadow-xs ${booleanSelected
                                        ? !booleanCurrentDisplay.isCorrectOption
                                            ? 'bg-emerald-50/70 border-emerald-300 text-emerald-600'
                                            : booleanSelected === 'no' ? 'bg-rose-50/70 border-rose-300 text-rose-600' : 'opacity-20 border-transparent'
                                        : isDark
                                            ? 'bg-slate-900 border-slate-800 text-slate-200'
                                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                    }`}
                            >
                                偽
                            </button>
                        </div>
                    )}

                    {/* 🛠️ 【固定高さエリア】はっきり見えつつモダンな判定テキスト */}
                    <div className="h-[56px] flex flex-col items-center justify-center text-center relative">
                        <AnimatePresence mode="wait">
                            {isAnswered && (
                                <motion.div
                                    initial={{ opacity: 0, y: -2 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0 }}
                                    className="space-y-0.5"
                                >
                                    <p className={`text-[13px] sm:text-[14px] font-black tracking-wider ${isCurrentCorrect ? 'text-emerald-500' : 'text-rose-500'
                                        }`}>
                                        {isCurrentCorrect ? '正解！' : '不正解'}
                                    </p>

                                    {!isCurrentCorrect && (
                                        <p className="text-[10px] font-bold text-slate-400 font-mono tracking-tight">
                                            {quizMode === 'choice4' && `正解: ${cards[quizIndex].back}`}
                                            {quizMode === 'typing' && `正解: ${cards[quizIndex].front}`}
                                            {quizMode === 'boolean' && `正解: ${cards[quizIndex].front} = ${cards[quizIndex].back}`}
                                        </p>
                                    )}
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                </div>
            )}
        </main>
    );
}