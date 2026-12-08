create extension if not exists "uuid-ossp";

create table public.work_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  daily_minutes integer not null default 480,
  weekly_minutes integer not null default 2400,
  default_start_time text not null default '08:00',
  default_break_minutes integer not null default 60,
  work_days integer[] not null default '{1,2,3,4,5}',
  tolerance_minutes integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.time_entries (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  work_date date not null,
  day_type text not null default 'work' check (day_type in ('work', 'day_off', 'holiday', 'vacation')),
  periods jsonb not null default '[]'::jsonb,
  worked_minutes integer not null default 0,
  break_minutes integer not null default 0,
  expected_minutes integer not null default 480,
  balance_minutes integer not null default 0,
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.time_bank_adjustments (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  adjustment_date date not null,
  minutes integer not null,
  justification text not null,
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  start_date date not null,
  end_date date,
  status text not null default 'Em andamento' check (status in ('Em andamento', 'Pausado', 'Concluído')),
  created_at timestamptz not null default now()
);

create table public.project_time_logs (
  id uuid primary key default uuid_generate_v4(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  work_date date not null,
  start_time text not null,
  end_time text not null,
  break_minutes integer not null default 0,
  worked_minutes integer not null default 0,
  in_shift_minutes integer not null default 0,
  additional_minutes integer not null default 0,
  activity_description text not null,
  notes text default '',
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  target_date date,
  details text not null,
  created_at timestamptz not null default now()
);

alter table public.work_settings enable row level security;
alter table public.time_entries enable row level security;
alter table public.time_bank_adjustments enable row level security;
alter table public.projects enable row level security;
alter table public.project_time_logs enable row level security;
alter table public.audit_logs enable row level security;

create policy "Users manage own settings" on public.work_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own entries" on public.time_entries for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own adjustments" on public.time_bank_adjustments for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own projects" on public.projects for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own project logs" on public.project_time_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own audit logs" on public.audit_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
