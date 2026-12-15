begin;
create extension if not exists vector with schema extensions;

-- One notebook per student stage, language and companion. Phone times are
-- milliseconds, so a retry from a flaky connection has the same identity.
create table public.mascot_notes (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  scope text not null check (scope ~ '^[5-7][.](0|[1-9]|[12][0-9]|3[0-6])[.][0-2]$'),
  at bigint not null check (at between 1 and 9007199254740991),
  body text not null check (char_length(trim(body)) between 2 and 180),
  voice boolean not null default false,
  reply text check (reply is null or (voice and char_length(trim(reply)) between 2 and 180)),
  embedding extensions.vector(384) not null,
  primary key (owner_id, scope, at)
);
alter table public.mascot_notes enable row level security;
revoke all on public.mascot_notes from public, anon, authenticated;
grant select, insert, delete on public.mascot_notes to authenticated;
create policy read_own on public.mascot_notes for select to authenticated
  using (owner_id = (select auth.uid()));
create policy save_own on public.mascot_notes for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy remove_own on public.mascot_notes for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Exact distance over one indexed notebook. Never rank another user's rows.
create function public.recall_notes(notebook text, query_vector extensions.vector(384), chat_only boolean)
returns table (at bigint, body text, voice boolean, reply text, score double precision)
language sql stable security invoker set search_path = '' as $$
  select n.at, n.body, n.voice, n.reply, 1 - (n.embedding operator(extensions.<=>) query_vector)
  from public.mascot_notes n
  where n.owner_id = (select auth.uid()) and n.scope = notebook and (not chat_only or not n.voice)
  order by n.embedding operator(extensions.<=>) query_vector, n.at desc
  limit 8
$$;
revoke all on function public.recall_notes(text, extensions.vector, boolean) from public, anon;
grant execute on function public.recall_notes(text, extensions.vector, boolean) to authenticated;
commit;
