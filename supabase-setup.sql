-- =========================================================
-- 아미 랜덤채팅 (라운지 버전) — Supabase 스키마
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여넣고 Run 하세요.
--
-- 공간: 전체(누구나) / 10대(10대만) / 20대·30대 이상(성인 누구나) — 나이대는 처음 한 번만 고름 (변경 불가)
-- 라운지 = 공간 안의 멤버별 공개 채팅
--  · 1:1 대화, 비밀방 없음
--  · 번호·링크·SNS·메신저 아이디는 모두 자동으로 가림
--  · 보내는 사람은 하루마다 바뀌는 '아미#1234'로만 표시
--  · 읽기는 로그인 없이 가능, 글쓰기는 구글/카카오 로그인 필요 (정지·신고 처리용)
-- =========================================================

create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  nickname     text check (nickname is null or char_length(nickname) between 1 and 12),
  age_group    text check (age_group in ('teen','adult_20','adult_30')),  -- 한 번 정하면 변경 불가
  is_admin     boolean not null default false,
  banned_until timestamptz,
  created_at   timestamptz not null default now()
);

create table if not exists public.blocks (
  blocker    uuid not null references public.profiles(id) on delete cascade,
  blocked    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

create table if not exists public.lounge_messages (
  id         bigserial primary key,
  space      text not null default 'all' check (space in ('all','teen','adult_20','adult_30')),
  lounge     text not null check (lounge in ('ANY','RM','JIN','SUGA','JHOPE','JIMIN','V','JK')),
  sender     uuid not null references public.profiles(id) on delete cascade,
  sender_tag text not null default '',
  sender_nick text not null default '아미',
  body       text not null check (char_length(body) between 1 and 300),
  hidden     boolean not null default false,
  reply_to   bigint references public.lounge_messages(id) on delete set null,  -- 답글 (공개)
  created_at timestamptz not null default now()
);
create index if not exists lounge_messages_idx on public.lounge_messages(space, lounge, id);

-- 이모티콘 공감 (핸드폰 이모티콘 아무거나)
create table if not exists public.lounge_reactions (
  message_id bigint not null references public.lounge_messages(id) on delete cascade,
  user_id    uuid   not null references public.profiles(id) on delete cascade,
  emoji      text   not null default '💜' check (char_length(emoji) between 1 and 12),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create table if not exists public.lounge_reports (
  id         bigserial primary key,
  message_id bigint not null references public.lounge_messages(id) on delete cascade,
  space      text not null default 'all',
  lounge     text not null,
  reporter   uuid not null references public.profiles(id) on delete cascade,
  reported   uuid not null references public.profiles(id) on delete cascade,
  reason     text not null,
  status     text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now()
);

-- ---------- 헬퍼 ----------

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false);
$$;

create or replace function public.is_banned(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select banned_until > now() from profiles where id = uid), false);
$$;

-- 번호·링크·SNS·메신저 아이디 가리기 (서버에서 강제)
create or replace function public.mask_contact(t text) returns text
language plpgsql immutable as $$
declare r text := t;
begin
  r := regexp_replace(r, '0\s*1\s*[016789][\s.\-]*[0-9]{3,4}[\s.\-]*[0-9]{4}', '[번호 가림]', 'g');
  r := regexp_replace(r, '(https?://|www\.)\S+', '[링크 가림]', 'gi');
  r := regexp_replace(r, '\S+\.(com|net|kr|me|ly|io|gg|co)(/\S*)?', '[링크 가림]', 'gi');
  r := regexp_replace(r,
    '((카톡|카카오톡|카톡아이디|오픈채팅|오픈톡|kakao|라인|line|텔레|텔레그램|telegram|인스타|insta|instagram|디엠|dm|트위터|twitter|엑스아이디|디코|디스코드|discord)[\s:：]*)+(아이디|id)?[\s:：]*@?[A-Za-z0-9_.\-]{3,}',
    '[아이디 가림]', 'gi');
  r := regexp_replace(r, '@[A-Za-z0-9_.]{3,}', '[아이디 가림]', 'g');
  return r;
end $$;

create or replace function public.lounge_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_banned(new.sender) then raise exception 'banned'; end if;
  -- 도배 방지: 2초에 한 번
  if exists (select 1 from lounge_messages
              where sender = new.sender and created_at > now() - interval '2 seconds') then
    raise exception 'too_fast';
  end if;
  if new.space <> 'all' and not (
       (new.space = 'teen' and coalesce((select age_group from profiles where id = new.sender), '') = 'teen')
    or (new.space in ('adult_20','adult_30') and coalesce((select age_group from profiles where id = new.sender), '') in ('adult_20','adult_30'))
  ) then
    raise exception 'age_not_allowed';
  end if;
  new.sender_nick := coalesce((select nickname from profiles where id = new.sender), '아미');
  if new.reply_to is not null and not exists (
       select 1 from lounge_messages where id = new.reply_to and lounge = new.lounge and space = new.space) then
    new.reply_to := null;
  end if;
  new.body := mask_contact(new.body);
  new.sender_tag := lpad((abs(hashtext(new.sender::text || current_date::text)) % 10000)::text, 4, '0');
  new.hidden := false;
  new.created_at := now();
  return new;
end $$;

drop trigger if exists lounge_mask on public.lounge_messages;
create trigger lounge_mask before insert on public.lounge_messages
for each row execute function public.lounge_before_insert();

-- ---------- 앱에서 호출하는 함수 ----------

-- 내 정보 (처음 들어오면 자동 생성)
create or replace function public.me() returns public.profiles
language plpgsql security definer set search_path = public as $$
declare p profiles;
begin
  if auth.uid() is null then return null; end if;
  insert into profiles(id) values (auth.uid()) on conflict (id) do nothing;
  select * into p from profiles where id = auth.uid();
  return p;
end $$;

-- 닉네임 설정/변경 (연락처가 들어간 닉네임은 거절)
create or replace function public.set_nickname(p_nick text) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare n text := trim(coalesce(p_nick, '')); p profiles;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if char_length(n) < 1 or char_length(n) > 12 then raise exception 'bad_nickname'; end if;
  if mask_contact(n) <> n or n ~ '[#@]' then raise exception 'bad_nickname'; end if;
  insert into profiles(id) values (auth.uid()) on conflict (id) do nothing;
  update profiles set nickname = n where id = auth.uid() returning * into p;
  return p;
end $$;

-- 나이대 설정 (처음 한 번만)
create or replace function public.set_age(p_age text) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare p profiles;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_age not in ('teen','adult_20','adult_30') then raise exception 'bad_age'; end if;
  insert into profiles(id) values (auth.uid()) on conflict (id) do nothing;
  update profiles set age_group = p_age where id = auth.uid() and age_group is null;
  select * into p from profiles where id = auth.uid();
  return p;
end $$;

-- 전체: 누구나 / 10대 공간: 10대만 / 20대·30대 이상 공간: 성인(20대·30대 이상) 누구나
create or replace function public.can_use_space(p_space text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_space = 'all' then true
    when p_space = 'teen' then coalesce((select age_group from profiles where id = auth.uid()), '') = 'teen'
    when p_space in ('adult_20','adult_30') then coalesce((select age_group from profiles where id = auth.uid()), '') in ('adult_20','adult_30')
    else false end;
$$;

-- 읽기: 전체 공간은 로그인 없이도 가능, 나이대 공간은 그 나이대만. 보낸 사람 id는 내려주지 않음
drop function if exists public.list_lounge(text, bigint);
create or replace function public.list_lounge(p_space text, p_lounge text, p_after bigint default 0)
returns table (id bigint, sender_nick text, sender_tag text, body text, created_at timestamptz, mine boolean,
               reply_to bigint, reply_nick text, reply_body text)
language sql stable security definer set search_path = public as $$
  select * from (
    select m.id, m.sender_nick, m.sender_tag, m.body, m.created_at, coalesce(m.sender = auth.uid(), false),
           m.reply_to,
           r.sender_nick || '#' || r.sender_tag,
           case when r.id is null then null
                when r.hidden or exists (select 1 from blocks b where b.blocker = auth.uid() and b.blocked = r.sender)
                  then '보이지 않는 글이에요'
                else left(r.body, 60) end
      from lounge_messages m
      left join lounge_messages r on r.id = m.reply_to
     where m.space = p_space
       and m.lounge = p_lounge
       and can_use_space(p_space)
       and m.id > coalesce(p_after, 0)
       and not m.hidden
       and not exists (select 1 from blocks b where b.blocker = auth.uid() and b.blocked = m.sender)
     order by m.id desc
     limit 100
  ) t order by id;
$$;

-- 최근 글들의 이모티콘 공감 수
drop function if exists public.lounge_counts(text);
drop function if exists public.lounge_counts(text, text);
create or replace function public.lounge_counts(p_space text, p_lounge text)
returns table (id bigint, emoji text, cnt int, mine boolean)
language sql stable security definer set search_path = public as $$
  select x.message_id, x.emoji, count(*)::int, coalesce(bool_or(x.user_id = auth.uid()), false)
    from lounge_reactions x
   where can_use_space(p_space)
     and x.message_id in (select m.id from lounge_messages m
                           where m.space = p_space and m.lounge = p_lounge order by m.id desc limit 150)
   group by x.message_id, x.emoji
   order by x.message_id, min(x.created_at);
$$;

-- 공감 누르기/취소 (이모티콘만 허용: 글자·숫자·공백 불가, 한 글에 한 사람당 최대 5종류)
drop function if exists public.toggle_react(bigint);
create or replace function public.toggle_react(p_message bigint, p_emoji text default '💜') returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int; sp text; e text := trim(coalesce(p_emoji, ''));
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if char_length(e) < 1 or char_length(e) > 12 or e ~ '[[:alnum:][:space:]]' or e ~ '[!-~]' then
    raise exception 'bad_emoji';
  end if;
  insert into profiles as p (id) values (me) on conflict on constraint profiles_pkey do nothing;
  if is_banned(me) then raise exception 'banned'; end if;
  select space into sp from lounge_messages where id = p_message;
  if sp is null or not can_use_space(sp) then raise exception 'age_not_allowed'; end if;
  if exists (select 1 from lounge_reactions where message_id = p_message and user_id = me and emoji = e) then
    delete from lounge_reactions where message_id = p_message and user_id = me and emoji = e;
  else
    if (select count(*) from lounge_reactions where message_id = p_message and user_id = me) >= 5 then
      raise exception 'too_many_reactions';
    end if;
    insert into lounge_reactions(message_id, user_id, emoji) values (p_message, me, e);
  end if;
  select count(*) into n from lounge_reactions where message_id = p_message and emoji = e;
  return n;
end $$;

drop function if exists public.send_lounge(text, text);
drop function if exists public.send_lounge(text, text, bigint);
create or replace function public.send_lounge(p_space text, p_lounge text, p_body text, p_reply bigint default null)
returns table (id bigint, sender_nick text, sender_tag text, body text, created_at timestamptz, mine boolean,
               reply_to bigint, reply_nick text, reply_body text)
language plpgsql security definer set search_path = public as $$
declare r lounge_messages; q lounge_messages;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  insert into profiles as p (id) values (auth.uid()) on conflict on constraint profiles_pkey do nothing;
  insert into lounge_messages(space, lounge, sender, body, reply_to)
  values (p_space, p_lounge, auth.uid(), left(p_body, 300), p_reply)
  returning * into r;
  select * into q from lounge_messages where lounge_messages.id = r.reply_to;
  return query select r.id, r.sender_nick, r.sender_tag, r.body, r.created_at, true,
                      r.reply_to, q.sender_nick || '#' || q.sender_tag, left(q.body, 60);
end $$;

-- 신고 = 신고 기록 + 그 사람 글이 나에게 안 보이게
create or replace function public.report_lounge(p_message bigint, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m lounge_messages;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  insert into profiles(id) values (me) on conflict (id) do nothing;
  select * into m from lounge_messages where id = p_message;
  if m.id is null or m.sender = me then raise exception 'bad_message'; end if;
  insert into lounge_reports(message_id, space, lounge, reporter, reported, reason)
  values (m.id, m.space, m.lounge, me, m.sender, left(p_reason, 300));
  insert into blocks(blocker, blocked) values (me, m.sender) on conflict do nothing;
end $$;

-- ---------- 관리자 ----------

create or replace function public.admin_ban(p_user uuid, p_days int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update profiles set banned_until = now() + make_interval(days => p_days) where id = p_user;
  -- 정지된 사람의 글은 모두 숨김
  update lounge_messages set hidden = true where sender = p_user;
end $$;

create or replace function public.admin_resolve_lounge(p_report bigint, p_hide boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update lounge_reports set status = 'resolved' where id = p_report;
  if p_hide then
    update lounge_messages set hidden = true
     where id = (select message_id from lounge_reports where id = p_report);
  end if;
end $$;

-- ---------- RLS ----------

alter table public.profiles        enable row level security;
alter table public.blocks          enable row level security;
alter table public.lounge_messages enable row level security;
alter table public.lounge_reports  enable row level security;
alter table public.lounge_reactions enable row level security;  -- 함수로만 접근

drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles for select using (id = auth.uid() or public.is_admin());

drop policy if exists blocks_own on public.blocks;
create policy blocks_own on public.blocks for select using (blocker = auth.uid());

-- 일반 사용자는 list_lounge / send_lounge 함수로만. 직접 조회는 관리자만
drop policy if exists lounge_admin on public.lounge_messages;
create policy lounge_admin on public.lounge_messages for select using (public.is_admin());

drop policy if exists lounge_reports_admin on public.lounge_reports;
create policy lounge_reports_admin on public.lounge_reports for select using (public.is_admin());

-- ---------- 관리자 지정 (로그인 후 본인 id로 1회 실행) ----------
-- update public.profiles set is_admin = true where id = '여기에-내-user-id';
