-- No importer endpoint. This private ledger is populated only during first import.
create table august.import_origin (
  singleton boolean primary key default true check(singleton),
  digest text not null check(digest ~ '^[0-9a-f]{64}$'),
  provenance jsonb not null
);
alter table august.import_origin enable row level security;
revoke all on august.import_origin from public,anon,authenticated,august_writer;

create or replace function august.validate(k text, b jsonb) returns void language plpgsql set search_path='' as $$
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
        perform august.valid(august.shape(i,array['id','name','price','ingredients'],array['addons'])
          and august.txt(i->'id') and not (i->>'id'=any(ids)) and august.txt(i->'name')
          and august.txt(i->'price') and august.txt(i->'ingredients',0,2000));
        if i?'addons' then
          perform august.valid(jsonb_typeof(i->'addons')='array'
            and not exists(select from jsonb_array_elements(i->'addons') a where august.txt(a,0,2000) is not true));
        end if;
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
      case when k='news' then array['content'] else array['details','time','price','spots'] end,array['thumbnail','sort_order'])
      and (not b?'sort_order' or (jsonb_typeof(b->'sort_order')='number' and (b->>'sort_order') ~ '^[0-9]{1,9}$'))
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
      and regexp_replace(rich,'</?(p|br|em|strong|ul|ol|li|h2|h3|u)>|</a>|<a href="mailto:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}">','','g') !~ '[<>]');
    if b?'thumbnail' then
      img:=b->>'thumbnail';
      perform august.valid(august.txt(b->'thumbnail',0) and (img='' or
        (img ~ '^[a-f0-9]{64}[.](png|jpg|webp)$' and exists(
          select from storage.objects where bucket_id='august-private' and name=img))));
    end if;
  else perform august.valid(false);
  end case;
end $$;


-- Use exactly the same projection on initial load and normal publication.
create function august.project(d august.drafts) returns jsonb language plpgsql set search_path='' as $$
declare projection jsonb;
begin
  if d.deleted or (d.kind='bottle' and (not (d.body->>'is_active')::boolean or
      exists(select from august.categories where id=d.category_id and slug='gin'))) then
    return null;
  end if;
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
  return projection;
end $$;

-- Count lost identities, not net changes. Replacements and moves cannot mask a drop.
create function august.loss_review() returns jsonb language sql stable set search_path='' as $$
  with diff as (
    select p.id,p.body->>'category_slug' as slug,
      (d.deleted or not (d.body->>'is_active')::boolean or c.slug is distinct from p.body->>'category_slug') as lost
    from public.august_published p left join august.drafts d using(kind,id)
    left join august.categories c on c.id=d.category_id where p.kind='bottle'
  ), stats as (
    select slug,count(*) as previous,count(*) filter(where lost) as removed,
      jsonb_agg(id order by id) filter(where lost) as ids from diff group by slug
  )
  select case when sum(removed) >= 6 or bool_or(removed=previous or (removed>=3 and removed*5>=previous))
    then jsonb_object_agg(slug,jsonb_build_object('before',previous,'leaving',ids)) filter(where removed>0)
    end from stats
$$;
revoke all on function august.project(august.drafts),august.loss_review() from public,anon,authenticated;
grant execute on function august.project(august.drafts),august.loss_review() to august_writer;

create function public.august_loss_review() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform august.require_editor();
  return jsonb_build_object('draft',(select draft from august.state),'confirmation',august.loss_review());
end $$;

drop function public.august_change(uuid,text,bigint,text,text,jsonb,bigint,text[]);
create function public.august_change(p_op uuid,p_action text,p_expected bigint,
    p_kind text default null,p_id text default null,p_body jsonb default null,p_restore bigint default null, p_removed text[] default null,
    p_confirm jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  editor uuid:=august.require_editor();
  fingerprint text:=encode(sha256(convert_to(jsonb_build_array(p_action,p_expected,p_kind,p_id,p_body,p_restore,p_removed,p_confirm)::text,'UTF8')),'hex');
  receipt august.receipts; state_row august.state; d august.drafts;
  body_new jsonb; rev bigint; result_new jsonb; projection jsonb; loss jsonb;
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
    loss:=august.loss_review();
    if loss is not null and loss is distinct from p_confirm then
      raise sqlstate 'PT409' using message='review_category_losses';
    end if;
    for d in select * from august.drafts where dirty order by kind,id loop
      if d.deleted or (d.kind='bottle' and (not (d.body->>'is_active')::boolean or
         exists(select from august.categories where id=d.category_id and slug='gin'))) then
        delete from public.august_published where kind=d.kind and id=d.id;
      else
        projection:=august.project(d);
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
    perform august.valid(p_confirm is null and p_removed is null and p_kind is not null and p_id is not null and p_action in ('save','delete','restore'));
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


grant create on schema public to august_writer;
revoke all on function public.august_change(uuid,text,bigint,text,text,jsonb,bigint,text[],jsonb),public.august_loss_review() from public,anon,authenticated;
grant execute on function public.august_change(uuid,text,bigint,text,text,jsonb,bigint,text[],jsonb),public.august_loss_review() to authenticated;
alter function public.august_change(uuid,text,bigint,text,text,jsonb,bigint,text[],jsonb) owner to august_writer;
alter function public.august_loss_review() owner to august_writer;
revoke create on schema public from august_writer;

-- Original files remain in a private bucket. Access follows publication, not upload.
create policy august_live_image on storage.objects for select to anon,authenticated
using(bucket_id='august-private' and exists(
  select from public.august_published where kind in ('news','tasting') and body->>'thumbnail'=storage.objects.name
));
