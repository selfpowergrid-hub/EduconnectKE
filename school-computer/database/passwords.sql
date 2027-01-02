-- At the very first start: the inner sign-ins of the other programs.
\set password `echo "$POSTGRES_PASSWORD"`
ALTER USER authenticator WITH PASSWORD :'password';
ALTER USER supabase_auth_admin WITH PASSWORD :'password';
ALTER USER supabase_storage_admin WITH PASSWORD :'password';
\set jwt_exp `echo "$JWT_EXP"`
ALTER DATABASE postgres SET "app.settings.jwt_exp" TO :'jwt_exp';
