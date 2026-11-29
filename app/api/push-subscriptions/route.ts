import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { authenticateApiRequest } from '../../lib/apiAuth';
import { isAllowedPushEndpoint, isValidTimeZone } from '../../lib/push';

type PushSubscriptionPayload = {
  endpoint?: unknown;
  keys?: {
    p256dh?: unknown;
    auth?: unknown;
  };
};

function getServiceRoleClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) throw new Error('Supabase is not configured.');

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
}

async function getAuthenticatedUser(request: Request) {
  const result = await authenticateApiRequest(request);
  if (!result.authenticated) {
    return {
      response: NextResponse.json(
        { error: result.status === 401 ? 'ログインが必要です。' : '認証サービスに接続できません。' },
        { status: result.status },
      ),
    };
  }

  try {
    return { userId: result.userId, client: getServiceRoleClient() };
  } catch (error) {
    console.error('Push subscription storage is not configured:', error);
    return { response: NextResponse.json({ error: '通知サービスの設定が完了していません。' }, { status: 503 }) };
  }
}

export async function POST(request: Request) {
  const auth = await getAuthenticatedUser(request);
  if ('response' in auth) return auth.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'リクエスト形式が正しくありません。' }, { status: 400 });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return NextResponse.json({ error: 'リクエスト形式が正しくありません。' }, { status: 400 });
  }

  const body = payload as Record<string, unknown>;
  const subscription = body.subscription as PushSubscriptionPayload | undefined;
  const endpoint = typeof subscription?.endpoint === 'string' ? subscription.endpoint : '';
  const p256dh = typeof subscription?.keys?.p256dh === 'string' ? subscription.keys.p256dh : '';
  const keyAuth = typeof subscription?.keys?.auth === 'string' ? subscription.keys.auth : '';
  const reminderTime = typeof body.reminderTime === 'string' ? body.reminderTime : '';
  const timeZone = typeof body.timeZone === 'string' ? body.timeZone : '';

  if (
    endpoint.length > 2048 ||
    !isAllowedPushEndpoint(endpoint) ||
    !/^[A-Za-z0-9_-]{80,120}$/.test(p256dh) ||
    !/^[A-Za-z0-9_-]{16,64}$/.test(keyAuth) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime) ||
    timeZone.length > 100 ||
    !isValidTimeZone(timeZone)
  ) {
    return NextResponse.json({ error: 'プッシュ通知の設定値が正しくありません。' }, { status: 400 });
  }

  const { error } = await auth.client.from('push_subscriptions').upsert({
    user_id: auth.userId,
    endpoint,
    p256dh,
    auth: keyAuth,
    reminder_time: reminderTime,
    time_zone: timeZone,
  }, { onConflict: 'user_id,endpoint' });

  if (error) {
    console.error('Failed to save push subscription:', error);
    return NextResponse.json({ error: 'プッシュ通知の設定を保存できませんでした。' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

export async function DELETE(request: Request) {
  const auth = await getAuthenticatedUser(request);
  if ('response' in auth) return auth.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'リクエスト形式が正しくありません。' }, { status: 400 });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return NextResponse.json({ error: 'リクエスト形式が正しくありません。' }, { status: 400 });
  }

  const endpoint = (payload as Record<string, unknown>).endpoint;
  if (typeof endpoint !== 'string' || endpoint.length > 2048 || !isAllowedPushEndpoint(endpoint)) {
    return NextResponse.json({ error: 'プッシュ通知の設定値が正しくありません。' }, { status: 400 });
  }

  const { error } = await auth.client
    .from('push_subscriptions')
    .delete()
    .eq('user_id', auth.userId)
    .eq('endpoint', endpoint);

  if (error) {
    console.error('Failed to delete push subscription:', error);
    return NextResponse.json({ error: 'プッシュ通知を解除できませんでした。' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
