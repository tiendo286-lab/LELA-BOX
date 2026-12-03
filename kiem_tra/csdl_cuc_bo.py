# CSDL thử cục bộ cho Lela Box (không đụng máy chủ thật).
# Cần Python có pgserver + psycopg2 (vd venv: /usr/bin/python3 -m venv pgv && pgv/bin/pip install pgserver psycopg2-binary).
# Dùng: <pgv>/bin/python kiem_tra/csdl_cuc_bo.py supabase/01_khoi_tao.sql supabase/02_tinh_tien_kho.sql supabase/03_dat_cho.sql supabase/kiem_tra_03.sql
#   --fresh  xoá sạch trước khi chạy. Mỗi tệp chạy trong một giao dịch; in "REPORT>> …" của bài thử.
import sys, os, re, pgserver, psycopg2

SP = os.environ.get('PG_DIR') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '.tam', 'pg')
os.makedirs(SP, exist_ok=True)
srv = pgserver.get_server(os.path.join(SP, 'data'), cleanup_mode=None)
con = psycopg2.connect(srv.get_uri()); con.autocommit = True; cur = con.cursor()
if '--fresh' in sys.argv:
    cur.execute("drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; drop schema if exists cron cascade; drop schema if exists extensions cascade;")
cur.execute(r"""
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth; create schema if not exists extensions; create schema if not exists cron;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create table if not exists cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
create or replace function cron.schedule(a text, b text, c text) returns bigint language sql as $$ insert into cron.job(jobname, schedule, command) values (a, b, c) returning jobid $$;
create or replace function cron.unschedule(a text) returns boolean language sql as $$ delete from cron.job where jobname = a returning true $$;
create or replace function extensions.crypt(a text, b text) returns text language sql immutable as $$ select md5(a || coalesce(b, '')) $$;
create or replace function extensions.gen_salt(a text) returns text language sql as $$ select md5(random()::text) $$;
-- Máy thử không có extension http: giả Cloudflare luôn trả "thành công" (để thử phần lọc mã trước khi gửi)
create or replace function extensions.http_post(a text, b text, c text) returns table(content text) language sql as $$ select '{"success": true}'::text $$;
create or replace function extensions.unaccent(a text) returns text language sql immutable as $$ select translate(a, 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ', 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyAAAAAAAAAAAAAAAAAEEEEEEEEEEEIIIIIOOOOOOOOOOOOOOOOOUUUUUUUUUUUYYYYY') $$;
""")
# Máy thử không có btree_gist: thay ràng buộc chống trùng bằng trigger báo cùng mã lỗi 23P01
FAKE_EXCL = r"""
create or replace function public.__fake_excl() returns trigger language plpgsql as $$ begin
  if new.status = 'dat' and exists (select 1 from public.visits x where x.id <> new.id and x.box_id = new.box_id and x.status = 'dat' and x.hold && new.hold) then
    raise exception using errcode = '23P01', message = 'conflicting key value violates exclusion constraint "visits_no_overlap"';
  end if; return new; end $$;
drop trigger if exists visits_zz_excl on public.visits;
create trigger visits_zz_excl before insert or update on public.visits for each row execute function public.__fake_excl();
"""
for f in [a for a in sys.argv[1:] if not a.startswith('--')]:
    sql = open(f, encoding='utf-8').read()
    sql = re.sub(r'(?im)^\s*create extension[^;]*;', '', sql)
    sql = re.sub(r'(?is)alter table public\.visits add constraint visits_no_overlap\s+exclude using gist[^;]*;', 'null;', sql)
    if '01_' in os.path.basename(f): sql += FAKE_EXCL
    try:
        cur.execute(sql)
        print('OK  ', os.path.basename(f))
    except Exception as e:
        m = str(e).strip()
        print(('    ' + m[m.find('REPORT>>'):].split('\n')[0]) if 'REPORT>>' in m else ('LỖI ' + os.path.basename(f) + ' → ' + m.split('\n')[0][:400]))
