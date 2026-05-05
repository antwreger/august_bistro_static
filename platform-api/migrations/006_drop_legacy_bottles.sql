-- 006_drop_legacy_bottles.sql
-- Removes the legacy public.bottles table now that tenant/category/item is the only supported model.

drop table if exists public.bottles;
