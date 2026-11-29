import React from 'react';
import type { Card, PreviewCard } from '../types';
import type { Deck } from '../types';
import { findDuplicateCardIds } from '../lib/cardManagement';
import StyledSelect from './StyledSelect';

interface ManageTabContentProps {
  cards: Card[];
  decks: Deck[];
  currentDeckId: string | null;
  newDeckTitle: string;
  setNewDeckTitle: (value: string) => void;
  newDeckDesc: string;
  setNewDeckDesc: (value: string) => void;
  isDeckPublic: boolean;
  setIsDeckPublic: (value: boolean) => void;
  handleCreateDeck: (event: React.FormEvent<HTMLFormElement>) => void;
  setCurrentDeckId: (id: string | null) => void;
  targetDeckId: string | null;
  setTargetDeckId: (id: string | null) => void;
  moveCardsToDeck: (copyCards: boolean) => void;
  handleUpdateDeck: (deckId: string, title: string, description: string, isPublic: boolean) => void | Promise<void>;
  handleDeleteDeck: (deckId: string) => void | Promise<void>;
  subContainerClass: string;
  inputBgClass: string;
  cardClass: string;
  isDark: boolean;
  aiText: string;
  setAiText: (value: string) => void;
  isGenerating: boolean;
  handleGenerateAI: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  handleImageChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  isProcessingImage: boolean;
  aiPreviewCards: PreviewCard[];
  handleConfirmAndSaveAI: () => void;
  handleExcludePreviewCard: (index: number) => void;
  handleUpdatePreviewField: (index: number, field: 'front' | 'back' | 'example', value: string) => void;
  handleCSVImport: (event: React.ChangeEvent<HTMLInputElement>) => void;
  handleCSVExport: () => void;
  newFront: string;
  setNewFront: (value: string) => void;
  newBack: string;
  setNewBack: (value: string) => void;
  newExample: string;
  setNewExample: (value: string) => void;
  newCategory: string;
  setNewCategory: (value: string) => void;
  newIsPublic: boolean;
  setNewIsPublic: (value: boolean) => void;
  frontInputRef: React.RefObject<HTMLInputElement | null>;
  handleAddCard: (event: React.FormEvent<HTMLFormElement>) => void;
  editingCardId: number | null;
  editFront: string;
  setEditFront: (value: string) => void;
  editBack: string;
  setEditBack: (value: string) => void;
  editExample: string;
  setEditExample: (value: string) => void;
  editCategory: string;
  setEditCategory: (value: string) => void;
  editIsPublic: boolean;
  setEditIsPublic: (value: boolean) => void;
  startEditing: (card: Card) => void;
  handleUpdateCard: (id: number) => void;
  setEditingCardId: (value: number | null) => void;
  handleDeleteCard: (id: number) => void;
  canManageCards: boolean;
  onBulkDelete: (cardIds: number[]) => Promise<boolean>;
  onBulkMove: (copyCards: boolean, cardIds: number[]) => Promise<boolean>;
  onBulkCategoryUpdate: (cardIds: number[], category: string) => Promise<boolean>;
  toggleCardPublic: (id: number, currentStatus: boolean) => void | Promise<void>;
  handleShareDeck: (title: string, description: string) => void;
  onExplainCard: (card: Card) => void;
}

export default function ManageTabContent({
  cards,
  decks,
  currentDeckId,
  newDeckTitle,
  setNewDeckTitle,
  newDeckDesc,
  setNewDeckDesc,
  isDeckPublic,
  setIsDeckPublic,
  handleCreateDeck,
  setCurrentDeckId,
  targetDeckId,
  setTargetDeckId,
  moveCardsToDeck,
  handleUpdateDeck,
  handleDeleteDeck,
  subContainerClass,
  inputBgClass,
  cardClass,
  isDark,
  aiText,
  setAiText,
  isGenerating,
  handleGenerateAI,
  fileInputRef,
  handleImageChange,
  isProcessingImage,
  aiPreviewCards,
  handleConfirmAndSaveAI,
  handleExcludePreviewCard,
  handleUpdatePreviewField,
  handleCSVImport,
  handleCSVExport,
  newFront,
  setNewFront,
  newBack,
  setNewBack,
  newExample,
  setNewExample,
  newCategory,
  setNewCategory,
  newIsPublic,
  setNewIsPublic,
  frontInputRef,
  handleAddCard,
  editingCardId,
  editFront,
  setEditFront,
  editBack,
  setEditBack,
  editExample,
  setEditExample,
  editCategory,
  setEditCategory,
  editIsPublic,
  setEditIsPublic,
  startEditing,
  handleUpdateCard,
  setEditingCardId,
  handleDeleteCard,
  canManageCards,
  onBulkDelete,
  onBulkMove,
  onBulkCategoryUpdate,
  toggleCardPublic,
  handleShareDeck,
  onExplainCard,
}: ManageTabContentProps) {
  const [selectedCardIds, setSelectedCardIds] = React.useState<number[]>([]);
  const [bulkCategory, setBulkCategory] = React.useState('');
  const [editingDeckId, setEditingDeckId] = React.useState<string | null>(null);
  const [editDeckTitle, setEditDeckTitle] = React.useState('');
  const [editDeckDesc, setEditDeckDesc] = React.useState('');
  const [editDeckPublic, setEditDeckPublic] = React.useState(false);
  const selectedIds = selectedCardIds.filter((id) => cards.some((card) => card.id === id));
  const selectedIdSet = new Set(selectedIds);
  const duplicateCardIds = React.useMemo(() => findDuplicateCardIds(cards), [cards]);

  return (
    <main className="flex-grow min-w-0 p-4 sm:p-6 max-w-4xl w-full mx-auto space-y-6 relative z-10">
      <section className={`p-5 rounded-2xl border shadow-sm ${subContainerClass}`}>
        <div className="flex min-w-0 flex-col lg:flex-row lg:items-end gap-3">
          <label className="min-w-0 w-full flex-1 text-[10px] font-mono font-bold text-slate-500 tracking-wider">
            CURRENT DECK
            <StyledSelect
              ariaLabel="現在のデッキ"
              value={currentDeckId || ''}
              onChange={(value) => setCurrentDeckId(value || null)}
              options={[{ value: '', label: '未分類のカード' }, ...decks.map((deck) => ({ value: deck.id, label: deck.title }))]}
              isDark={isDark}
              className="mt-1 w-full"
            />
          </label>
          <form onSubmit={handleCreateDeck} className="flex min-w-0 w-full flex-1 flex-col sm:flex-row gap-2">
            <input required value={newDeckTitle} onChange={(event) => setNewDeckTitle(event.target.value)} placeholder="新しい単語帳の名前" className={`min-w-0 flex-1 px-3 py-2 rounded-xl border text-xs ${inputBgClass}`} />
            <input value={newDeckDesc} onChange={(event) => setNewDeckDesc(event.target.value)} placeholder="説明（任意）" className={`min-w-0 flex-1 px-3 py-2 rounded-xl border text-xs ${inputBgClass}`} />
            <label className="flex shrink-0 items-center gap-1.5 px-2 text-[10px] text-slate-400 whitespace-nowrap">
              <input type="checkbox" checked={isDeckPublic} onChange={(event) => setIsDeckPublic(event.target.checked)} /> 公開
            </label>
            <button type="submit" className="shrink-0 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold whitespace-nowrap transition hover:bg-blue-500 hover:-translate-y-0.5">デッキ作成</button>
          </form>
        </div>
        <p className="mt-2 text-[10px] text-slate-500">現在のデッキ: {decks.find((deck) => deck.id === currentDeckId)?.title || '未分類のカード'} / {cards.length}枚</p>
        {decks.length > 0 && (
          <div className="mt-3 space-y-2 border-t border-slate-800/60 pt-3">
            {decks.map((deck) => (
              <div key={deck.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-slate-800/60 px-3 py-2 sm:flex-row sm:items-center">
                {editingDeckId === deck.id ? (
                  <>
                    <input
                      value={editDeckTitle}
                      onChange={(event) => setEditDeckTitle(event.target.value)}
                      aria-label="デッキ名"
                      className={`min-w-0 flex-1 rounded-lg border px-2 py-1.5 text-xs font-bold ${inputBgClass}`}
                    />
                    <input
                      value={editDeckDesc}
                      onChange={(event) => setEditDeckDesc(event.target.value)}
                      aria-label="デッキの説明"
                      placeholder="説明（任意）"
                      className={`min-w-0 flex-1 rounded-lg border px-2 py-1.5 text-xs ${inputBgClass}`}
                    />
                    <label className="flex shrink-0 items-center gap-1.5 text-[10px] text-slate-400">
                      <input type="checkbox" checked={editDeckPublic} onChange={(event) => setEditDeckPublic(event.target.checked)} /> 公開
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        await handleUpdateDeck(deck.id, editDeckTitle, editDeckDesc, editDeckPublic);
                        setEditingDeckId(null);
                      }}
                      disabled={!editDeckTitle.trim()}
                      className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-40"
                    >
                      保存
                    </button>
                    <button type="button" onClick={() => setEditingDeckId(null)} className="shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-[10px] font-bold text-slate-400">キャンセル</button>
                  </>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">{deck.title}</p>
                      {deck.description && <p className="mt-0.5 truncate text-[10px] text-slate-500">{deck.description}</p>}
                    </div>
                    {deck.is_public && <span className="shrink-0 rounded-full border border-green-500/20 bg-green-500/10 px-2 py-0.5 text-[9px] font-bold text-green-500">公開</span>}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDeckId(deck.id);
                        setEditDeckTitle(deck.title);
                        setEditDeckDesc(deck.description || '');
                        setEditDeckPublic(Boolean(deck.is_public));
                      }}
                      className="shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-[10px] font-bold text-slate-400 transition hover:text-white"
                    >
                      編集
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!window.confirm(`「${deck.title}」を削除しますか？カードは「未分類」に残ります。`)) return;
                        void handleDeleteDeck(deck.id);
                      }}
                      className="shrink-0 rounded-lg border border-rose-500/30 px-3 py-1.5 text-[10px] font-bold text-rose-500 transition hover:bg-rose-500/10"
                    >
                      削除
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
        {decks.length > 0 && cards.length > 0 && (
          <div className="mt-4 flex min-w-0 flex-col sm:flex-row gap-2 border-t border-slate-800/60 pt-4">
            <div className="relative min-w-0 flex-1">
              <StyledSelect
                ariaLabel="操作先のデッキ"
                value={targetDeckId || ''}
                onChange={(value) => setTargetDeckId(value || null)}
                options={[
                  { value: '', label: '操作先のデッキを選択' },
                  ...(currentDeckId ? [{ value: '__unassigned__', label: '未分類のカード' }] : []),
                  ...decks.filter((deck) => deck.id !== currentDeckId).map((deck) => ({ value: deck.id, label: deck.title })),
                ]}
                isDark={isDark}
                className="w-full"
              />
                {/* <svg aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.51a.75.75 0 01-1.08 1.06l-4.25-4.51a.75.75 0 01.02-1.06z" clipRule="evenodd" /></svg> */}
            </div>
            <button type="button" disabled={!targetDeckId} onClick={() => moveCardsToDeck(false)} className="px-3 py-2 rounded-xl border border-amber-500/30 text-amber-500 text-xs font-bold disabled:opacity-40">全て移動</button>
            <button type="button" disabled={!targetDeckId} onClick={() => moveCardsToDeck(true)} className="px-3 py-2 rounded-xl border border-blue-500/30 text-blue-400 text-xs font-bold disabled:opacity-40">全てコピー</button>
          </div>
        )}
      </section>
      <div className="flex justify-between items-center px-1">
        <h3 className="text-base font-black tracking-tight">単語帳の管理・編集</h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCSVExport}
            disabled={cards.length === 0}
            className="min-h-10 rounded-xl border border-emerald-500/30 px-3 text-xs font-bold text-emerald-600 transition hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-40 dark:text-emerald-400"
          >
            CSVを書き出す
          </button>
          <button
            onClick={() => {
              const currentDeck = decks.find((deck) => deck.id === currentDeckId);
              handleShareDeck(
                currentDeck?.title || '未分類のカード',
                currentDeck?.description || 'FLIP-Nで作成した単語帳',
              );
            }}
            disabled={cards.length === 0}
            className="min-h-10 rounded-xl bg-purple-600 px-3 text-[11px] font-bold text-white transition hover:bg-purple-500"
          >
            🔗 SHARE THIS DECK
          </button>
        </div>
      </div>

      <div className={`p-5 rounded-2xl border shadow-sm transition hover:-translate-y-0.5 ${subContainerClass}`}>
        <h4 className="text-xs font-mono font-bold tracking-widest text-blue-500 uppercase mb-1">✨ AI Flashcard Generator</h4>
        <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">文章や用語リストを入れるだけで、AIが言語と分野を自動判定して単語帳カードを生成します。</p>
        <div className="flex flex-col gap-2">
          <textarea
            placeholder="ここに文章や用語リストを入力... (例: 光合成、鎌倉幕府、photosynthesis)"
            value={aiText}
            onChange={(e) => setAiText(e.target.value)}
            disabled={isGenerating}
            rows={3}
            className={`w-full p-3 rounded-xl text-xs font-mono border focus:outline-hidden focus:ring-1 focus:ring-blue-500 ${inputBgClass}`}
          />
          <input type="file" ref={fileInputRef} accept="image/*" capture="environment" className="hidden" onChange={handleImageChange} />

          <div className="mt-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessingImage || isGenerating}
              className="w-full py-3 px-4 rounded-xl border border-dashed border-cyan-500/30 bg-cyan-500/5 hover:bg-cyan-500/10 text-cyan-400 text-xs font-mono font-bold tracking-wider transition flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none group"
            >
              {isProcessingImage ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>
                  <span>OCR SCANNING IN PROGRESS...</span>
                </>
              ) : (
                <>
                  <span className="group-hover:rotate-12 transition-transform">📸</span>
                  <span>AI CAMERA SCAN</span>
                </>
              )}
            </button>
          </div>
          <button
            onClick={handleGenerateAI}
            disabled={isGenerating}
            className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 hover:-translate-y-0.5 disabled:bg-slate-700 text-white font-mono font-bold text-xs tracking-wider rounded-xl transition uppercase shadow-md"
          >
            {isGenerating ? 'AI 解析中...' : 'AIで一発自動生成する'}
          </button>
        </div>

        {aiPreviewCards.length > 0 && (
          <div className="mt-5 pt-4 border-t border-dashed border-slate-800 space-y-3">
            <div className="flex min-w-0 flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <h5 className="min-w-0 text-[11px] font-mono font-bold text-yellow-500 tracking-wider uppercase">✨ AI Generation Preview ({aiPreviewCards.length}枚)</h5>
              <button onClick={handleConfirmAndSaveAI} className="shrink-0 px-3 py-1.5 bg-green-600 hover:bg-green-500 text-white font-mono font-bold text-[10px] tracking-wide rounded-lg transition shadow-xs">
                この内容で確定・保存する
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[26rem] overflow-y-auto pr-1">
              {aiPreviewCards.map((pCard, index) => (
                <div key={index} className={`group relative p-4 rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 ${cardClass}`}>
                  <div className="absolute right-3 top-3 flex items-center gap-2">
                    <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[9px] font-mono font-bold text-blue-500 uppercase tracking-wider">AI</span>
                    <button
                      onClick={() => handleExcludePreviewCard(index)}
                      className="p-1 rounded-md text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition"
                      title="除外する"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>

                  <div className="space-y-3 pr-8 pt-1">
                    <div>
                      <label className="block text-[8px] font-mono font-bold text-slate-500 uppercase tracking-wider mb-1">FRONT</label>
                      <textarea
                        value={pCard.front}
                        onChange={(e) => handleUpdatePreviewField(index, 'front', e.target.value)}
                        rows={2}
                        className={`w-full rounded-xl border px-2.5 py-2 text-sm font-bold leading-relaxed ${inputBgClass}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[8px] font-mono font-bold text-slate-500 uppercase tracking-wider mb-1">BACK</label>
                      <textarea
                        value={pCard.back}
                        onChange={(e) => handleUpdatePreviewField(index, 'back', e.target.value)}
                        rows={2}
                        className={`w-full rounded-xl border px-2.5 py-2 text-sm text-blue-500 leading-relaxed ${inputBgClass}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[8px] font-mono font-bold text-slate-500 uppercase tracking-wider mb-1">EXAMPLE</label>
                      <textarea
                        value={pCard.example}
                        onChange={(e) => handleUpdatePreviewField(index, 'example', e.target.value)}
                        rows={3}
                        className={`w-full rounded-xl border px-2.5 py-2 text-[11px] leading-relaxed ${inputBgClass}`}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className={`p-5 rounded-2xl border mt-6 ${isDark ? 'bg-slate-950 border-slate-850' : 'bg-slate-50 border-slate-200'}`}>
        <h3 className="text-xs font-black font-mono mb-2 text-blue-500 tracking-wider">📁 CSV / ANKI DECK IMPORT</h3>
        <p className={`text-[11px] mb-4 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          CSVは front, back, example, category の順で入出力できます。ヘッダー付き・なしの形式に対応しています。
        </p>

        <label className={`block w-full text-center px-4 py-5 rounded-xl border-2 border-dashed transition-all cursor-pointer ${isDark ? 'border-slate-800 bg-slate-900/50 hover:border-blue-500' : 'border-slate-200 bg-white hover:border-blue-500'}`}>
          <svg className="w-6 h-6 mx-auto mb-2 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 16v-8m0 8l-4-4m4 4l4-4M4 4h16v16H4V4z" />
          </svg>
          <span className="text-xs font-bold text-slate-400">CSVファイルを選択してインポート</span>
          <input type="file" accept=".csv" onChange={handleCSVImport} className="hidden" />
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className={`p-5 rounded-2xl border h-max ${subContainerClass}`}>
          <h4 className="text-xs font-mono font-bold tracking-widest text-slate-400 uppercase mb-4">Add New Card</h4>
          <form onSubmit={handleAddCard} className="space-y-3">
            <div>
              <label className="block text-[9px] font-mono font-bold text-slate-500 mb-1">FRONT (学習する言葉)</label>
              <input ref={frontInputRef} type="text" placeholder="単語 / フレーズ" value={newFront} onChange={(e) => setNewFront(e.target.value)} required className={`w-full px-3 py-2 rounded-xl text-xs font-mono border focus:outline-hidden ${inputBgClass}`} />
            </div>
            <div>
              <label className="block text-[9px] font-mono font-bold text-slate-500 mb-1">BACK (日本語の意味)</label>
              <input type="text" placeholder="意味・翻訳" value={newBack} onChange={(e) => setNewBack(e.target.value)} required className={`w-full px-3 py-2 rounded-xl text-xs border focus:outline-hidden ${inputBgClass}`} />
            </div>
            <div>
              <label className="block text-[9px] font-mono font-bold text-slate-500 mb-1">EXAMPLE (OPTIONAL)</label>
              <input type="text" placeholder="Context sentence" value={newExample} onChange={(e) => setNewExample(e.target.value)} className={`w-full px-3 py-2 rounded-xl text-xs border focus:outline-hidden ${inputBgClass}`} />
            </div>
            <div>
              <label className="block text-[9px] font-mono font-bold text-slate-500 mb-1">CATEGORY</label>
              <input type="text" placeholder="General, Business, Daily etc." value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className={`w-full px-3 py-2 rounded-xl text-xs font-mono border focus:outline-hidden ${inputBgClass}`} />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input type="checkbox" id="newIsPublic" checked={newIsPublic} onChange={(e) => setNewIsPublic(e.target.checked)} className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-0 w-3.5 h-3.5" />
              <label htmlFor="newIsPublic" className="text-[10px] font-mono font-bold text-slate-400 cursor-pointer">全体に公開する (SHAREDタブへ表示)</label>
            </div>
            <button type="submit" className="w-full py-2 bg-slate-100 hover:bg-white text-slate-900 font-mono font-bold text-xs tracking-wider rounded-xl transition uppercase shadow-xs">ADD TO DECK</button>
          </form>
        </div>

        <div className="md:col-span-2 space-y-3">
          <h4 className="text-xs font-mono font-bold tracking-widest text-slate-400 uppercase px-1">Deck Cards ({cards.length})</h4>
          {canManageCards && cards.length > 0 && (
            <section className={`space-y-3 rounded-2xl border p-3 ${subContainerClass}`} aria-label="カード一括管理">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCardIds(selectedIds.length === cards.length ? [] : cards.map((card) => card.id))}
                  className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-bold dark:border-slate-700"
                >
                  {selectedIds.length === cards.length ? '選択解除' : 'すべて選択'}
                </button>
                <button
                  type="button"
                  disabled={duplicateCardIds.size === 0}
                  onClick={() => setSelectedCardIds(Array.from(duplicateCardIds))}
                  className="min-h-10 rounded-lg border border-amber-500/30 px-3 text-xs font-bold text-amber-600 disabled:opacity-40 dark:text-amber-400"
                >
                  重複を選択 ({duplicateCardIds.size})
                </button>
                {selectedIds.length > 0 && (
                  <button type="button" onClick={() => setSelectedCardIds([])} className="min-h-10 px-2 text-xs text-slate-500 underline">
                    選択解除
                  </button>
                )}
                <span className="ml-auto text-xs font-bold text-slate-500">{selectedIds.length}枚選択中</span>
              </div>

              {selectedIds.length > 0 && (
                <div className="flex flex-col gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={bulkCategory}
                      onChange={(event) => setBulkCategory(event.target.value)}
                      placeholder="変更後のカテゴリ"
                      aria-label="変更後のカテゴリ"
                      className={`min-h-10 min-w-0 flex-1 rounded-lg border px-3 text-xs ${inputBgClass}`}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (await onBulkCategoryUpdate(selectedIds, bulkCategory)) setSelectedCardIds([]);
                      }}
                      className="min-h-10 rounded-lg border border-blue-500/30 px-3 text-xs font-bold text-blue-600 dark:text-blue-400"
                    >
                      カテゴリ変更
                    </button>
                    <button
                      type="button"
                      disabled={!targetDeckId}
                      onClick={async () => {
                        if (await onBulkMove(false, selectedIds)) setSelectedCardIds([]);
                      }}
                      className="min-h-10 rounded-lg border border-amber-500/30 px-3 text-xs font-bold text-amber-600 disabled:opacity-40 dark:text-amber-400"
                    >
                      選択を移動
                    </button>
                    <button
                      type="button"
                      disabled={!targetDeckId}
                      onClick={async () => {
                        if (await onBulkMove(true, selectedIds)) setSelectedCardIds([]);
                      }}
                      className="min-h-10 rounded-lg border border-cyan-500/30 px-3 text-xs font-bold text-cyan-600 disabled:opacity-40 dark:text-cyan-400"
                    >
                      選択をコピー
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`選択した${selectedIds.length}枚のカードを削除しますか？`)) return;
                        if (await onBulkDelete(selectedIds)) setSelectedCardIds([]);
                      }}
                      className="min-h-10 rounded-lg border border-rose-500/30 px-3 text-xs font-bold text-rose-600 dark:text-rose-400"
                    >
                      選択を削除
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    重複は表面・裏面が同じカード（大文字小文字・空白の違いを無視）として判定します。最初の1枚は選択対象に含みません。
                  </p>
                </div>
              )}
            </section>
          )}
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {cards.map((card) => (
              <div key={card.id} className={`min-w-0 p-4 rounded-2xl border transition ${cardClass}`}>
                {editingCardId === card.id ? (
                  <div className="space-y-3">
                    <div className="grid min-w-0 grid-cols-2 gap-2">
                      <input type="text" value={editFront} onChange={(e) => setEditFront(e.target.value)} className={`min-w-0 px-2 py-1.5 rounded-lg text-xs font-mono border ${inputBgClass}`} />
                      <input type="text" value={editBack} onChange={(e) => setEditBack(e.target.value)} className={`min-w-0 px-2 py-1.5 rounded-lg text-xs border ${inputBgClass}`} />
                    </div>
                    <input type="text" placeholder="Example sentence" value={editExample} onChange={(e) => setEditExample(e.target.value)} className={`w-full px-2 py-1.5 rounded-lg text-xs border ${inputBgClass}`} />
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-4">
                        <input type="text" placeholder="Category" value={editCategory} onChange={(e) => setEditCategory(e.target.value)} className={`px-2 py-1 rounded-lg text-[11px] font-mono border max-w-[140px] ${inputBgClass}`} />
                        <div className="flex items-center gap-1.5">
                          <input type="checkbox" id={`editIsPublic-${card.id}`} checked={editIsPublic} onChange={(e) => setEditIsPublic(e.target.checked)} className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-0 w-3.5 h-3.5" />
                          <label htmlFor={`editIsPublic-${card.id}`} className="text-[10px] font-mono text-slate-400 cursor-pointer">全体公開</label>
                        </div>
                      </div>
                      <div className="flex gap-1.5 justify-end">
                        <button onClick={() => handleUpdateCard(card.id)} className="px-3 py-1 bg-blue-600 text-white rounded-lg text-[10px] font-mono font-bold">SAVE</button>
                        <button onClick={() => setEditingCardId(null)} className="px-3 py-1 bg-slate-800 text-slate-400 rounded-lg text-[10px] font-mono font-bold border border-slate-700">CANCEL</button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex min-w-0 justify-between items-start gap-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex min-w-0 items-center gap-2 flex-wrap">
                        {canManageCards && (
                          <input
                            type="checkbox"
                            aria-label={`${card.front}を選択`}
                            checked={selectedIdSet.has(card.id)}
                            onChange={(event) => setSelectedCardIds((previous) => (
                              event.target.checked
                                ? [...new Set([...previous, card.id])]
                                : previous.filter((id) => id !== card.id)
                            ))}
                            className="h-4 w-4 shrink-0 accent-blue-600"
                          />
                        )}
                        {duplicateCardIds.has(card.id) && (
                          <span className="shrink-0 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[8px] font-bold text-amber-600 dark:text-amber-400">
                            重複
                          </span>
                        )}
                        <button
                          onClick={() => toggleCardPublic(card.id, card.is_public)}
                          className={`shrink-0 px-2 py-1 rounded text-xs ${card.is_public ? 'bg-green-500 text-white' : 'bg-slate-600 text-slate-300'}`}
                        >
                          {card.is_public ? '🌐 公開中' : '🔒 非公開'}
                        </button>
                        <span className="min-w-0 break-words text-xs font-black tracking-tight">{card.front}</span>
                        <span className="text-slate-500 text-[10px]">|</span>
                        <span className="min-w-0 break-words text-xs text-blue-400 font-medium">{card.back}</span>
                        <span className="shrink-0 text-[8px] font-mono uppercase tracking-wider text-slate-500 px-1.5 py-0.5 bg-slate-950/40 rounded border border-slate-850">{card.category || 'General'}</span>
                        {card.is_public && (
                          <span className="shrink-0 text-[8px] font-mono text-green-500 font-bold bg-green-500/5 border border-green-500/20 px-1 py-0.5 rounded">PUBLIC</span>
                        )}
                      </div>
                      {card.example && <p className="break-words text-[11px] text-slate-400 italic font-sans">{card.example}</p>}
                      <div className="text-[8px] font-mono text-slate-500 pt-1">
                        INTERVAL: {card.interval || 1}d • EF: {card.efactor?.toFixed(2) || '2.50'} • REPETITION: {card.repetition || 0}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button onClick={() => onExplainCard(card)} title="AIで深掘り" className="p-1.5 rounded-lg border border-blue-500/30 hover:bg-blue-500/10 text-blue-400 transition">
                        <span className="text-[11px] font-bold">AI</span>
                      </button>
                      <button onClick={() => startEditing(card)} className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white transition"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg></button>
                      <button onClick={() => handleDeleteCard(card.id)} className="p-1.5 rounded-lg border border-slate-800 hover:bg-red-500/10 text-slate-400 hover:text-red-400 transition"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
