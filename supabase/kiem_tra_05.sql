-- Bài thử tệp 05 (tự hoàn tác). Mong: REPORT>> dung=t | rong=f | chen=f | dai=f | chua_co_ma=t
do $$
declare a boolean; b boolean; c boolean; d boolean; e boolean;
begin
  delete from app_secrets where k = 'turnstile';
  e := app__captcha_ok('');
  insert into app_secrets (k, v) values ('turnstile', '1x0000000000000000000000000000000AA');
  a := app__captcha_ok('XXXX.DUMMY.TOKEN.XXXX');
  b := app__captcha_ok('');
  c := app__captcha_ok('XXXX&secret=abc');
  d := app__captcha_ok(repeat('a', 2049));
  raise exception 'REPORT>> dung=% | rong=% | chen=% | dai=% | chua_co_ma=%', a, b, c, d, e;
end $$;
