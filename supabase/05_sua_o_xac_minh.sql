-- 05: sửa hàm kiểm tra ô "Tôi không phải máy" (Cloudflare Turnstile).
-- Lỗi ở tệp 03: mẫu lọc mã dùng {1,2048} — Postgres chỉ cho lặp tối đa 255 → hàm luôn báo lỗi → luôn từ chối khi đã có secret.
-- Sửa: đo độ dài bằng length(), mẫu lọc chỉ còn kiểm ký tự. Chạy lại nhiều lần không sao.
create or replace function public.app__captcha_ok(p_token text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare sec text; body text;
begin
  select v into sec from app_secrets where k = 'turnstile';
  if coalesce(sec, '') = '' then return true; end if;
  if coalesce(p_token, '') = '' then return false; end if;
  -- Mã của Cloudflare chỉ gồm chữ, số và . _ : - ; ký tự khác (vd '&secret=...') = cố chèn tham số → từ chối, không gửi đi
  if length(p_token) > 2048 or p_token !~ '^[A-Za-z0-9._:-]+$' then return false; end if;
  execute 'select content from extensions.http_post($1, $2, $3)' into body
    using 'https://challenges.cloudflare.com/turnstile/v0/siteverify', 'secret=' || sec || '&response=' || p_token, 'application/x-www-form-urlencoded';
  return coalesce((body::jsonb ->> 'success')::boolean, false);
exception when others then return false;
end $$;
revoke all on function public.app__captcha_ok(text) from public, anon, authenticated;
