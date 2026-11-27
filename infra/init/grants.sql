-- Runs as the owner role after the migrations. Idempotent.
-- The application role can read and write data but cannot physically delete rows
-- ("nada se borra físicamente"), cannot alter the append-only history and cannot touch
-- the migrations table. The only physical delete allowed is item_norma (links of a draft criterion).
-- Variables (psql -v): app
\set ON_ERROR_STOP on

SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app') \gexec

SELECT format('GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO %I', :'app') \gexec
SELECT format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', :'app') \gexec

SELECT format('REVOKE DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM %I', :'app') \gexec
SELECT format('GRANT DELETE ON TABLE item_norma TO %I', :'app') \gexec

-- History: insert and read only.
SELECT format('REVOKE UPDATE, DELETE, TRUNCATE ON TABLE historial_evento FROM %I', :'app') \gexec

-- Migrations bookkeeping belongs to the owner only.
SELECT format('REVOKE ALL ON TABLE _prisma_migrations FROM %I', :'app') \gexec
