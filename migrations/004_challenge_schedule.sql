alter table settings
  add column if not exists start_date date not null default '2027-01-05';

alter table settings
  add column if not exists cutoff_time text not null default '12:00';

alter table settings
  add column if not exists week_date_overrides text not null default '{}';
