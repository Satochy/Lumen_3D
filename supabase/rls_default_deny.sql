-- ==============================================================================
-- Lúmen 3D — RLS Default Deny + Revogação de Privilégios (Bloco A — Segurança)
-- ==============================================================================
-- IMPORTANTE:
-- 1. Execute este script conectado como o role `postgres` (o mesmo role usado
--    pelas migrations do Prisma, via SQL Editor do Supabase ou conexão direta
--    DIRECT_URL na porta 5432). NUNCA execute via publishable/anon key.
-- 2. `ALTER DEFAULT PRIVILEGES` aplica-se aos objetos futuros criados pelo role
--    que executa este comando (`postgres`).
-- 3. Este script é 100% idempotente e NÃO utiliza `FORCE ROW LEVEL SECURITY`
--    para não bloquear o acesso do Prisma via role `postgres` no servidor.
-- 4. Sem políticas permissivas para `anon`/`authenticated` e com privilégios
--    revogados, o acesso direto via PostgREST fica em Default Deny absoluto.
-- 5. Inspeção do schema `public` antes da aplicação:
--    - 22 tabelas (21 models Prisma + `_prisma_migrations`)
--    - 0 sequences encontradas no schema `public`
--    - 0 funções/procedures encontradas no schema `public`
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Habilita RLS (Default Deny) e revoga privilégios em 100% das 22 tabelas
-- ------------------------------------------------------------------------------
ALTER TABLE public."_prisma_migrations" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."_prisma_migrations" FROM anon, authenticated;

ALTER TABLE public."addresses" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."addresses" FROM anon, authenticated;

ALTER TABLE public."filament_stocks" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."filament_stocks" FROM anon, authenticated;

ALTER TABLE public."lead_quotes" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."lead_quotes" FROM anon, authenticated;

ALTER TABLE public."order_items" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."order_items" FROM anon, authenticated;

ALTER TABLE public."order_occurrences" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."order_occurrences" FROM anon, authenticated;

ALTER TABLE public."orders" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."orders" FROM anon, authenticated;

ALTER TABLE public."payment_attempts" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."payment_attempts" FROM anon, authenticated;

ALTER TABLE public."payment_methods" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."payment_methods" FROM anon, authenticated;

ALTER TABLE public."payment_refunds" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."payment_refunds" FROM anon, authenticated;

ALTER TABLE public."payment_webhook_logs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."payment_webhook_logs" FROM anon, authenticated;

ALTER TABLE public."product_reviews" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."product_reviews" FROM anon, authenticated;

ALTER TABLE public."products" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."products" FROM anon, authenticated;

ALTER TABLE public."profile_change_requests" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."profile_change_requests" FROM anon, authenticated;

ALTER TABLE public."questions" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."questions" FROM anon, authenticated;

ALTER TABLE public."rate_limit_entries" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."rate_limit_entries" FROM anon, authenticated;

ALTER TABLE public."security_audit_logs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."security_audit_logs" FROM anon, authenticated;

ALTER TABLE public."stock_movements" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."stock_movements" FROM anon, authenticated;

ALTER TABLE public."stock_reservations" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."stock_reservations" FROM anon, authenticated;

ALTER TABLE public."users" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."users" FROM anon, authenticated;

ALTER TABLE public."variants" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."variants" FROM anon, authenticated;

ALTER TABLE public."wishlist_items" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."wishlist_items" FROM anon, authenticated;

-- ------------------------------------------------------------------------------
-- 2. Revoga privilégios em quaisquer sequences e funções existentes em `public`
-- ------------------------------------------------------------------------------
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;

-- ------------------------------------------------------------------------------
-- 3. Privilégios padrão para objetos futuros criados por `postgres` (migrations)
-- ------------------------------------------------------------------------------
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;

COMMIT;

-- ==============================================================================
-- QUERIES DE VERIFICAÇÃO (executar após aplicar):
--
-- 1) Conferir RLS ativo em 100% das tabelas do schema `public`:
--    SELECT tablename, rowsecurity
--    FROM pg_tables
--    WHERE schemaname = 'public'
--    ORDER BY tablename;
--
-- 2) Conferir ausência de privilégios para `anon` e `authenticated` nas tabelas:
--    SELECT grantee, table_name, privilege_type
--    FROM information_schema.role_table_grants
--    WHERE table_schema = 'public'
--      AND grantee IN ('anon', 'authenticated')
--    ORDER BY table_name, grantee, privilege_type;
-- ==============================================================================
