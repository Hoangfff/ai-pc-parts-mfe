-- ============================================================================
-- CoreForge Cloud Database Schema (Supabase PostgreSQL)
-- Run once in Supabase SQL Editor to provision all tables for Phases 003-006.
-- ============================================================================

-- 1. User Profiles
create table if not exists public.user_profiles (
  id text primary key default 'default-user',
  name text not null,
  email text not null,
  phone text not null default '',
  avatar_initials text not null default 'CF',
  member_since text not null default '2026',
  payment jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Shopping Cart Items
create table if not exists public.cart_items (
  id text primary key,
  user_id text not null default 'default-user',
  product_id text not null,
  variety_id text not null,
  variety_label text not null,
  brand text not null,
  accent_label text not null default '',
  title text not null,
  model_number text not null default '',
  unit_price numeric(10, 2) not null,
  original_price numeric(10, 2),
  quantity integer not null check (quantity >= 1 and quantity <= 99),
  seller text not null default 'CoreForge External Partner',
  in_stock boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_cart_items_user_id on public.cart_items (user_id);

-- 3. Purchase Orders
create table if not exists public.orders (
  id text primary key,
  user_id text not null default 'default-user',
  date_label text not null,
  status text not null check (status in ('Delivered', 'Shipped', 'Processing')),
  total numeric(10, 2) not null,
  shipping_method text not null,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_user_created on public.orders (user_id, created_at desc);

-- 4. Interactive PC Build Drafts (Phase 003 / 006)
create table if not exists public.pc_builds (
  id text primary key,
  user_id text not null default 'default-user',
  name text not null default 'Custom PC Build',
  budget numeric(10, 2),
  slots jsonb not null default '{}'::jsonb,
  compatibility jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_pc_builds_user_active on public.pc_builds (user_id, is_active);

-- 5. AI Agent Chat Sessions (Phase 004 / 005 / 010)
create table if not exists public.agent_sessions (
  id text primary key,
  user_id text not null default 'default-user',
  messages jsonb not null default '[]'::jsonb,
  context jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_agent_sessions_user_updated on public.agent_sessions (user_id, updated_at desc);

-- 6. Persistent AI Hover Product Insights Cache (Phase 011 - TTL 7 days)
create table if not exists public.product_ai_insights (
  product_id text primary key,
  insight jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 7. Registered Member Accounts (Phase 014 / 015)
create table if not exists public.app_users (
  id text primary key,
  email text not null unique,
  name text not null,
  avatar_initials text not null default 'CF',
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- 8. Explicit grants for Supabase server-side service_role (required when auto-grant is disabled)
grant usage on schema public to service_role;
grant all on table
  public.user_profiles,
  public.cart_items,
  public.orders,
  public.pc_builds,
  public.agent_sessions,
  public.product_ai_insights,
  public.app_users
to service_role;
