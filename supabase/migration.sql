-- Run this in your Supabase SQL Editor (Dashboard > SQL Editor)
-- This creates the transfer_sessions table for share code → peer ID lookup

create table if not exists public.transfer_sessions (
  id uuid default gen_random_uuid() primary key,
  code text not null unique,
  peer_id text not null,
  file_name text not null,
  file_size bigint not null default 0,
  file_type text not null default '',
  status text not null default 'waiting' check (status in ('waiting', 'connected', 'transferring', 'completed', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- Index for fast code lookups
create index if not exists idx_transfer_sessions_code on public.transfer_sessions (code);

-- Auto-cleanup expired sessions (runs every hour via pg_cron if enabled)
-- Otherwise, expired sessions are filtered out in queries
create index if not exists idx_transfer_sessions_expires on public.transfer_sessions (expires_at);

-- Enable Row Level Security
alter table public.transfer_sessions enable row level security;

-- Allow anonymous inserts (sender creates session)
create policy "Anyone can create sessions"
  on public.transfer_sessions for insert
  to anon
  with check (true);

-- Allow anonymous reads (receiver looks up session by code)
create policy "Anyone can read sessions"
  on public.transfer_sessions for select
  to anon
  using (true);

-- Allow anonymous updates (status updates)
create policy "Anyone can update session status"
  on public.transfer_sessions for update
  to anon
  using (true)
  with check (true);

-- Enable realtime (optional, for future live status updates)
alter publication supabase_realtime add table public.transfer_sessions;
