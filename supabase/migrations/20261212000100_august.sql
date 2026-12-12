-- August only. Membership and category setup are administrative operations.
create role august_writer nologin noinherit nobypassrls;
grant august_writer to postgres;
create schema august;
revoke all on schema august from public, anon, authenticated;
grant usage on schema august to august_writer;

alter default privileges in schema august revoke execute on functions from public;

create table august.editors (
  id uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default true
);
create table august.categories (
  id uuid primary key, slug text unique not null check (slug in ('whiskey','rum','gin')),
  name text not null, sort_order integer not null
);
create table august.state (
  singleton boolean primary key default true check(singleton),
  draft bigint not null default 0, published bigint not null default 0
);
insert into august.state default values;

-- Fixed restaurant types. Document IDs for singletons are their type names.
create table august.drafts (
  kind text not null check(kind in ('bottle','menu','contact','hours','news','tasting')),
  id text not null, primary key(kind,id),
  check(case when kind in ('menu','hours','contact') then id=kind
             else id ~ '^[a-zA-Z0-9_-]{1,100}$' end),
  check(kind <> 'bottle' or id=(id::uuid)::text),
  body jsonb not null check(jsonb_typeof(body)='object'),
  category_id uuid generated always as
    (case when kind='bottle' then (body->>'category_id')::uuid end) stored references august.categories(id),
  check(kind <> 'bottle' or category_id is not null),
  revision bigint not null check(revision>0), deleted boolean not null default false,
  dirty boolean not null default true
);
create table august.history (
  kind text, id text, revision bigint, primary key(kind,id,revision),
  foreign key(kind,id) references august.drafts(kind,id),
  body jsonb not null, deleted boolean not null, actor uuid not null,
  recorded_at timestamptz not null default clock_timestamp()
);
create table august.receipts (
  actor uuid, operation uuid, primary key(actor,operation),
  request_hash text not null, result jsonb not null,
  recorded_at timestamptz not null default clock_timestamp()
);
create table public.august_published (
  kind text not null, id text not null, primary key(kind,id), body jsonb not null
);
alter table public.august_published enable row level security;
revoke all on public.august_published from public, anon, authenticated;
grant select on public.august_published to anon,authenticated;
create policy public_read on public.august_published for select to anon,authenticated using(true);
grant select,insert,update,delete on public.august_published to august_writer;
create policy publish on public.august_published to august_writer using(true) with check(true);

do $$
declare t text;
begin
  foreach t in array array['editors','categories','state','drafts','history','receipts'] loop
    execute format('alter table august.%I enable row level security',t);
    execute format('revoke all on august.%I from public,anon,authenticated',t);
    execute format('grant select on august.%I to august_writer',t);
    execute format('create policy internal on august.%I to august_writer using(true) with check(true)',t);
  end loop;
end $$;
grant insert,update on august.drafts to august_writer;
grant update on august.state to august_writer;
grant insert on august.history,august.receipts to august_writer;

-- No client uploads or public object access. Trusted image ingestion belongs to the CMS phase.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('august-private','august-private',false,2097152,array['image/png','image/webp','image/jpeg']);
grant usage on schema storage to august_writer;
grant select on storage.objects to august_writer;
create policy august_check_image on storage.objects for select to august_writer
using(bucket_id='august-private');

-- One private, read-only definer check. No grant on Auth tables for the writer.
create function august.live_session() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from auth.sessions s where s.id=(auth.jwt()->>'session_id')::uuid
    and s.user_id=auth.uid() and (s.not_after is null or s.not_after>now()))
$$;

create function august.require_editor() returns uuid language plpgsql stable set search_path='' as $$
-- PostgREST supplies these claims only after signature verification.
declare claims jsonb := nullif(current_setting('request.jwt.claims',true),'')::jsonb;
        actor uuid := (claims->>'sub')::uuid;
begin
  if (claims->>'aal') is distinct from 'aal2' or not august.live_session() or
     not exists(select from august.editors e where e.id=actor and active)
  then raise insufficient_privilege using message='editor_required'; end if;
  return actor;
end $$;

create function august.valid(ok boolean) returns void language plpgsql set search_path='' as $$
begin
  if ok is not true then raise exception 'invalid_content' using errcode='22023'; end if;
end $$;
create function august.shape(v jsonb, required text[], optional text[] default '{}')
returns boolean language sql immutable set search_path='' as $$
  select jsonb_typeof(v)='object' and v ?& required and (v - (required || optional))='{}'::jsonb
$$;
create function august.txt(v jsonb, minlen int default 1, maxlen int default 500)
returns boolean language sql immutable set search_path='' as $$
  select jsonb_typeof(v)='string' and length(btrim(v#>>'{}'))>=minlen
    and length(v#>>'{}')<=maxlen and (v#>>'{}') !~ '[<>]'
$$;

create function august.validate(k text, b jsonb) returns void language plpgsql set search_path='' as $$
declare s jsonb; i jsonb; ids text[]:='{}'; rich text; field text; img text;
begin
  perform august.valid(jsonb_typeof(b)='object' and octet_length(b::text)<=262144);
  case k
  when 'bottle' then
    perform august.valid(august.shape(b,array['category_id','name','price_text','metadata','is_active','sort_order'],array['description'])
      and august.txt(b->'name') and august.txt(b->'category_id')
      and jsonb_typeof(b->'is_active')='boolean'
      and jsonb_typeof(b->'sort_order')='number' and (b->>'sort_order') ~ '^[0-9]{1,9}$'
      and august.txt(b->'price_text') and (b->>'price_text') ~ '^[0-9]{1,8}([.][0-9]{1,2})?$'
      and (not b?'description' or b->'description'='null' or august.txt(b->'description',0,8000))
      and august.shape(b->'metadata','{}',array['namn','alder','ålder','procent','fat','rokighet','rökighet',
        'destilleri','serie','flaska','region','land','stil','importor','importör','buteljerad','buteljerare','fritext','pris','lagerantal']));
    for field,i in select * from jsonb_each(b->'metadata') loop
      perform august.valid(i='null' or august.txt(i,0,8000) or jsonb_typeof(i)='number');
    end loop;
  when 'menu' then
    perform august.valid(august.shape(b,array['sections']) and jsonb_array_length(b->'sections') between 1 and 100);
    for s in select value from jsonb_array_elements(b->'sections') loop
      perform august.valid(august.shape(s,array['id','title','items']) and august.txt(s->'id') and august.txt(s->'title')
        and not (s->>'id'=any(ids)) and jsonb_array_length(s->'items') between 1 and 200);
      ids:=array_append(ids,s->>'id');
      for i in select value from jsonb_array_elements(s->'items') loop
        perform august.valid(august.shape(i,array['id','name','price','ingredients'])
          and august.txt(i->'id') and not (i->>'id'=any(ids)) and august.txt(i->'name')
          and august.txt(i->'price') and august.txt(i->'ingredients',0,2000));
        ids:=array_append(ids,i->>'id');
      end loop;
    end loop;
  when 'hours' then
    perform august.valid(august.shape(b,array['lines']) and jsonb_array_length(b->'lines') between 1 and 100);
    for i in select value from jsonb_array_elements(b->'lines') loop perform august.valid(august.txt(i)); end loop;
  when 'contact' then
    perform august.valid(august.shape(b,array['street','postalCode','city','telephone','phoneDisplay','email'])
      and b->>'email' ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
      and b->>'telephone' ~ '^[+]?[0-9]{6,16}$');
    for i in select value from jsonb_each(b) loop perform august.valid(august.txt(i)); end loop;
  when 'tasting','news' then
    perform august.valid(august.shape(b,array['title','date','excerpt'] ||
      case when k='news' then array['content'] else array['details','time','price','spots'] end,array['thumbnail'])
      and august.txt(b->'title') and august.txt(b->'excerpt',0,4000)
      and (b->>'date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and (b->>'date')::date is not null);
    if k='tasting' then
      perform august.valid((b->>'time') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and jsonb_typeof(b->'price')='number' and (b->>'price') ~ '^[0-9]{1,8}$'
        and jsonb_typeof(b->'spots')='number' and (b->>'spots') ~ '^[0-9]{1,5}$');
    end if;
    field:=case when k='news' then 'content' else 'details' end;
    rich:=b->>field;
    perform august.valid(jsonb_typeof(b->field)='string' and length(rich) between 1 and 100000
      and regexp_replace(rich,'</?(p|br|em|strong|ul|ol|li|h2|h3)>','','g') !~ '[<>]');
    if b?'thumbnail' then
      img:=b->>'thumbnail';
      perform august.valid(august.txt(b->'thumbnail',0) and (img='' or
        (img ~ '^[a-f0-9]{64}[.](png|jpg|webp)$' and exists(
          select from storage.objects where bucket_id='august-private' and name=img))));
    end if;
  else perform august.valid(false);
  end case;
end $$;

-- Private editor view. One statement sees the draft counter and its corresponding rows.
create function public.august_review() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform august.require_editor();
  return (select jsonb_build_object('draft',draft,'published',published,
    'categories',(select coalesce(jsonb_agg(c order by sort_order,id),'[]') from august.categories c),
    'rows',(select coalesce(jsonb_agg(d order by kind,id),'[]') from august.drafts d)) from august.state);
end $$;

create function public.august_history(p_kind text,p_id text) returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform august.require_editor();
  return query select to_jsonb(h) from august.history h where kind=p_kind and id=p_id order by revision desc;
end $$;

create function public.august_receipt(p_op uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare editor uuid:=august.require_editor();
begin
  return (select result from august.receipts where actor=editor and operation=p_op);
end $$;

-- A single short transaction per edit/publication. No lock spans a user interaction.
create function public.august_change(p_op uuid,p_action text,p_expected bigint,
    p_kind text default null,p_id text default null,p_body jsonb default null,p_restore bigint default null, p_removed text[] default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  editor uuid:=august.require_editor();
  fingerprint text:=encode(sha256(convert_to(jsonb_build_array(p_action,p_expected,p_kind,p_id,p_body,p_restore,p_removed)::text,'UTF8')),'hex');
  receipt august.receipts; state_row august.state; d august.drafts;
  body_new jsonb; rev bigint; result_new jsonb; projection jsonb;
begin
  perform august.valid(p_op is not null and p_expected>=0);
  select * into strict state_row from august.state for update;
  select * into receipt from august.receipts where actor=editor and operation=p_op;
  if found then
    if receipt.request_hash<>fingerprint then raise sqlstate 'PT409' using message='operation_reused'; end if;
    return receipt.result;
  end if;
  if p_action='publish' then
    perform august.valid(p_kind is null and p_id is null and p_body is null and p_restore is null);
    if p_expected<>state_row.draft or state_row.draft=state_row.published then
      raise sqlstate 'PT409' using message='review_required';
    end if;
    -- Require the exact list of disappearing published bottles. No emptying a live list.
    if coalesce(p_removed,'{}') is distinct from array(
      select p.id from public.august_published p join august.drafts x using(kind,id)
        join august.categories c on c.id=x.category_id
      where p.kind='bottle' and x.dirty and (x.deleted or not (x.body->>'is_active')::boolean or c.slug='gin')
      order by p.id)
    then raise sqlstate 'PT409' using message='confirm_removed_ids'; end if;
    for d in select * from august.drafts where dirty order by kind,id loop
      if d.deleted or (d.kind='bottle' and (not (d.body->>'is_active')::boolean or
         exists(select from august.categories where id=d.category_id and slug='gin'))) then
        delete from public.august_published where kind=d.kind and id=d.id;
      else
        perform august.validate(d.kind,d.body);
        projection:=d.body;
        if d.kind='bottle' then
          -- Build explicit public fields, even if private metadata grows later.
          select jsonb_build_object('name',d.body->'name','description',d.body->'description',
            'price_text',d.body->'price_text','sort_order',d.body->'sort_order',
            'category_id',c.id,'category_slug',c.slug,'category',c.name,'category_sort_order',c.sort_order,
            'metadata',(select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each(d.body->'metadata')
              where key in ('namn','alder','ålder','procent','fat','rokighet','rökighet','destilleri','serie',
                'flaska','region','land','stil','importor','importör','buteljerad','buteljerare','fritext','pris')))
          into strict projection from august.categories c where c.id=d.category_id;
        end if;
        insert into public.august_published values(d.kind,d.id,projection)
          on conflict(kind,id) do update set body=excluded.body;
      end if;
    end loop;
    if cardinality(p_removed)>0 and not exists(select from public.august_published where kind='bottle')
    then raise sqlstate 'PT409' using message='empty_catalogue'; end if;
    update august.drafts set dirty=false where dirty;
    update august.state set published=draft where singleton;
    result_new:=jsonb_build_object('published',state_row.draft);
  else
    perform august.valid(p_removed is null and p_kind is not null and p_id is not null and p_action in ('save','delete','restore'));
    select * into d from august.drafts where kind=p_kind and id=p_id;
    if coalesce(d.revision,0)<>p_expected then raise sqlstate 'PT409' using message='stale_revision'; end if;
    rev:=p_expected+1;
    case p_action
    when 'save' then
      perform august.valid(p_restore is null and p_body is not null and d.deleted is not true);
      body_new:=p_body;
    when 'delete' then
      perform august.valid(d.deleted=false and p_kind in ('bottle','news','tasting') and p_body is null and p_restore is null);
      body_new:=d.body;
    when 'restore' then
      perform august.valid(p_body is null and p_restore is not null);
      select body into body_new from august.history where kind=p_kind and id=p_id and revision=p_restore and not deleted;
      perform august.valid(found);
    end case;
    if p_action<>'delete' then perform august.validate(p_kind,body_new); end if;
    insert into august.drafts(kind,id,body,revision,deleted) values(p_kind,p_id,body_new,rev,p_action='delete')
      on conflict(kind,id) do update set body=excluded.body, revision=excluded.revision, deleted=excluded.deleted, dirty=true;
    insert into august.history(kind,id,revision,body,deleted,actor) values(p_kind,p_id,rev,body_new,p_action='delete',editor);
    update august.state set draft=draft+1 where singleton returning draft into state_row.draft;
    result_new:=jsonb_build_object('id',p_id,'kind',p_kind,'revision',rev,'draft',state_row.draft);
  end if;
  insert into august.receipts(actor,operation,request_hash,result) values(editor,p_op,fingerprint,result_new);
  return result_new;
end $$;

-- Explicit grants even in environments with permissive defaults for public functions.
revoke execute on all functions in schema august from public,anon,authenticated;
grant execute on all functions in schema august to august_writer;
grant create on schema public to august_writer;
do $$
declare f regprocedure;
begin
  foreach f in array array['public.august_review()'::regprocedure,'public.august_history(text,text)'::regprocedure,
    'public.august_receipt(uuid)'::regprocedure,'public.august_change(uuid,text,bigint,text,text,jsonb,bigint,text[])'::regprocedure] loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
    execute format('grant execute on function %s to authenticated',f);
    execute format('alter function %s owner to august_writer',f);
  end loop;
end $$;
revoke create on schema public from august_writer;
