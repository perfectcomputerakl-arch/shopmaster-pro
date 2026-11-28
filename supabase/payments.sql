-- ShopMaster Pro: Razorpay payments + 7-day trial.
-- Supabase > SQL Editor me ek baar run karein (dobara run karna safe hai).

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  plan_key text not null,
  amount_paise integer not null,
  currency text not null default 'INR',
  status text not null default 'created' check (status in ('created','paid','failed','refunded')),
  razorpay_signature_verified boolean not null default false,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_transactions_owner_idx on public.payment_transactions(owner_id);

alter table public.payment_transactions enable row level security;
drop policy if exists "payment owner select" on public.payment_transactions;
create policy "payment owner select" on public.payment_transactions
  for select to authenticated using (auth.uid() = owner_id);
-- No insert/update/delete policy: only the payment server (service role) writes here.

-- 7-day free trial used by the app (supabase.rpc('start_trial')).
-- Agar ye function pehle se chal raha hai to is poore block ko skip kar sakte hain.
create or replace function public.start_trial()
returns public.subscriptions
language plpgsql security definer set search_path = public as $$
declare s public.subscriptions;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  insert into public.subscriptions(owner_id, plan, status) values (auth.uid(), 'free', 'active')
    on conflict (owner_id) do nothing;
  select * into s from public.subscriptions where owner_id = auth.uid() for update;
  if s.trial_used then raise exception 'trial_already_used'; end if;
  if s.plan in ('pro','lifetime') and s.status = 'active' and (s.expires_at is null or s.expires_at > now()) then
    raise exception 'already_pro';
  end if;
  update public.subscriptions
     set plan = 'pro', status = 'trial', starts_at = now(), expires_at = now() + interval '7 days',
         trial_used = true, updated_at = now()
   where owner_id = auth.uid()
   returning * into s;
  return s;
end $$;
revoke all on function public.start_trial() from public, anon;
grant execute on function public.start_trial() to authenticated;
