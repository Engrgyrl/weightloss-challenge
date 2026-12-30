create table if not exists revoked_sessions (
  sid text primary key,
  expires_at timestamptz not null
);
