// src/components/SettingsModal.tsx
import React from 'react';
import StyledSelect from './StyledSelect';

interface SettingsModalProps {
  isDark: boolean;
  isLoggedIn: boolean;
  isAutoPlay: boolean;
  setIsAutoPlay: (val: boolean) => void;
  audioSpeed: string;
  setAudioSpeed: (val: string) => void;
  testTimer: string;
  setTestTimer: (val: string) => void;
  reminderEnabled: boolean;
  setReminderEnabled: (val: boolean) => void;
  reminderTime: string;
  setReminderTime: (val: string) => void;
  setIsSettingsOpen: (val: boolean) => void;
  handleSaveSettings: () => Promise<void>;
}

export default function SettingsModal({
  isDark,
  isLoggedIn,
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
  setIsSettingsOpen,
  handleSaveSettings,
}: SettingsModalProps) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className={`w-full max-w-md max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl shadow-2xl p-4 sm:p-6 ${isDark ? 'bg-slate-900 border border-slate-800' : 'bg-white'}`}>
        <h2 className={`text-xl font-bold mb-6 font-mono ${isDark ? 'text-white' : 'text-slate-800'}`}>SETTINGS</h2>

        <div className="space-y-5">
          {/* 1. 音声自動再生（トグルスイッチ） */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-1">
            <div>
              <p className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>音声の自動再生</p>
              <p className={`text-[10px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>カードをめくった時に発音を自動再生</p>
            </div>
            <button
              onClick={() => setIsAutoPlay(!isAutoPlay)}
              className={`w-11 h-6 rounded-full relative transition-colors shadow-inner ${isAutoPlay ? 'bg-blue-600' : isDark ? 'bg-slate-700' : 'bg-slate-200'}`}
            >
              <span className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow ${isAutoPlay ? 'right-1' : 'left-1'}`}></span>
            </button>
          </div>

          {/* 2. 音声再生スピード（セレクトボックス） */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-1">
            <div>
              <p className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>音声の再生速度</p>
              <p className={`text-[10px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>リスニング時の発音スピード</p>
            </div>
            <StyledSelect
              ariaLabel="音声の再生速度"
              value={audioSpeed}
              onChange={setAudioSpeed}
              options={[
                { value: '1.0', label: '1.0x (標準)' },
                { value: '0.8', label: '0.8x (ゆっくり)' },
                { value: '1.2', label: '1.2x (速め)' },
              ]}
              isDark={isDark}
              className="w-40 shrink-0"
            />
          </div>

          {/* 3. クイズの制限時間設定（セレクトボックス） */}
          <div className="flex items-center justify-between p-1">
            <div>
              <p className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>テストの制限時間</p>
              <p className={`text-[10px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>4択クイズやテストモード時の1問の制限</p>
            </div>
            <StyledSelect
              ariaLabel="テストの制限時間"
              value={testTimer}
              onChange={setTestTimer}
              options={[
                { value: 'none', label: '制限なし' },
                { value: '5', label: '5秒 (超シビア)' },
                { value: '10', label: '10秒 (標準)' },
                { value: '30', label: '30秒 (ゆったり)' },
              ]}
              isDark={isDark}
              className="w-40 shrink-0"
            />
          </div>

          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>復習リマインダー</p>
                <p className={`mt-1 text-[10px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  {isLoggedIn
                    ? 'ログイン中は復習カードがある日に1回通知します。時刻はサーバーのスケジュールに従います。'
                    : '復習カードを確認する通知を、設定した時刻に表示します。'}
                </p>
              </div>
              <button
                type="button"
                aria-pressed={reminderEnabled}
                onClick={() => setReminderEnabled(!reminderEnabled)}
                className={`h-6 w-11 shrink-0 rounded-full relative transition-colors shadow-inner ${reminderEnabled ? 'bg-blue-600' : isDark ? 'bg-slate-700' : 'bg-slate-200'}`}
              >
                <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all ${reminderEnabled ? 'right-1' : 'left-1'}`}></span>
              </button>
            </div>
            {reminderEnabled && (
              <label className="mt-3 flex items-center justify-between gap-3 text-xs">
                <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>通知時刻（ゲスト利用時）</span>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(event) => setReminderTime(event.target.value)}
                  className={`rounded-lg border px-3 py-2 text-sm ${isDark ? 'border-slate-700 bg-slate-950 text-slate-100' : 'border-slate-200 bg-slate-50 text-slate-800'}`}
                />
              </label>
            )}
          </div>
        </div>

        {/* アクションボタン */}
        <div className="flex justify-end gap-3 mt-8 border-t pt-4 border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setIsSettingsOpen(false)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-100'}`}
          >
            キャンセル
          </button>
          <button
            onClick={handleSaveSettings}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 text-white hover:bg-blue-500 transition shadow-lg shadow-blue-500/20"
          >
            設定を保存
          </button>
        </div>
      </div>
    </div>
  );
}