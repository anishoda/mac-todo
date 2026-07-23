-- Run this in the Supabase SQL editor (Project > SQL Editor > New query)

create table if not exists todos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  is_complete boolean not null default false,
  created_at timestamptz not null default now()
);

alter table todos enable row level security;

-- Simple public demo policy: anyone with the anon key can read/write.
-- Tighten this later (e.g. scope to auth.uid()) if you add user accounts.
create policy "Allow anonymous read" on todos
  for select using (true);

create policy "Allow anonymous insert" on todos
  for insert with check (true);

create policy "Allow anonymous update" on todos
  for update using (true);

create policy "Allow anonymous delete" on todos
  for delete using (true);

-- Enable realtime so the list updates live across tabs/devices
alter publication supabase_realtime add table todos;
