-- ============================================================================
-- SG ONE PostgreSQL Least-Privilege & Security Hardening Script
-- Run as PostgreSQL superuser during database provisioning.
-- Replace placeholder passwords from your secret manager before running.
-- ============================================================================

-- 1. Create dedicated least-privilege runtime application role (NON-SUPERUSER)
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'sgone_app') THEN
        CREATE ROLE sgone_app WITH
            LOGIN
            NOSUPERUSER
            NOCREATEDB
            NOCREATEROLE
            NOINHERIT
            NOREPLICATION
            CONNECTION LIMIT 50
            PASSWORD 'REPLACE_WITH_STRONG_APP_DB_PASSWORD';
    END IF;
END
$$;

-- 2. Create separate schema migration role (used ONLY during deployments)
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'sgone_migrator') THEN
        CREATE ROLE sgone_migrator WITH
            LOGIN
            NOSUPERUSER
            NOCREATEDB
            NOCREATEROLE
            NOREPLICATION
            CONNECTION LIMIT 5
            PASSWORD 'REPLACE_WITH_STRONG_MIGRATOR_PASSWORD';
    END IF;
END
$$;

-- 3. Lock down public schema defaults so untrusted roles cannot create objects
REVOKE ALL ON DATABASE companypulse_db FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

GRANT CONNECT ON DATABASE companypulse_db TO sgone_app;
GRANT CONNECT ON DATABASE companypulse_db TO sgone_migrator;

GRANT USAGE ON SCHEMA public TO sgone_app;
GRANT USAGE, CREATE ON SCHEMA public TO sgone_migrator;

-- 4. Grant minimum required DML privileges to sgone_app (no DDL: DROP/ALTER/CREATE)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sgone_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sgone_app;

-- Ensure future tables created by sgone_migrator grant CRUD to sgone_app automatically
ALTER DEFAULT PRIVILEGES FOR ROLE sgone_migrator IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sgone_app;
ALTER DEFAULT PRIVILEGES FOR ROLE sgone_migrator IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO sgone_app;

-- 5. Enforce safe query & transaction timeouts at role level (DoS protection)
ALTER ROLE sgone_app SET statement_timeout = '15s';
ALTER ROLE sgone_app SET lock_timeout = '5s';
ALTER ROLE sgone_app SET idle_in_transaction_session_timeout = '30s';

-- 6. Verification checks (run after applying postgresql.conf / pg_hba.conf changes):
--    - Verify SSL enforcement:       SHOW ssl;
--    - Verify active SSL sessions:   SELECT pid, usename, client_addr, ssl, version FROM pg_stat_ssl JOIN pg_stat_activity USING (pid);
--    - Verify password encryption:   SHOW password_encryption;  -- expected: scram-sha-256
--    - Enable PostgreSQL audit logs in postgresql.conf:
--        log_connections = on
--        log_disconnections = on
--        log_statement = 'ddl'
--        password_encryption = 'scram-sha-256'
