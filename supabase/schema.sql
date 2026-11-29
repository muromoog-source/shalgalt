-- Шалгалтын систем: Supabase схем
-- Supabase → SQL Editor → New query → энэ файлыг бүхэлд нь хуулж → Run
-- Багш бүр өөрийн бүртгэлээр (email/нууц үг) нэвтэрч, зөвхөн өөрийн өгөгдлийг харна (RLS).

create table if not exists public.docs (
  owner      uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text        not null check (kind in ('student','question','exam','result','settings')),
  id         text        not null,
  data       jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner, kind, id)
);

create index if not exists docs_owner_updated_idx on public.docs (owner, updated_at);

alter table public.docs enable row level security;

drop policy if exists "docs_select_own" on public.docs;
drop policy if exists "docs_insert_own" on public.docs;
drop policy if exists "docs_update_own" on public.docs;
drop policy if exists "docs_delete_own" on public.docs;
create policy "docs_select_own" on public.docs for select to authenticated using (owner = auth.uid());
create policy "docs_insert_own" on public.docs for insert to authenticated with check (owner = auth.uid());
create policy "docs_update_own" on public.docs for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "docs_delete_own" on public.docs for delete to authenticated using (owner = auth.uid());


-- Эрх олгох (шинэ Supabase төслүүд хүснэгтэд автоматаар эрх өгдөггүй тул заавал)
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.docs to authenticated;

-- updated_at-ийг серверийн цагаар тогтооно (төхөөрөмжүүдийн цаг зөрөхөөс сэргийлнэ)
create or replace function public.docs_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update on public.docs
for each row execute function public.docs_touch();

-- Бодит хугацааны шинэчлэл (утсаар уншуулмагц компьютер дээр гарна)
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
