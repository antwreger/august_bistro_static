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
    perform august.valid(exists(select from jsonb_array_elements(b->'sections') sec where jsonb_array_length(sec->'items')>0));
    for s in select value from jsonb_array_elements(b->'sections') loop
      perform august.valid(august.shape(s,array['id','title','items']) and august.txt(s->'id') and august.txt(s->'title')
        and not (s->>'id'=any(ids)) and jsonb_array_length(s->'items') between 0 and 200);
      ids:=array_append(ids,s->>'id');
      for i in select value from jsonb_array_elements(s->'items') loop
        perform august.valid(august.shape(i,array['id','name','price','ingredients'],array['addons'])
          and august.txt(i->'id') and not (i->>'id'=any(ids)) and august.txt(i->'name')
          and august.txt(i->'price',0) and august.txt(i->'ingredients',0,2000));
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
      and regexp_replace(rich,'</?(p|br|em|strong|ul|ol|li|h[1-6]|u|span|blockquote|s)>|</a>|<a href="(https?://|mailto:|tel:|sms:)[^"<>[:space:]]+"( target="_blank" rel="noopener noreferrer")?>|<img src="/images/cms/[a-f0-9]{64}[.](webp|jpg|png)"( alt="[^"<>]*")?>','','g') !~ '[<>]');
    for img in select m[1] from regexp_matches(rich,'<img src="/images/cms/([^"]+)"','g') m loop
      perform august.valid(exists(select from storage.objects where bucket_id='august-private' and name=img));
    end loop;
    if b?'thumbnail' then
      img:=b->>'thumbnail';
      perform august.valid(august.txt(b->'thumbnail',0) and (img='' or
        (img ~ '^[a-f0-9]{64}[.](png|jpg|webp)$' and exists(
          select from storage.objects where bucket_id='august-private' and name=img))));
    end if;
  else perform august.valid(false);
  end case;
end $$;


-- Only the image referenced by an actual published image tag may be read.
alter policy august_live_image on storage.objects using (
  bucket_id='august-private' and name ~ '^[0-9a-f]{64}[.](png|jpg|webp)$'
  and exists(select from public.august_published p where p.kind in ('news','tasting')
    and (p.body->>'thumbnail'=storage.objects.name
      or strpos(coalesce(p.body->>'content',p.body->>'details',''),'<img src="/images/cms/'||storage.objects.name||'"')>0)));

-- The old staging primitive is internal only. Its transaction and revision checks are reused.
revoke execute on function public.august_change(uuid,text,bigint,text,text,jsonb,bigint,text[],jsonb) from authenticated;

create function public.august_commit(p_op uuid,p_action text,p_kind text default null,p_id text default null,
  p_expected bigint default null,p_body jsonb default null,p_restore bigint default null,p_ack text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  editor uuid:=august.require_editor();
  fp text:=encode(sha256(convert_to(jsonb_build_array(p_action,p_kind,p_id,p_expected,p_body,p_restore)::text,'UTF8')),'hex');
  prior august.receipts; d august.drafts; projected jsonb; old_category text;
  seq bigint; response jsonb; recent integer; in_group integer; remaining integer; challenge text;
begin
  perform august.valid(p_op is not null);
  select draft into strict seq from august.state where singleton for update;
  select * into prior from august.receipts where actor=editor and operation=p_op;
  if found then
    if p_action='cancel' or prior.result->>'state'='cancelled' then return prior.result; end if;
    if prior.request_hash<>fp then raise sqlstate 'PT409' using message='operation_reused'; end if;
    return prior.result;
  end if;
  if p_action='cancel' then response:=jsonb_build_object('state','cancelled');
  elsif p_action='media' then
    perform august.valid(p_id ~ '^[a-f0-9]{64}[.](png|jpg|webp)$' and exists(
      select from storage.objects where name=p_id and bucket_id='august-private'));
    response:=jsonb_build_object('url','/_cms/media/'||p_id);
  else
    perform august.valid(p_action in ('save','restore','delete'));
    if exists(select from august.drafts where kind=p_kind and id=p_id and dirty) then
      raise sqlstate 'PT409' using message='pending_draft';
    end if;
    -- The nested operation has a private UUID. The caller's UUID identifies the entire commit.
    response:=public.august_change(gen_random_uuid(),p_action,p_expected,p_kind,p_id,p_body,p_restore);
    select * into strict d from august.drafts where kind=p_kind and id=p_id;
    projected:=august.project(d);
    if p_kind='bottle' then
      select body->>'category_slug' into old_category from public.august_published where kind='bottle' and id=p_id;
      if old_category is not null and old_category is distinct from projected->>'category_slug' then
        if projected is null and not exists(select from public.august_published where kind='bottle' and id<>p_id) then
          raise sqlstate 'PT409' using message='empty_catalogue';
        end if;
        -- Count distinct IDs across editors for 24 hours, including category moves.
        select count(distinct result->>'id')+1,
               count(distinct result->>'id') filter(where result->>'leaving'=old_category)+1
        into recent,in_group from august.receipts
        where recorded_at>=now()-interval '24 hours' and result?'leaving' and result->>'id'<>p_id;
        select count(*) into remaining from public.august_published
          where kind='bottle' and body->>'category_slug'=old_category and id<>p_id;
        if recent>=6 or remaining=0 or (in_group>=3 and in_group*5>=remaining+in_group) then
          challenge:=encode(sha256(convert_to(concat_ws('|',editor,p_op,fp,seq,recent,in_group,remaining),'UTF8')),'hex');
          if p_ack is distinct from challenge then
            raise sqlstate 'PT409' using message='confirm_loss',detail=jsonb_build_object(
              'challenge',challenge,'category',old_category,'remaining',remaining,'recent',recent)::text;
          end if;
        end if;
        response:=response||jsonb_build_object('leaving',old_category);
      end if;
    end if;
    if projected is null then
      delete from public.august_published where kind=p_kind and id=p_id;
    else
      insert into public.august_published values(p_kind,p_id,projected)
        on conflict(kind,id) do update set body=excluded.body;
    end if;
    update august.drafts set dirty=false where kind=p_kind and id=p_id;
    update august.state set published=draft where singleton and not exists(select from august.drafts where dirty);
  end if;
  insert into august.receipts(actor,operation,request_hash,result) values(editor,p_op,fp,response);
  return response;
end $$;

create function public.august_versions(p_kind text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform august.require_editor();
  return (select coalesce(jsonb_agg(to_jsonb(h)-'actor' order by recorded_at desc,id),'[]')
    from august.history h where kind=p_kind);
end $$;
grant create on schema public to august_writer;
revoke all on function public.august_commit(uuid,text,text,text,bigint,jsonb,bigint,text),public.august_versions(text) from public,anon,authenticated;
grant execute on function public.august_commit(uuid,text,text,text,bigint,jsonb,bigint,text),public.august_versions(text) to authenticated;
alter function public.august_commit(uuid,text,text,text,bigint,jsonb,bigint,text) owner to august_writer;
alter function public.august_versions(text) owner to august_writer;
revoke create on schema public from august_writer;

-- Server-only storage capability. User metadata cannot set a top-level JWT claim.
-- No UPDATE or DELETE: a filename always identifies the original immutable bytes.
create policy august_media_insert on storage.objects for insert to authenticated with check (
  (select auth.jwt()->>'august_media')='ingest' and bucket_id='august-private'
  and name ~ '^[0-9a-f]{64}[.](png|jpg|webp)$'
);
create policy august_media_read on storage.objects for select to authenticated using (
  (select auth.jwt()->>'august_media')='ingest' and bucket_id='august-private'
  and name ~ '^[0-9a-f]{64}[.](png|jpg|webp)$'
);
