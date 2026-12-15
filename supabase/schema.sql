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
-- No anon/authenticated policies: all reads/writes go through authenticated Edge Functions.
revoke all on table public.ai_connections from anon, authenticated;
grant all on table public.ai_connections to service_role;
