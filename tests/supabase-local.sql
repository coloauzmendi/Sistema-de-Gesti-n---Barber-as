-- Lo mínimo que Supabase ya trae y schema.sql da por hecho: roles, auth, storage y permisos
-- por defecto. Solo para las pruebas locales: NO ejecutar en un proyecto real.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema extensions;
create schema auth;
create schema storage;
grant usage on schema public, auth, extensions to anon, authenticated, service_role;

create table auth.users (id uuid primary key);
-- Igual que en Supabase: el usuario sale del token de la sesión
create function auth.uid() returns uuid language sql stable as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;

create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select string_to_array(name, '/')
$$;

-- Permisos automáticos sobre lo nuevo de "public". Los proyectos viejos se los daban a todos; los
-- nuevos (desde mayo de 2026) ya no, en las tablas. Se prueba el peor caso de cada lado:
-- anon y authenticated los reciben (schema.sql tiene que sacarlos) y service_role no (tiene que darlos).
-- https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
