create table if not exists public.quiz_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  card_id bigint not null,
  front text not null,
  back text not null,
  category text not null default 'General',
  mode text not null check (mode in ('choice4', 'typing', 'boolean')),
  question text not null,
  user_answer text not null,
  correct_answer text not null,
  is_correct boolean not null,
  answered_at timestamptz not null,
  primary key (user_id, id)
);

create index if not exists quiz_attempts_user_answered_at_idx
  on public.quiz_attempts (user_id, answered_at desc);

alter table public.quiz_attempts enable row level security;

grant select, insert on public.quiz_attempts to authenticated;

create policy "Users can read their own quiz attempts"
  on public.quiz_attempts
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own quiz attempts"
  on public.quiz_attempts
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);