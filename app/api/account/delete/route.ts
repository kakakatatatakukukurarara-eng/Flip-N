import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { authenticateApiRequest } from '../../../lib/apiAuth';

export async function DELETE(request: Request) {
  const auth = await authenticateApiRequest(request);
  if (!auth.authenticated) {
    return NextResponse.json(
      { error: auth.status === 401 ? '再度ログインしてください。' : '認証サービスに接続できません。' },
      { status: auth.status },
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: 'アカウント削除サービスが設定されていません。' }, { status: 503 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  const { error } = await supabase.auth.admin.deleteUser(auth.userId);
  if (error) {
    console.error('Failed to delete account:', error);
    return NextResponse.json({ error: 'アカウントを削除できませんでした。' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
