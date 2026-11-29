// src/hooks/useSettings.ts
import { useEffect, useState } from 'react';
import type { SupabaseClientMinimal } from '../types';

type SettingsUser = { id: string } | null;

export function useSettings(
  user: SettingsUser,
  supabase: SupabaseClientMinimal,
  showToast: (msg: string, type: 'success' | 'error') => void,
) {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [isAutoPlay, setIsAutoPlay] = useState(() =>
    typeof window === 'undefined' || localStorage.getItem('flipn_autoplay') !== 'false'
  );
  const [audioSpeed, setAudioSpeed] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('flipn_audio_speed') || '1.0' : '1.0'
  );
  const [testTimer, setTestTimer] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('flipn_test_timer') || 'none' : 'none'
  );
  const [reminderEnabled, setReminderEnabled] = useState(() =>
    typeof window !== 'undefined' && localStorage.getItem('flipn_reminder_enabled') === 'true'
  );
  const [reminderTime, setReminderTime] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('flipn_reminder_time') || '20:00' : '20:00'
  );

  useEffect(() => {
    if (!reminderEnabled || user || typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const checkReminder = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const lastSent = localStorage.getItem('flipn_reminder_last_sent');
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      if (hhmm !== reminderTime || lastSent === today) return;

      const notificationOptions: NotificationOptions = {
        body: '復習するカードを確認して、今日の学習を続けましょう。',
        icon: '/icon.png',
        badge: '/icon.png',
        tag: 'flipn-daily-reminder',
      };

      void navigator.serviceWorker?.ready
        .then((registration) => registration.showNotification('FLIP-Nの復習リマインダー', notificationOptions))
        .catch(() => new Notification('FLIP-Nの復習リマインダー', notificationOptions));

      localStorage.setItem('flipn_reminder_last_sent', today);
    };

    checkReminder();
    const intervalId = window.setInterval(checkReminder, 60_000);
    return () => window.clearInterval(intervalId);
  }, [reminderEnabled, reminderTime, user]);

  function decodeVapidPublicKey(value: string) {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = window.atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    const key = new Uint8Array(decoded.length);
    for (let index = 0; index < decoded.length; index += 1) key[index] = decoded.charCodeAt(index);
    return key;
  }

  async function syncPushSubscription(enabled: boolean) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      if (!enabled) return;
      throw new Error('このブラウザーはプッシュ通知に対応していません。');
    }
    if (enabled) {
      if (!('Notification' in window)) throw new Error('このブラウザーは通知に対応していません。');
      if (Notification.permission === 'default') {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') throw new Error('通知が許可されていません。端末の通知設定を確認してください。');
      } else if (Notification.permission !== 'granted') {
        throw new Error('通知が許可されていません。端末の通知設定を確認してください。');
      }
    }

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    if (enabled && !subscription) {
      const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!publicKey) throw new Error('プッシュ通知の設定が未完了です。管理者にお問い合わせください。');
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidPublicKey(publicKey),
      });
    }

    if (!subscription) return;

    const { data, error } = await supabase.auth?.getSession() ?? { data: { session: null }, error: null };
    if (error || !data.session?.access_token) {
      throw new Error('プッシュ通知を設定するには、再度ログインしてください。');
    }

    const response = await fetch('/api/push-subscriptions', {
      method: enabled ? 'POST' : 'DELETE',
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(enabled
        ? {
            subscription: subscription.toJSON(),
            reminderTime,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          }
        : { endpoint: subscription.endpoint }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) throw new Error(result.error || 'プッシュ通知の設定を保存できませんでした。');

    if (!enabled) await subscription.unsubscribe();
  }

  const handleSaveSettings = async () => {
    if (typeof window !== 'undefined' && reminderEnabled) {
      try {
        if (user) {
          await syncPushSubscription(true);
        } else {
          if (!('Notification' in window)) throw new Error('このブラウザーは通知に対応していません。');
          if (Notification.permission === 'default') await Notification.requestPermission();
          if (Notification.permission !== 'granted') {
            throw new Error('通知が許可されていません。端末の通知設定を確認してください。');
          }
        }
      } catch (error) {
        console.error('プッシュ通知の設定に失敗:', error);
        setReminderEnabled(false);
        showToast(error instanceof Error ? error.message : 'プッシュ通知を設定できませんでした。', 'error');
        return;
      }
    } else if (typeof window !== 'undefined' && user) {
      try {
        await syncPushSubscription(false);
      } catch (error) {
        console.error('プッシュ通知の解除に失敗:', error);
        setReminderEnabled(true);
        showToast(error instanceof Error ? error.message : 'プッシュ通知を解除できませんでした。', 'error');
        return;
      }
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem('flipn_reminder_enabled', String(reminderEnabled));
      localStorage.setItem('flipn_reminder_time', reminderTime);
      localStorage.setItem('flipn_autoplay', String(isAutoPlay));
      localStorage.setItem('flipn_audio_speed', audioSpeed);
      localStorage.setItem('flipn_test_timer', testTimer);
    }

    if (!user) {
      showToast(reminderEnabled
        ? 'リマインダーを保存しました。ゲスト利用ではブラウザーを開いている間に通知します。'
        : 'リマインダー設定を保存しました！', 'success');
      setIsSettingsOpen(false);
      return;
    }
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          is_autoplay: isAutoPlay,
          audio_speed: audioSpeed,
          test_timer: testTimer,
        })
        .eq('id', user.id);

      if (error) throw error;

      showToast('設定をアカウントに保存しました！', 'success');
      setIsSettingsOpen(false);
    } catch (err) {
      console.error('設定の保存に失敗:', err);
      showToast('保存に失敗しました。', 'error');
    }
  };

  return {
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
  };
}