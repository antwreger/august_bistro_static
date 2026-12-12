"""Recreate just the offline rehearsal source from an owner-verified archive."""
from august_import import archive_files, check, local_only, run, sha, Stop
import argparse, json, re, sys, time
from pathlib import Path
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('archive',type=Path)
    parser.add_argument('--major',type=int,choices=(16,17),required=True)
    parser.add_argument('--sha256',required=True)
    args=parser.parse_args()
    local_only()
    files=archive_files(args.archive)
    check(sha(args.archive.read_bytes())==args.sha256,'trusted digest mismatch')
    # Never execute role scripts from a dump. Only create non-login owners to resolve ACLs.
    names=re.findall(r'^CREATE ROLE ([a-z0-9_]+);$',files['roles.sql'].decode(),re.M)
    check('postgres' in names and len(names)==2,'role review needed')
    name='august-restore-'+str(args.major)
    cid=run('docker','run','--pull=never','--network','none','--log-driver','none','-d','--name',name,
        '--tmpfs','/var/lib/postgresql/data:rw,nosuid,size=250m','-e','POSTGRES_HOST_AUTH_METHOD=trust',
        '-e','POSTGRES_INITDB_ARGS=--locale=C.UTF-8 --encoding=UTF8','postgres:'+str(args.major)+'-bookworm',
        '-c','listen_addresses=','-c','timezone=UTC')
    check(re.fullmatch('[a-f0-9]{64}',cid),'container not started')
    def sql(statement,db='postgres'):
        return run('docker','exec','-i',cid,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',db,data=statement.encode())
    for i in range(60):
        try:
            if sql('select not pg_is_in_recovery() and pg_postmaster_start_time() is not null')=='t' and run('docker','exec',cid,'cat','/proc/1/comm')=='postgres':
                break
        except Stop:pass
        time.sleep(.5)
    else: raise Stop('offline source not ready')
    sql(''.join('CREATE ROLE '+n+' NOLOGIN;' for n in names if n!='postgres'))
    run('docker','exec','-i',cid,'pg_restore','-U','postgres','-C','--exit-on-error','-d','postgres',data=files['platform.dump'])
    checks=json.loads(files['checks.sql.json'])
    results=sql("begin read only;set local timezone='UTC';"+';\n'.join(checks.values())+';rollback;', 'platform').splitlines()
    check(len(results)==len(checks) and dict(zip(checks,map(json.loads,results)))==json.loads(files['expected.json']),'restore differs')
    print('MATCH PostgreSQL',args.major,': all table, type, constraint and aggregate checks')
if __name__=='__main__':
    try:main()
    except Stop as e:sys.exit('STOP: '+str(e))
    except Exception as e:sys.exit('STOP: '+type(e).__name__+' (private details withheld)')
