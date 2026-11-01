-- RABONA — Supabase/Postgres schema (production target).
-- The local prototype stores the same shapes in .data/rabona.json via src/server/store.ts.
-- Answer keys and scoring live server-side only: clients get no SELECT on questions/accepted answers,
-- and all writes go through server routes / RPCs running with the service role.

create table players (
  id           uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null, -- null for anonymous players
  name         text not null check (char_length(name) between 2 and 20),
  avatar       text not null default '0-plain-10',
  friend_code  char(6) not null unique,
  created_at   timestamptz not null default now()
);

create table friendships (
  player_id uuid references players(id) on delete cascade,
  friend_id uuid references players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, friend_id),
  check (player_id <> friend_id)
);

create type question_category as enum
  ('players','clubs','international','competitions','history','awards','managers','stadiums','transfers','records');

create table questions (
  id         text primary key,                 -- e.g. 'aw-ballon-dor'
  category   question_category not null,
  difficulty smallint not null check (difficulty between 1 and 3),
  text       text not null,
  active     boolean not null default true
);

create table accepted_answers (
  id          bigserial primary key,
  question_id text not null references questions(id) on delete cascade,
  key         text not null,                   -- normalized canonical, used for frequency counting
  display     text not null,
  popularity  real not null default 1,          -- drives the simulated baseline
  unique (question_id, key)
);

create table answer_aliases (
  answer_id bigint not null references accepted_answers(id) on delete cascade,
  alias     text not null,                     -- normalized
  primary key (answer_id, alias)
);

create table daily_challenges (
  date        date primary key,                -- UTC date; reset at 00:00 UTC
  number      int not null unique,
  question_ids text[] not null check (array_length(question_ids, 1) = 7)
);

create table plays (
  player_id   uuid not null references players(id) on delete cascade,
  date        date not null references daily_challenges(date),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  primary key (player_id, date)
);

create table submissions (
  player_id   uuid not null,
  date        date not null,
  q_index     smallint not null check (q_index between 0 and 6),
  served_at   timestamptz not null,            -- server clock starts when the question is served
  answered_at timestamptz,
  raw         text,
  answer_key  text,                            -- null = invalid / timed out
  timed_out   boolean not null default false,
  primary key (player_id, date, q_index),      -- one answer per question, enforced by the DB
  foreign key (player_id, date) references plays(player_id, date) on delete cascade
);
create index submissions_freq on submissions (date, q_index, answer_key) where answer_key is not null;

-- Frequency view used for rarity: counts of each valid answer per question per day.
create view answer_frequencies as
  select date, q_index, answer_key, count(*)::int as n
  from submissions where answer_key is not null
  group by date, q_index, answer_key;

-- Settled scores are written at the 00:00 UTC reset (pg_cron) so leaderboards read cheaply.
create table daily_scores (
  player_id uuid not null references players(id) on delete cascade,
  date      date not null,
  score     smallint not null check (score between 0 and 700),
  primary key (player_id, date)
);
create index daily_scores_board on daily_scores (date, score desc);

-- Row level security: players can read public profile/leaderboard data only.
alter table players enable row level security;
alter table friendships enable row level security;
alter table questions enable row level security;
alter table accepted_answers enable row level security;
alter table answer_aliases enable row level security;
alter table daily_challenges enable row level security;
alter table plays enable row level security;
alter table submissions enable row level security;
alter table daily_scores enable row level security;

create policy "public profiles" on players for select using (true);
create policy "own profile" on players for update using (auth.uid() = auth_user_id);
create policy "own friendships" on friendships for select using (
  player_id in (select id from players where auth_user_id = auth.uid()));
create policy "leaderboards" on daily_scores for select using (true);
-- No policies on questions / accepted_answers / answer_aliases / submissions / daily_challenges:
-- only the service role (server routes) can read them, so answers can't be scraped mid-day.
