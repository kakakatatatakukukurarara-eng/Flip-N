import test from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicateCardIds, findDuplicateCardValues } from './cardManagement.ts';

test('findDuplicateCardIds ignores case, spacing, and Unicode width differences', () => {
  const duplicates = findDuplicateCardIds([
    { id: 1, front: 'Hello World', back: 'こんにちは' },
    { id: 2, front: ' hello   world ', back: 'こんにちは' },
    { id: 3, front: 'ＨＥＬＬＯ ＷＯＲＬＤ', back: 'こんにちは' },
    { id: 4, front: 'Hello World', back: 'やあ' },
  ]);

  assert.deepEqual(Array.from(duplicates), [2, 3]);
});

test('findDuplicateCardIds returns no duplicates when card sides differ', () => {
  const duplicates = findDuplicateCardIds([
    { id: 1, front: 'light', back: '光' },
    { id: 2, front: 'light', back: '軽い' },
  ]);

  assert.equal(duplicates.size, 0);
});

test('findDuplicateCardValues removes normalized duplicates', () => {
  const cards = [
    { front: 'Hello', back: 'こんにちは' },
    { front: ' hello ', back: 'こんにちは' },
    { front: 'Light', back: '光' },
  ];

  assert.deepEqual(findDuplicateCardValues(cards), [
    { front: 'Hello', back: 'こんにちは' },
    { front: 'Light', back: '光' },
  ]);
});
