create table app_user (
  id uuid primary key,
  email varchar(320) not null unique,
  name varchar(200),
  password_hash varchar(100) not null,
  created_at timestamptz not null default now(),
  email_verified_at timestamptz,
  accepted_terms_version varchar(50),
  accepted_terms_at timestamptz
);

create table password_reset_token (
  token_hash char(64) primary key,
  user_id uuid not null references app_user(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

create table strategy (
  id uuid primary key,
  user_id uuid not null references app_user(id) on delete cascade,
  config_json text not null,
  status varchar(20) not null,
  version int not null,
  approved_at timestamptz,
  approved_config_hash char(64),
  last_backtest_id uuid,
  created_at timestamptz not null,
  updated_at timestamptz not null
);
create index strategy_user_updated on strategy (user_id, updated_at desc);

create table backtest_run (
  id uuid primary key,
  user_id uuid not null references app_user(id) on delete cascade,
  strategy_id uuid references strategy(id) on delete set null,
  strategy_name varchar(200) not null,
  config_json text not null,
  settings_json text not null,
  instrument varchar(20) not null,
  market varchar(20) not null,
  timeframe varchar(10) not null,
  start_date date not null,
  end_date date not null,
  status varchar(20) not null,
  error text,
  currency varchar(10),
  benchmark_symbol varchar(20),
  data_provider varchar(100),
  engine_version varchar(100) not null,
  data_fingerprint char(64),
  metrics_json text,
  created_at timestamptz not null
);
create index backtest_run_user_created on backtest_run (user_id, created_at desc);

create table trade (
  run_id uuid not null references backtest_run(id) on delete cascade,
  trade_number int not null,
  entry_ts timestamptz not null,
  exit_ts timestamptz not null,
  side varchar(5) not null,
  entry_price double precision not null,
  exit_price double precision not null,
  quantity double precision not null,
  gross_pnl double precision not null,
  costs double precision not null,
  net_pnl double precision not null,
  return_pct double precision not null,
  exit_reason varchar(40),
  primary key (run_id, trade_number)
);

create table equity_point (
  run_id uuid not null references backtest_run(id) on delete cascade,
  seq int not null,
  ts timestamptz not null,
  equity double precision not null,
  benchmark_equity double precision,
  drawdown_pct double precision,
  primary key (run_id, seq)
);

create table assistant_conversation (
  id uuid primary key,
  user_id uuid not null references app_user(id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create table assistant_message (
  id bigserial primary key,
  conversation_id uuid not null references assistant_conversation(id) on delete cascade,
  role varchar(10) not null,
  content text not null,
  created_at timestamptz not null
);
create index assistant_message_conv on assistant_message (conversation_id, id);

create table audit_event (
  id bigserial primary key,
  user_id uuid,
  event varchar(50) not null,
  detail text,
  created_at timestamptz not null default now()
);
create index audit_event_user_event on audit_event (user_id, event, created_at);
