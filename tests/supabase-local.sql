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

-- El caso más abierto: Supabase le da permisos a los tres roles sobre todo lo nuevo de "public".
-- Si schema.sql se olvida de sacar uno, tiene que notarse acá.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
