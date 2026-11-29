import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { sendNotification, setVapidDetails, type PushSubscription } from 'web-push';
import { isAllowedPushEndpoint, isValidTimeZone } from '../../../lib/push';

export const runtime = 'nodejs';

type StoredSubscription = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  reminder_time: string;
  time_zone: string;
  last_sent_on: string | null;
};

function getLocalDateTime(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    minutes: Number(values.hour) * 60 + Number(values.minute),
  };
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json({ error: 'Cron authorization is not configured.' }, { status: 503 });
  }
  if (request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
  const vapidSubject = process.env.VAPID_SUBJECT;
  if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return NextResponse.json({ error: 'Push notification service is not configured.' }, { status: 503 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  try {
    setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  } catch (error) {
    console.error('Invalid VAPID configuration:', error);
    return NextResponse.json({ error: 'プッシュ通知の設定が正しくありません。' }, { status: 503 });
  }

  const { data, error } = await supabase
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth, reminder_time, time_zone, last_sent_on');
  if (error) {
    console.error('Failed to load push subscriptions:', error);
    return NextResponse.json({ error: '通知設定を読み込めませんでした。' }, { status: 500 });
  }

  const now = new Date();
  const sentOn = now.toISOString();
  let sent = 0;
  let removed = 0;
  let failed = 0;

  for (const row of (data ?? []) as StoredSubscription[]) {
    if (
      !isAllowedPushEndpoint(row.endpoint) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.reminder_time) ||
      !isValidTimeZone(row.time_zone)
    ) {
      console.error('Skipping invalid push subscription settings:', row.id);
      failed += 1;
      continue;
    }

    const localNow = getLocalDateTime(now, row.time_zone);
    if (row.last_sent_on === localNow.date) continue;

    const [targetHours, targetMinutes] = row.reminder_time.split(':').map(Number);
    const elapsedMinutes = (localNow.minutes - targetHours * 60 - targetMinutes + 1440) % 1440;
    if (elapsedMinutes >= 5) continue;

    const { count, error: countError } = await supabase
      .from('cards')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', row.user_id)
      .lte('next_review_at', sentOn);
    if (countError) {
      console.error('Failed to count due review cards:', countError);
      failed += 1;
      continue;
    }
    if (!count) continue;

    try {
      const subscription: PushSubscription = {
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth },
      };
      await sendNotification(subscription, JSON.stringify({
        title: 'FLIP-Nの復習リマインダー',
        body: `復習期限のカードが${count}枚あります。今日の学習を始めましょう。`,
        url: '/?tab=study',
      }));

      const { error: updateError } = await supabase
        .from('push_subscriptions')
        .update({ last_sent_on: localNow.date })
        .eq('id', row.id);
      if (updateError) throw updateError;
      sent += 1;
    } catch (sendError) {
      const statusCode = typeof sendError === 'object' && sendError !== null && 'statusCode' in sendError
        ? Number(sendError.statusCode)
        : 0;
      if (statusCode === 404 || statusCode === 410) {
        const { error: deleteError } = await supabase.from('push_subscriptions').delete().eq('id', row.id);
        if (deleteError) {
          console.error('Failed to remove expired push subscription:', deleteError);
          failed += 1;
        } else {
          removed += 1;
        }
      } else {
        console.error('Failed to send push notification:', sendError);
        failed += 1;
      }
    }
  }

  return NextResponse.json({ sent, removed, failed }, { status: failed > 0 ? 500 : 200 });
}
