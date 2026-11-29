import type { SupabaseClientMinimal } from '../types';

type DeckCard = {
  id: number;
  front: string;
  back: string;
  example?: string | null;
  category?: string;
  interval?: number;
  efactor?: number;
  repetition?: number;
  is_public?: boolean;
  next_review_at?: string;
};

type DeckSharingUser = {
  id: string;
};

export function useDeckSharing<T extends DeckCard>(
  user: DeckSharingUser | null,
  supabase: SupabaseClientMinimal,
  currentDeckId: string | null,
  cards: T[],
  setCards: React.Dispatch<React.SetStateAction<T[]>>,
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void,
) {
  const handleShareDeck = async (deckTitle: string, deckDescription: string) => {
    if (!user) {
      showToast('共有するにはログインが必要です', 'error');
      return;
    }
    if (cards.length === 0) {
      showToast('共有するカードがありません', 'error');
      return;
    }

    showToast('共有URLを生成中...', 'info');

    try {
      const sharedDeckQuery = supabase.from('shared_decks') as unknown as {
        insert: (values: unknown[]) => {
          select: () => {
            single: () => Promise<{ data: { id: string } | null; error: Error | null }>;
          };
        };
      };

      const { data: deckData, error: deckError } = await sharedDeckQuery
        .insert([{ title: deckTitle, description: deckDescription, creator_id: user.id }])
        .select()
        .single();

      if (deckError) throw deckError;
      if (!deckData?.id) {
        throw new Error('共有デッキの作成に失敗しました');
      }

      const cardsToInsert = cards.map((card) => ({
        deck_id: deckData.id,
        front: card.front,
        back: card.back,
        example: card.example,
        category: card.category,
      }));

      const sharedDeckCardsQuery = supabase.from('shared_deck_cards') as unknown as {
        insert: (values: unknown[]) => Promise<{ error: Error | null }>;
      };

      const { error: cardsError } = await sharedDeckCardsQuery.insert(cardsToInsert);

      if (cardsError) throw cardsError;

      const shareUrl = `${window.location.origin}?deck_id=${deckData.id}`;
      try {
        await navigator.clipboard?.writeText(shareUrl);
      } catch {
        window.prompt('共有URLをコピーしてください', shareUrl);
      }

      showToast('共有URLをコピーしました！SNSに貼り付けよう！', 'success');
    } catch (error: unknown) {
      console.error('Share Error Details:', error);
      const message = error instanceof Error ? error.message : '未知のエラー';
      showToast(`URL作成失敗: ${message}`, 'error');
    }
  };

  const fetchAndPromptImport = async (deckId: string) => {
    try {
      const sharedDeckQuery = supabase.from('shared_decks') as unknown as {
        select: (columns?: string) => {
          eq: (column: string, value: string) => {
            single: () => Promise<{ data: { title: string; description?: string } | null; error: Error | null }>;
          };
        };
      };

      const { data: deck, error: deckError } = await sharedDeckQuery
        .select('title, description')
        .eq('id', deckId)
        .single();

      if (deckError || !deck) return;

      const sharedDeckCardsQuery = supabase.from('shared_deck_cards') as unknown as {
        select: (columns?: string) => {
          eq: (column: string, value: string) => Promise<{ data: DeckCard[] | null; error: Error | null }>;
        };
      };

      const { data: sharedCards, error: cardsError } = await sharedDeckCardsQuery
        .select('front, back, example, category')
        .eq('deck_id', deckId);

      if (cardsError || !sharedCards) return;

      const confirmImport = window.confirm(
        `共有デッキ「${deck.title}」(${sharedCards.length}枚のカード) が見つかりました。\nあなたの単語帳にインポートしますか？`,
      );

      if (confirmImport) {
        const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
        const knownCards = new Set(cards.map((card) => `${normalize(card.front)}\u0000${normalize(card.back)}`));
        if (user) {
          const existingCardsQuery = supabase.from('cards') as unknown as {
            select: (columns: string) => {
              eq: (column: string, value: string) => Promise<{ data: DeckCard[] | null; error: Error | null }>;
            };
          };
          const { data: existingCards, error: existingError } = await existingCardsQuery
            .select('front, back')
            .eq('user_id', user.id);
          if (existingError) throw existingError;
          for (const card of existingCards || []) knownCards.add(`${normalize(card.front)}\u0000${normalize(card.back)}`);
        }
        const uniqueSharedCards = sharedCards.filter((card) => {
          const key = `${normalize(card.front)}\u0000${normalize(card.back)}`;
          if (knownCards.has(key)) return false;
          knownCards.add(key);
          return true;
        });

        if (uniqueSharedCards.length === 0) {
          showToast('共有デッキのカードはすべて登録済みです。', 'info');
          return;
        }

        if (user) {
          const deckQuery = supabase.from('decks') as unknown as {
            insert: (values: unknown[]) => {
              select: () => {
                single: () => Promise<{ data: { id: string } | null; error: Error | null }>;
              };
            };
          };
          const { data: importedDeck, error: deckCreateError } = await deckQuery
            .insert([{
              user_id: user.id,
              title: deck.title,
              description: deck.description || '共有デッキからインポート',
              is_public: false,
            }])
            .select()
            .single();
          if (deckCreateError) throw deckCreateError;
          if (!importedDeck?.id) throw new Error('インポート先のデッキを作成できませんでした');

          const cardValues = uniqueSharedCards.map((c: DeckCard) => ({
            front: c.front,
            back: c.back,
            example: c.example,
            category: c.category || 'Shared',
            user_id: user.id,
            deck_id: importedDeck.id,
            interval: 1,
            efactor: 2.5,
            repetition: 0,
            is_public: false,
            next_review_at: new Date().toISOString(),
          }));

          const { data: importedCards, error } = await supabase
            .from('cards')
            .insert(cardValues)
            .select('*');

          if (error) throw error;
          if (!importedCards) throw new Error('インポートしたカードを読み込めませんでした');

          setCards((prev) => {
            const knownIds = new Set(prev.map((card) => card.id));
            return [...prev, ...(importedCards as T[]).filter((card) => !knownIds.has(card.id))];
          });
        } else {
          const baseId = Math.max(Date.now(), ...cards.map((card) => card.id + 1));
          const importedCards = uniqueSharedCards.map((card, index) => ({
            id: baseId + index,
            front: card.front,
            back: card.back,
            example: card.example,
            category: card.category || 'Shared',
            interval: 1,
            efactor: 2.5,
            repetition: 0,
            is_public: false,
            next_review_at: new Date().toISOString(),
            deck_id: null,
          }) as unknown as T);
          const storedCards = JSON.parse(localStorage.getItem('guest_shared_cards') || '[]') as T[];
          localStorage.setItem('guest_shared_cards', JSON.stringify([...storedCards, ...importedCards]));
          setCards((prev) => [...prev, ...importedCards]);
        }

        showToast(`${deck.title} のインポートが完了しました！`, 'success');
      }
    } catch (err) {
      console.error('インポートエラー:', err);
      const message = err instanceof Error ? err.message : '共有デッキのインポートに失敗しました。';
      showToast(message, 'error');
    }
  };

  return {
    handleShareDeck,
    fetchAndPromptImport,
  };
}
