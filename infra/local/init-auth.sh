#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username postgres --dbname postgres --set=auth_password="$AUTH_DB_PASSWORD" <<'SQL'
CREATE ROLE cifra_auth LOGIN PASSWORD :'auth_password';
CREATE DATABASE cifra_auth OWNER cifra_auth;
SQL
psql -v ON_ERROR_STOP=1 --username postgres --dbname cifra_auth <<'SQL'
CREATE SCHEMA auth AUTHORIZATION cifra_auth;
ALTER ROLE cifra_auth IN DATABASE cifra_auth SET search_path = auth, public;
SQL
