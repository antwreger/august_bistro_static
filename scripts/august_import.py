"""One-way local rehearsal. No remote URL, role changes or data replacement."""
import argparse, base64, collections, copy, hashlib, json, os, re, subprocess, sys
import urllib.parse, urllib.request, urllib.error, uuid, tarfile
from pathlib import Path

PROJECT = 'august-bistro-stage1'
TARGET = 'supabase_db_' + PROJECT
SOURCE = 'august-restore-17'
HOST = 'http://127.0.0.1:58421'
ACTOR = str(uuid.uuid5(uuid.NAMESPACE_URL,'urn:august:initial-import'))
class Stop(Exception): pass
def check(ok, message):
    if not ok: raise Stop(message)
def sha(b): return hashlib.sha256(b).hexdigest()
def canonical(x): return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
def run(*cmd,data=None):
    p=subprocess.run(cmd,input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=50)
    check(p.returncode==0,'Local process failed: '+cmd[0])
    return p.stdout.decode().strip()
def db(sql,source=False):
    if source: sql="begin read only;set local timezone='UTC';"+sql+";rollback;"
    return run('docker','exec','-i',SOURCE if source else TARGET,'psql','-XqAt','-v','ON_ERROR_STOP=1',
               '-U','postgres','-d','platform' if source else 'postgres',data=sql.encode())
def local_only():
    check(not any(os.environ.get(k) for k in ('PGHOST','PGDATABASE','PGSERVICE','DATABASE_URL','SUPABASE_URL',
        'SUPABASE_DB_URL','SUPABASE_PROJECT_ID','DOCKER_CONTEXT')) and not Path('supabase/.temp/project-ref').exists(),
        'linked or external environment refused')
    check(json.loads(Path('supabase/config.jsonc').read_text())['project_id']==PROJECT,'wrong project')
    socket=os.environ.get('DOCKER_HOST') or run('docker','context','inspect','--format','{{.Endpoints.docker.Host}}')
    check(socket.startswith('unix:///'),'local Docker socket required')
def guard():
    local_only()
    check(run('docker','inspect','--format','{{.HostConfig.NetworkMode}}',SOURCE)=='none','source must be offline')
    check(run('docker','inspect','--format','{{index .Config.Labels "com.supabase.cli.project"}}',TARGET)==PROJECT,'wrong container')
    check(db("select current_database()='postgres' and exists(select from supabase_migrations.schema_migrations where version='20261212000200')")=='t','wrong schema')
    env=dict(re.findall('^(\\w+)="([^"]*)"',run('supabase','status','-o','env'),re.M))
    check(env['API_URL']==HOST and urllib.parse.urlsplit(env['DB_URL']).netloc.split('@')[-1]=='127.0.0.1:58422','wrong ports')
    return env
def archive_files(path):
    path=path.resolve()
    check(path.name=='migration.tar' and path.parent.is_relative_to(Path.home()/'Library/Application Support/AugustBistro')
          and not (path.stat().st_mode & 0o077 or path.parent.stat().st_mode & 0o077),'unsafe archive location or mode')
    check(sha(path.read_bytes())==path.with_name('migration.sha256').read_text().split()[0],'archive checksum mismatch')
    with tarfile.open(path) as arc:
        check(all(m.isfile() for m in arc),'non-file member')
        contents={m.name:arc.extractfile(m).read() for m in arc}
        check(len(contents)==len(arc.getmembers()),'duplicate archive path')
    manifest=json.loads(contents.pop('manifest.json'))
    check({n:[sha(b),len(b)] for n,b in contents.items()}==manifest,'manifest mismatch')
    return contents
def bundle(path):
    contents=archive_files(path)
    expected=json.loads(contents['expected.json'])
    for k in ('hours','news','tastings','menu_items','menu_sections'):
        check(expected[k][0]==0,'alternative source needs review: '+k)
    check(not set(expected).difference(['items','categories','tenant_content','tenants','bottles','hours','news','tastings',
       'menu_items','menu_sections','admin_auth','admins','platform_chat_channels','platform_chat_messages',
       'platform_chat_attachments','@types','@constraints','@counts','@legacy','@sequences']),'unknown source tables')

    for t in ('items','categories','tenant_content','tenants','bottles'):
        digest=db("""select json_build_array(count(*),encode(sha256(convert_to(coalesce(string_agg(to_jsonb(x)::text,E'\\n'
          order by to_jsonb(x)::text collate "C"),''),'UTF8')),'hex')) from public."""+t+' x',True)
        check(json.loads(digest)==expected[t][:2],'source differs from backup: '+t)
    return contents

def keys(x,names,label):
    check(set(x)==set(names.split()),label+': unrecognised or missing field')
def map_source(files):
    def read(t):
        return json.loads(db("select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text collate \"C\"),'[]') from public."+t+" x",True))
    tenants=read('tenants')
    check(len(tenants)==1 and tenants[0]['slug']=='a3d_dev' and tenants[0]['active'] is True,'tenant mismatch')
    tenant=tenants[0]
    keys(tenant,'id slug name created_at active','tenant')
    provenance={'tenant':tenant,'categories':{},'items':{},'documents':{},'menu_map':{},'articles':{},'hours_aliases':{}}
    rows={}; public={}; cats={}; media={}
    def add(k,i,b,p):
        key=k,str(i)
        check(key not in rows,'duplicate ID in '+k)
        rows[key]=b
        if p is not None: public[key]=p
    def split(x):
        check(x['tenant_id']==tenant['id'],'cross-tenant row')
        return {k:x.pop(k) for k in ('tenant_id','created_at','updated_at')}
    for c in read('categories'):
        keys(c,'id name slug sort_order tenant_id created_at updated_at','category')
        provenance['categories'][c['id']]=split(c)
        cats[c['id']]=c
    check(len(cats)>0 and all(c['slug'] in ('whiskey','rum','gin') for c in cats.values()),'unknown category')
    raw=read('items')
    check(raw,'empty source')
    for item in raw:
        x=copy.deepcopy(item)
        keys(x,'id tenant_id category_id name description price_text is_active sort_order metadata created_at updated_at','bottle')
        i=x.pop('id')
        provenance['items'][i]=split(x)
        c=cats[x['category_id']]
        p=None
        check(type(x['is_active']) is bool and type(x['metadata']) is dict,'invalid bottle flags or metadata')
        if x['is_active'] and c['slug'] in ('whiskey','rum'):
            p=copy.deepcopy(x)
            del p['is_active']
            p['metadata'].pop('lagerantal',None)
            p.update(category=c['name'],category_slug=c['slug'],category_sort_order=c['sort_order'])
        add('bottle',i,x,p)
    docs={}
    for x in read('tenant_content'):
        keys(x,'key value tenant_id created_at updated_at','document')
        k=x['key']
        check(k not in docs,'duplicate document')
        provenance['documents'][k]=split(x)
        docs[k]=x['value']
    keys(docs,'menu hours tastings news','documents')
    hours=docs['hours']
    keys(hours,'line1 line2 line3 lines extraLines','hours')
    check(hours['lines']==[hours['line1'],hours['line2'],hours['line3']]+hours['extraLines'],'conflicting hours')
    provenance['hours_aliases']={k:v for k,v in hours.items() if k!='lines'}
    menu={'sections':copy.deepcopy(docs['menu'])}
    def mapped(path):
        value=str(uuid.uuid5(uuid.UUID(tenant['id']),'august-menu-v1/'+path))
        provenance['menu_map'][path]=value
        return value
    for n,s in enumerate(menu['sections']):
        keys(s,'title items','section')
        s['id']=mapped(str(n))
        for j,d in enumerate(s['items']):
            check('id' not in d,'unexpected dish identity')
            d['id']=mapped(str(n)+'/'+str(j))
    for k,obj in [('menu',menu),('hours',{'lines':hours['lines']}),('contact',json.loads(files['contact.json']))]:
        add(k,k,obj,obj)
    for k,kind in [('news','news'),('tastings','tasting')]:
        for pos,source in enumerate(docs[k]):
            x=copy.deepcopy(source)
            identity=x.pop('id')
            check(type(identity) in (str,int),'unsupported article identity')
            m={'id':identity,'position':pos}
            check('sort_order' not in x,'conflicting editorial position')
            x['sort_order']=pos
            if x.get('thumbnail'):
                m['thumbnail']=x['thumbnail']
                u=urllib.parse.urlsplit(x['thumbnail'])
                check(u.scheme=='https' and u.netloc=='augustbistro.se' and u.path.startswith('/public/'),'unknown image origin')
                img=files['web'+urllib.parse.unquote(u.path)]
                check(img[:4]==b'RIFF' and img[8:12]==b'WEBP' and len(img)<=2097152,'unsupported original image')
                name=sha(img)+'.webp';media[name]=img;x['thumbnail']=name
            provenance['articles'][kind+'/'+str(identity)]=m
            add(kind,identity,x,x)
    check(any(k=='bottle' for k,i in public),'no visible bottles')
    payload={'categories':list(cats.values()),'drafts':[dict(kind=k,id=i,body=b) for (k,i),b in rows.items()],
             'origin':provenance,'actor':ACTOR}
    payload['digest']=sha(canonical(payload).encode())
    return payload,rows,public,media,raw,docs

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args): return None
def api(env,path,admin=False,data=None):
    token=env['SERVICE_ROLE_KEY' if admin else 'ANON_KEY']
    req=urllib.request.Request(HOST+path,data=data,headers={'apikey':token,'Authorization':'Bearer '+token,'Content-Type':'image/webp'})
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect()).open(req,timeout=10) as r:
            return r.status,r.read()
    except urllib.error.HTTPError as e:return e.code,b''
def media_sync(env,media,write=False,live=False):
    for name,b in media.items():
        path='/storage/v1/object/august-private/'+name
        status,old=api(env,path,True)
        if write and status in (400,404):
            check(api(env,path,True,b)[0] in (200,201),'private upload failed')
            status,old=api(env,path,True)
        check(status==200 and old==b,'image verification failed')
        code,raw=api(env,path)
        check((code==200 and raw==b) if live else code in (400,401,403,404),'image visibility mismatch')

def input_sql(p):
    # COPY sends values separately from the fixed SQL. No source text is interpolated as SQL.
    data=base64.b64encode(canonical(p).encode()).decode()
    return """begin;set local lock_timeout='2s';set local statement_timeout='10s';
    create temporary table encoded(s text) on commit drop;
    copy encoded from stdin;
"""+data+"""
\\.
    create temporary table incoming on commit drop as
      select convert_from(decode(s,'base64'),'UTF8')::jsonb j from encoded;
    create temporary table incoming_drafts on commit drop as
      select d.* from incoming, jsonb_to_recordset(j->'drafts') d(kind text,id text,body jsonb);
    """
def install(p,public,interrupt):
    expected=[dict(kind=k,id=i,body=v) for (k,i),v in public.items()]
    db(input_sql(dict(p,expected=expected))+"""
    lock table august.state in exclusive mode;
    select august.valid(not exists(select from august.import_origin)
      and not exists(select from august.drafts) and not exists(select from august.history)
      and not exists(select from august.editors) and not exists(select from august.receipts)
      and not exists(select from august.categories) and not exists(select from public.august_published)
      and (select draft=0 and published=0 from august.state));
    insert into august.categories select c.* from incoming,jsonb_to_recordset(j->'categories')
       c(id uuid,slug text,name text,sort_order integer);
    select august.validate(kind,body) from incoming_drafts;
    insert into august.drafts(kind,id,body,revision,dirty) select kind,id,body,1,false from incoming_drafts;
    insert into august.history(kind,id,revision,body,deleted,actor)
      select kind,id,revision,body,deleted,(j->>'actor')::uuid from august.drafts,incoming;
    insert into public.august_published(kind,id,body)
      select kind,id,body from (select d.kind,d.id,august.project(d) as body from august.drafts d offset 0) p
      where body is not null;
    select august.valid((select jsonb_agg(to_jsonb(p) order by kind,id) from public.august_published p)
      = (select jsonb_agg(e order by e->>'kind',e->>'id') from incoming,jsonb_array_elements(j->'expected') e));
    update august.state set draft=1,published=1 where singleton;
    insert into august.import_origin(digest,provenance) select j->>'digest',j->'origin' from incoming;
    """+("rollback;" if interrupt else "commit;"))
def check_rows(want,got,label):
    check(set(want)==set(got),label+' identity sets differ')
    for key,v in want.items():
        if canonical(v)!=canonical(got[key]):
            fields=[name for name in v if name not in got[key] or canonical(v[name])!=canonical(got[key][name])]
            raise Stop(label+' changed fields: '+','.join(fields or ['unexpected field']))
def verify(env,p,rows,public,media,raw,docs):
    def read(q):return json.loads(db('select coalesce(jsonb_agg(to_jsonb(x)),\'[]\') from ('+q+') x'))
    check(read('select digest,provenance from august.import_origin')==[{'digest':p['digest'],'provenance':p['origin']}],'source history mismatch')
    categories=read('select * from august.categories')
    check_rows({x['id']:x for x in p['categories']},{x['id']:x for x in categories},'categories')
    drafts=read('select kind,id,body,revision,dirty,deleted from august.drafts')
    actual={(x['kind'],x['id']):x['body'] for x in drafts}
    check_rows(rows,actual,'draft')
    check(all(x['revision']==1 and not x['dirty'] and not x['deleted'] for x in drafts),'edited target version retained, automatic overwrite refused')
    history=read('select kind,id,body,revision,actor,deleted from august.history')
    check(len(history)==len(rows) and all(x['revision']==1 and x['actor']==ACTOR and not x['deleted'] for x in history),'changed history')
    check_rows(rows,{(x['kind'],x['id']):x['body'] for x in history},'initial revisions')
    check(db('select draft=1 and published=1 from august.state')=='t','changed state')
    status,response=api(env,'/rest/v1/august_published?order=kind,id')
    check(status==200,'anonymous projection unavailable')
    live=json.loads(response)
    check_rows(public,{(x['kind'],x['id']):x['body'] for x in live},'anonymous projection')
    check(all(set(x)=={'kind','id','body'} for x in live) and len(live)==len(public),'extra public data')
    media_sync(env,media,live=True)
    # Reverse the representations before comparison, including nulls, optional keys and order.
    origin=p['origin']
    rebuilt={i:dict(body,id=i,**origin['items'][i]) for (k,i),body in actual.items() if k=='bottle'}
    check_rows({item['id']:item for item in raw},rebuilt,'restored bottle')
    menu=copy.deepcopy(actual['menu','menu']['sections'])
    for n,s in enumerate(menu):
        check(s.pop('id')==origin['menu_map'][str(n)],'section mapping mismatch')
        for j,d in enumerate(s['items']):
            check(d.pop('id')==origin['menu_map'][str(n)+'/'+str(j)],'dish mapping mismatch')
    mapped={'menu':menu,'hours':dict(actual['hours','hours'],**origin['hours_aliases'])}
    for plural,k in [('news','news'),('tastings','tasting')]:
        ordered=[]
        for (kind,i),body in actual.items():
            if k!=kind:continue
            meta=origin['articles'][k+'/'+i]
            x=dict(body,id=meta['id'])
            if 'thumbnail' in meta:
                check(x['thumbnail'] in media,'missing linked file')
                x['thumbnail']=meta['thumbnail']
            check(x.pop('sort_order')==meta['position'],'editorial order mismatch')
            ordered.append((meta['position'],x))
        mapped[plural]=[x for _,x in sorted(ordered)]
    check(canonical(mapped)==canonical(docs),'editorial reverse mapping discrepancy')
    print('MATCH: all IDs, fields, categories, revisions, document order, private and public visibility, image bytes')
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('archive',type=Path)
    parser.add_argument('--mode',choices=['dry-run','apply','verify','test-interrupt'],default='dry-run')
    args=parser.parse_args()
    env=guard()
    mapped=map_source(bundle(args.archive))
    p,rows,public,media,raw,docs=mapped
    print('SOURCE:',len(raw),'bottles,',len(set(r['name'] for r in raw)),'distinct names,',len(docs['menu']),'sections,',
          sum(len(s['items']) for s in docs['menu']),'dishes,',len(docs['hours']['lines']),'hours,',
          len(docs['tastings']),'tastings,',len(docs['news']),'news,',len(media),'images')
    print('PUBLIC:',len(public),'rows,',dict(collections.Counter(v['category_slug'] for (k,i),v in public.items() if k=='bottle')))
    origin=db("select digest from august.import_origin")
    if origin:
        check(origin==p['digest'],'different snapshot, refusing to merge')
        verify(env,*mapped)
        print('NO-OP: matching import already exists')
        return
    check(args.mode!='verify','no import to verify')
    check(db("""select not exists(select from august.drafts) and not exists(select from august.categories)
       and not exists(select from august.editors) and not exists(select from public.august_published)
       and not exists(select from auth.users) and not exists(select from august.history)
       and not exists(select from august.receipts) and (select draft=0 and published=0 from august.state)""")=='t','nonempty target refused')
    # No persistent changes in preflight. Images are validated from the verified archive before upload.
    db(input_sql(p)+"""select august.validate(kind,case when kind in ('news','tasting') then body-'thumbnail' else body end)
      from incoming_drafts; rollback;""")
    print('PREFLIGHT OK: inputs verified, target empty')
    if args.mode=='dry-run':return
    media_sync(env,media,write=True)
    install(p,public,args.mode=='test-interrupt')
    if args.mode=='test-interrupt':
        check(db('select not exists(select from august.drafts) and not exists(select from public.august_published) and not exists(select from august.import_origin)')=='t','rollback failed')
        media_sync(env,media)
        print('ROLLBACK OK: no application rows, staged images remain private')
        return
    verify(env,*mapped)
    print('APPLIED AND VERIFIED')
if __name__=='__main__':
    try: main()
    except Stop as e:sys.exit('STOP: '+str(e))
    except Exception as e:sys.exit('STOP: '+type(e).__name__+' (source values withheld)')
