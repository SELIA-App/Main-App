-- Runs once on first initialization of the Postgres data volume.
-- The app uses the default `registration` database (POSTGRES_DB); Logto needs
-- its own database in the same server.
CREATE DATABASE logto;
