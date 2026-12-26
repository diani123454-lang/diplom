-- Выполнить один раз: Supabase -> SQL Editor -> Run
-- Секретные ключи удаления. Напрямую из браузера эту таблицу прочитать нельзя.
create table if not exists public.game_keys (code text primary key, key text not null);
alter table public.game_keys enable row level security;

create or replace function public.publish_game(p_code text, p_title text, p_items jsonb, p_key text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from games where code = p_code) then
    raise exception 'Такой код уже есть, нажмите «Опубликовать» ещё раз';
  end if;
  insert into games (code, title, items) values (p_code, p_title, p_items);
  insert into game_keys (code, key) values (p_code, p_key)
    on conflict (code) do update set key = excluded.key;
end $$;

create or replace function public.delete_game(p_code text, p_key text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from game_keys where code = p_code and key = p_key) then
    return false;
  end if;
  delete from games where code = p_code;
  delete from game_keys where code = p_code;
  return true;
end $$;

grant execute on function public.publish_game(text, text, jsonb, text) to anon;
grant execute on function public.delete_game(text, text) to anon;
