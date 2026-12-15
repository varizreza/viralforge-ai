-- ViralForge AI: minimal secure storage for AI provider credentials.
-- Run in Supabase SQL Editor. Provider secrets are deliberately not readable by the client.
create table if not exists public.ai_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('gemini','groq','openrouter','custom')),
  label text not null,
  model text not null,
  base_url text not null default '',
  free_only boolean not null default true,
  key_ciphertext text not null,
  key_iv text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_connections_user_id_idx on public.ai_connections(user_id);
alter table public.ai_connections enable row level security;
revoke all on table public.ai_connections from anon, authenticated;
grant all on table public.ai_connections to service_role;

-- One JSON workspace per authenticated user. Client-visible data only; provider
-- credentials remain in ai_connections and are never included in this payload.
create table if not exists public.user_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_workspaces enable row level security;
drop policy if exists "Users can read their own workspace" on public.user_workspaces;
drop policy if exists "Users can insert their own workspace" on public.user_workspaces;
drop policy if exists "Users can update their own workspace" on public.user_workspaces;
create policy "Users can read their own workspace" on public.user_workspaces
  for select to authenticated using (auth.uid() = user_id);
create policy "Users can insert their own workspace" on public.user_workspaces
  for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can update their own workspace" on public.user_workspaces
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.user_workspaces to authenticated;
