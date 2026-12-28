create table if not exists settings (
  stage text not null check (stage in ('production', 'preview')),
  entry_fee_cents integer not null default 2000 check (entry_fee_cents > 0),
  primary key (stage)
);

insert into settings (stage, entry_fee_cents)
values ('production', 2000), ('preview', 2000)
on conflict (stage) do nothing;

create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  stage text not null check (stage in ('production', 'preview')),
  name text not null,
  fee_paid boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists participants_stage_name_idx
  on participants (stage, name);

create table if not exists weigh_ins (
  participant_id uuid not null references participants(id) on delete cascade,
  week integer not null check (week between 0 and 6),
  weight numeric(6, 2) not null check (weight > 0),
  on_time boolean not null default true,
  recorded_at timestamptz not null default now(),
  primary key (participant_id, week)
);

create table if not exists drawings (
  stage text not null check (stage in ('production', 'preview')),
  week integer not null check (week between 1 and 4),
  winner_participant_id uuid references participants(id) on delete set null,
  winner_name text not null,
  drawn_at timestamptz not null default now(),
  primary key (stage, week)
);

create table if not exists co_refs (
  stage text not null check (stage in ('production', 'preview')),
  email text not null,
  added_at timestamptz not null default now(),
  added_by text,
  primary key (stage, email)
);
