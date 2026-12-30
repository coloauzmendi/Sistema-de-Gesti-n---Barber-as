-- =====================================================================
-- Agenda de turnos — esquema seguro para Supabase (PostgreSQL 15+)
-- Pegar completo en el SQL Editor de un proyecto NUEVO y ejecutar.
--
-- Modelo de seguridad:
--   * El público (rol anon) NO puede leer ni escribir ninguna tabla.
--     Solo puede ejecutar las funciones publico_* que validan todo
--     en el servidor y nunca devuelven datos de otros clientes.
--   * El equipo entra con Supabase Auth. Cada usuario necesita una fila
--     en public.perfiles (rol 'admin' o 'barbero').
--   * RLS: el dueño ve y edita todo; cada profesional solo sus turnos.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------
create or replace function public._hoy() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date
$$;

create or replace function public._ahora() returns timestamp
language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::timestamp
$$;

-- Código de turno: 6 caracteres sin ambiguos, aleatorio criptográfico.
create or replace function public._codigo() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alfabeto constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  bytes bytea := extensions.gen_random_bytes(12);
  salida text := '';
  i int := 0;
begin
  while length(salida) < 6 and i < 12 loop
    if get_byte(bytes, i) < 248 then
      salida := salida || substr(alfabeto, (get_byte(bytes, i) % 31) + 1, 1);
    end if;
    i := i + 1;
  end loop;
  return salida;
end;
$$;

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------
create table if not exists public.configuracion (
  id integer primary key default 1 check (id = 1),
  rubro text not null default 'barberia' check (rubro in ('barberia', 'peluqueria', 'estetica')),
  nombre_negocio text not null default 'Mi barbería' check (char_length(nombre_negocio) between 2 and 80),
  bajada text not null default '' check (char_length(bajada) <= 80),
  direccion text not null default '' check (char_length(direccion) <= 80),
  ciudad text not null default '' check (char_length(ciudad) <= 80),
  telefono_whatsapp text not null default '' check (telefono_whatsapp ~ '^(549[0-9]{10})?$'),
  instagram text not null default '' check (instagram ~ '^[A-Za-z0-9_.@]{0,40}$'),
  alias_pago text not null default '' check (alias_pago ~ '^[A-Za-z0-9.-]{0,40}$'),
  texto_local text not null default '' check (char_length(texto_local) <= 600),
  horario_texto text not null default '' check (char_length(horario_texto) <= 80),
  intervalo_minutos integer not null default 30 check (intervalo_minutos in (15, 20, 30, 45, 60)),
  antelacion_min_horas integer not null default 1 check (antelacion_min_horas between 0 and 168),
  cancelacion_min_horas integer not null default 2 check (cancelacion_min_horas between 0 and 168),
  dias_max_reserva integer not null default 30 check (dias_max_reserva between 1 and 180),
  fidelidad_cada integer not null default 10 check (fidelidad_cada between 0 and 50),
  recordatorio_auto boolean not null default true,
  recordatorio_min integer not null default 60 check (recordatorio_min in (30, 60, 120, 180)),
  resena_auto boolean not null default false,
  -- Solo https y solo dominios de Google (igual que safeReviewLink en la web)
  link_resenas text not null default '' check (link_resenas = '' or (char_length(link_resenas) <= 200
    and link_resenas ~ '^https://(g\.page|maps\.app\.goo\.gl|goo\.gl|search\.google\.com|www\.google\.com|google\.com|maps\.google\.com)/[A-Za-z0-9/?=&_.%~+-]*$')),
  actualizado_en timestamptz not null default now()
);
-- Para bases creadas con una versión anterior del esquema
alter table public.configuracion add column if not exists recordatorio_auto boolean not null default true;
alter table public.configuracion add column if not exists recordatorio_min integer not null default 60 check (recordatorio_min in (30, 60, 120, 180));
alter table public.configuracion add column if not exists resena_auto boolean not null default false;
alter table public.configuracion add column if not exists link_resenas text not null default '' check (link_resenas = '' or (char_length(link_resenas) <= 200
  and link_resenas ~ '^https://(g\.page|maps\.app\.goo\.gl|goo\.gl|search\.google\.com|www\.google\.com|google\.com|maps\.google\.com)/[A-Za-z0-9/?=&_.%~+-]*$'));
-- La fila sin turno se sacó del sistema: se borra en bases viejas
alter table public.configuracion drop column if exists fila_activa;
-- Los turnos ya no quedan "por confirmar": entran reservados
alter table public.configuracion drop column if exists auto_confirmar;
drop function if exists public.publico_fila_unirse(text, text, text);
drop function if exists public.publico_fila_estado(text);
drop function if exists public.publico_fila_salir(text);
drop table if exists public.fila;

create table if not exists public.servicios (
  id text primary key default ('srv-' || gen_random_uuid()) check (char_length(id) <= 64),
  nombre text not null check (char_length(nombre) between 2 and 80),
  categoria text not null default 'General' check (char_length(categoria) between 1 and 40),
  descripcion text not null default '' check (char_length(descripcion) <= 400),
  duracion_min integer not null check (duracion_min between 5 and 480),
  precio integer not null check (precio between 0 and 10000000),
  orden integer not null default 10,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table if not exists public.barberos (
  id text primary key default ('brb-' || gen_random_uuid()) check (char_length(id) <= 64),
  nombre text not null check (char_length(nombre) between 2 and 60),
  iniciales text not null default '' check (char_length(iniciales) <= 3),
  especialidad text not null default '' check (char_length(especialidad) <= 80),
  -- Foto servida por el propio sitio (public/img). No se aceptan URLs externas.
  foto text not null default '' check (foto ~ '^(/img/[A-Za-z0-9_-]+\.(webp|jpg|png))?$'),
  telefono text not null default '' check (telefono ~ '^(549[0-9]{10})?$'),
  color text not null default 'pine' check (color in ('pine', 'clay', 'slate', 'plum', 'ochre')),
  comision_pct integer not null default 50 check (comision_pct between 0 and 100),
  activo boolean not null default true,
  orden integer not null default 10,
  -- {"0":{"activo":false,"manana":null,"tarde":null},"2":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]}, ...}
  horarios jsonb not null default '{}'::jsonb check (jsonb_typeof(horarios) = 'object'),
  creado_en timestamptz not null default now()
);

create table if not exists public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 2 and 60),
  rol text not null check (rol in ('admin', 'barbero')),
  barbero_id text references public.barberos(id) on delete set null,
  creado_en timestamptz not null default now(),
  check (rol = 'admin' or barbero_id is not null)
);

create table if not exists public.bloqueos (
  id text primary key default ('blk-' || gen_random_uuid()),
  barbero_id text references public.barberos(id) on delete cascade, -- null = todo el local
  fecha date not null,
  hora_inicio time,
  hora_fin time,
  motivo text not null default 'No disponible' check (char_length(motivo) <= 80),
  creado_en timestamptz not null default now(),
  check ((hora_inicio is null and hora_fin is null) or (hora_inicio < hora_fin))
);

create table if not exists public.turnos (
  id text primary key default ('trn-' || gen_random_uuid()),
  codigo text not null unique default public._codigo() check (codigo ~ '^[0-9A-Z]{4,8}$'),
  cliente_nombre text not null check (char_length(cliente_nombre) between 2 and 60),
  cliente_telefono text not null default '' check (cliente_telefono ~ '^(549[0-9]{10})?$'),
  barbero_id text not null references public.barberos(id) on delete restrict,
  servicio_id text not null references public.servicios(id) on delete restrict,
  servicio_nombre text not null check (char_length(servicio_nombre) <= 80),
  fecha date not null,
  hora_inicio time not null,
  hora_fin time not null,
  duracion_min integer not null check (duracion_min between 5 and 480),
  precio integer not null check (precio between 0 and 10000000),
  estado text not null default 'confirmado'
    check (estado in ('confirmado', 'en_silla', 'completado', 'cancelado', 'no_asistio')),
  notas text not null default '' check (char_length(notas) <= 280),
  origen text not null default 'web' check (origen in ('web', 'mostrador', 'whatsapp', 'telefono')),
  cobrado integer check (cobrado between 0 and 10000000),
  propina integer not null default 0 check (propina between 0 and 10000000),
  pago_metodo text check (pago_metodo in ('efectivo', 'transferencia', 'tarjeta', 'abono')),
  recordado_en timestamptz,
  respuesta_cliente text check (respuesta_cliente in ('voy', 'no_puede')),
  completado_en timestamptz,
  resena_pedida_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (hora_inicio < hora_fin)
);

-- Dos turnos activos del mismo profesional nunca se pisan, aunque dos
-- personas reserven en el mismo milisegundo.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'turnos_no_solapamiento') then
    alter table public.turnos add constraint turnos_no_solapamiento
      exclude using gist (
        barbero_id with =,
        tsrange(fecha + hora_inicio, fecha + hora_fin, '[)') with &&
      ) where (estado not in ('cancelado', 'no_asistio'));
  end if;
end $$;

-- Para bases creadas con una versión anterior del esquema
alter table public.turnos add column if not exists respuesta_cliente text check (respuesta_cliente in ('voy', 'no_puede'));
alter table public.turnos add column if not exists completado_en timestamptz;
alter table public.turnos add column if not exists resena_pedida_en timestamptz;
-- Bases viejas: los turnos "pendiente" pasan a reservados y ese estado deja de existir
update public.turnos set estado = 'confirmado' where estado = 'pendiente';
alter table public.turnos drop constraint if exists turnos_estado_check;
alter table public.turnos add constraint turnos_estado_check check (estado in ('confirmado', 'en_silla', 'completado', 'cancelado', 'no_asistio'));
alter table public.turnos drop constraint if exists turnos_pago_metodo_check;
alter table public.turnos add constraint turnos_pago_metodo_check check (pago_metodo in ('efectivo', 'transferencia', 'tarjeta', 'abono'));

create index if not exists idx_turnos_fecha_barbero on public.turnos (fecha, barbero_id);
create index if not exists idx_turnos_telefono on public.turnos (cliente_telefono);
create index if not exists idx_bloqueos_fecha on public.bloqueos (fecha);

-- Ficha del cliente (cómo le gusta el corte, etc.). Clave: teléfono.
create table if not exists public.clientes (
  telefono text primary key check (telefono ~ '^549[0-9]{10}$'),
  notas text not null default '' check (char_length(notas) <= 400),
  actualizado_en timestamptz not null default now()
);
-- Cumpleaños del cliente como 'MM-DD' (sin año). Se carga en su primera reserva y no se pisa.
alter table public.clientes add column if not exists cumple text
  check (cumple is null or cumple ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$');

-- Señas con Mercado Pago, avisos al dueño y saludo de cumpleaños (columnas nuevas)
alter table public.configuracion add column if not exists pagos_online boolean not null default false;
alter table public.configuracion add column if not exists sena_minutos integer not null default 15 check (sena_minutos between 5 and 60);
alter table public.configuracion add column if not exists whatsapp_dueno text not null default '' check (whatsapp_dueno ~ '^(549[0-9]{10})?$');
alter table public.configuracion add column if not exists aviso_turno_nuevo boolean not null default true;
alter table public.configuracion add column if not exists resumen_semanal boolean not null default true;
alter table public.configuracion add column if not exists cumple_auto boolean not null default true;
alter table public.configuracion add column if not exists resumen_enviado date;
alter table public.servicios add column if not exists sena integer not null default 0 check (sena between 0 and 10000000);
alter table public.turnos add column if not exists sena_monto integer not null default 0 check (sena_monto between 0 and 10000000);
alter table public.turnos add column if not exists sena_estado text check (sena_estado in ('pendiente', 'pagada', 'vencida', 'devolver', 'devuelta'));
alter table public.turnos add column if not exists sena_pago_id text check (sena_pago_id ~ '^[0-9]{1,30}$');
alter table public.turnos add column if not exists sena_vence timestamptz;
alter table public.turnos add column if not exists dueno_avisado_en timestamptz;
alter table public.clientes add column if not exists cumple_saludado integer check (cumple_saludado between 2000 and 2200);

create table if not exists public.lista_espera (
  id text primary key default ('esp-' || gen_random_uuid()),
  cliente_nombre text not null check (char_length(cliente_nombre) between 2 and 60),
  cliente_telefono text not null check (cliente_telefono ~ '^549[0-9]{10}$'),
  servicio_id text references public.servicios(id) on delete set null,
  barbero_id text references public.barberos(id) on delete set null,
  fecha date not null,
  consentimiento boolean not null check (consentimiento),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'avisado', 'resuelto')),
  creado_en timestamptz not null default now()
);

-- Horarios que se liberaron por una cancelación, hasta que la función recordatorios le avisa
-- al primero de la lista de espera (los carga trg_liberar_horario). Nadie los lee desde la web.
create table if not exists public.horarios_liberados (
  barbero_id text not null references public.barberos(id) on delete cascade,
  fecha date not null,
  hora_inicio time not null,
  hora_fin time not null,
  cliente_telefono text not null default '', -- quien canceló: a esa persona no se le ofrece
  primary key (barbero_id, fecha, hora_inicio)
);

-- Gastos del local (alquiler, luz...): solo el dueño
create table if not exists public.gastos (
  id text primary key default ('gst-' || gen_random_uuid()),
  concepto text not null check (char_length(concepto) between 2 and 60),
  monto integer not null check (monto between 1 and 100000000),
  fecha date not null default public._hoy(),
  creado_en timestamptz not null default now()
);

-- Abonos mensuales: planes, quién está abonado y qué meses pagó
create table if not exists public.planes (
  id text primary key default ('pln-' || gen_random_uuid()),
  nombre text not null check (char_length(nombre) between 2 and 60),
  descripcion text not null default '' check (char_length(descripcion) <= 160),
  precio integer not null check (precio between 1 and 10000000),
  cortes_mes integer not null default 2 check (cortes_mes between 1 and 31),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table if not exists public.abonados (
  id text primary key default ('abn-' || gen_random_uuid()),
  nombre text not null check (char_length(nombre) between 2 and 60),
  telefono text not null check (telefono ~ '^549[0-9]{10}$'),
  plan_id text not null references public.planes(id) on delete restrict,
  desde date not null default public._hoy(),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
create unique index if not exists idx_abonados_tel_activo on public.abonados (telefono) where activo;

create table if not exists public.pagos_abono (
  id text primary key default ('pab-' || gen_random_uuid()),
  abonado_id text not null references public.abonados(id) on delete cascade,
  mes text not null check (mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  monto integer not null check (monto between 0 and 10000000),
  metodo text not null check (metodo in ('efectivo', 'transferencia', 'tarjeta')),
  fecha date not null default public._hoy(),
  creado_en timestamptz not null default now(),
  unique (abonado_id, mes)
);

-- Productos a la venta y lo que se vendió
create table if not exists public.productos (
  id text primary key default ('prd-' || gen_random_uuid()),
  nombre text not null check (char_length(nombre) between 2 and 60),
  descripcion text not null default '' check (char_length(descripcion) <= 160),
  precio integer not null check (precio between 1 and 10000000),
  -- Foto servida por el propio sitio (public/img). No se aceptan URLs externas.
  foto text not null default '' check (foto ~ '^(/img/[A-Za-z0-9_-]+\.(webp|jpg|png))?$'),
  stock integer not null default 0 check (stock between 0 and 99999),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table if not exists public.ventas (
  id text primary key default ('vta-' || gen_random_uuid()),
  producto_id text references public.productos(id) on delete set null,
  nombre text not null check (char_length(nombre) between 2 and 60),
  cantidad integer not null check (cantidad between 1 and 99),
  precio_unit integer not null check (precio_unit between 1 and 10000000),
  metodo text not null check (metodo in ('efectivo', 'transferencia', 'tarjeta')),
  fecha date not null default public._hoy(),
  vendido_por uuid default auth.uid(),
  creado_en timestamptz not null default now()
);

create table if not exists public.auditoria_turnos (
  id bigint generated always as identity primary key,
  turno_id text not null,
  actor_id uuid,
  accion text not null,
  antes jsonb,
  despues jsonb,
  creado_en timestamptz not null default now()
);

-- Registro de intentos para frenar abusos de las funciones públicas.
create table if not exists public.limites_publicos (
  id bigint generated always as identity primary key,
  clave text not null,
  creado_en timestamptz not null default now()
);
create index if not exists idx_limites on public.limites_publicos (clave, creado_en);

-- ---------------------------------------------------------------------
-- Permisos del equipo
-- ---------------------------------------------------------------------
create or replace function public.es_equipo() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfiles where id = auth.uid())
$$;

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and rol = 'admin')
$$;

create or replace function public.mi_barbero() returns text
language sql stable security definer set search_path = '' as $$
  select barbero_id from public.perfiles where id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------
create or replace function public._tocar_actualizado() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

drop trigger if exists trg_turnos_actualizado on public.turnos;
create trigger trg_turnos_actualizado before update on public.turnos
for each row execute function public._tocar_actualizado();

drop trigger if exists trg_config_actualizado on public.configuracion;
create trigger trg_config_actualizado before update on public.configuracion
for each row execute function public._tocar_actualizado();

-- Un turno y un bloqueo del mismo día nunca se cruzan a mitad de camino: todos toman
-- el mismo candado del día antes de validar y guardar.
create or replace function public._candado_dia(p_fecha date) returns void
language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('agenda:' || p_fecha::text, 0));
$$;
create or replace function public._bloqueo_candado() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- mismo candado que public._candado_dia (sin llamarla: el equipo no tiene permiso de ejecutarla)
  perform pg_advisory_xact_lock(hashtextextended('agenda:' || new.fecha::text, 0));
  return new;
end;
$$;
drop trigger if exists trg_bloqueos_candado on public.bloqueos;
create trigger trg_bloqueos_candado before insert or update on public.bloqueos
for each row execute function public._bloqueo_candado();
-- Los turnos que carga el equipo también toman el candado del día
drop trigger if exists trg_turnos_candado on public.turnos;
create trigger trg_turnos_candado before insert or update of fecha, hora_inicio, hora_fin, barbero_id on public.turnos
for each row execute function public._bloqueo_candado();

drop trigger if exists trg_clientes_actualizado on public.clientes;
create trigger trg_clientes_actualizado before update on public.clientes
for each row execute function public._tocar_actualizado();

-- Un profesional no puede cambiar el precio ni el código de sus turnos:
-- solo el dueño. El código nunca se cambia.
create or replace function public._proteger_turno() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.codigo is distinct from old.codigo then
    raise exception 'El código del turno no se puede cambiar.';
  end if;
  if not public.es_admin() and auth.uid() is not null and new.precio is distinct from old.precio then
    raise exception 'Solo el dueño puede cambiar el precio de un turno.';
  end if;
  return new;
end;
$$;

-- Hora en que se cobró (la usa el pedido de reseña)
create or replace function public._marcar_completado() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.estado = 'completado' and old.estado is distinct from 'completado' then
    new.completado_en := now();
  end if;
  return new;
end;
$$;
drop trigger if exists trg_marcar_completado on public.turnos;
create trigger trg_marcar_completado before update on public.turnos
for each row execute function public._marcar_completado();

drop trigger if exists trg_proteger_turno on public.turnos;
create trigger trg_proteger_turno before update on public.turnos
for each row execute function public._proteger_turno();

create or replace function public._auditar_turno() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.auditoria_turnos (turno_id, actor_id, accion, antes, despues)
  values (
    coalesce(new.id, old.id),
    auth.uid(),
    lower(tg_op),
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_auditar_turnos on public.turnos;
create trigger trg_auditar_turnos after insert or update or delete on public.turnos
for each row execute function public._auditar_turno();

-- Cualquier cancelación de un turno que todavía no empezó (por la web, por WhatsApp, del local, o
-- porque el dueño lo borra) anota el horario libre para avisarle a la lista de espera.
create or replace function public._liberar_horario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.estado in ('confirmado', 'en_silla') and (old.fecha + old.hora_inicio) > public._ahora() then
    insert into public.horarios_liberados (barbero_id, fecha, hora_inicio, hora_fin, cliente_telefono)
    values (old.barbero_id, old.fecha, old.hora_inicio, old.hora_fin, old.cliente_telefono)
    on conflict (barbero_id, fecha, hora_inicio)
      do update set hora_fin = excluded.hora_fin, cliente_telefono = excluded.cliente_telefono;
  end if;
  return null;
end;
$$;
drop trigger if exists trg_liberar_horario on public.turnos;
create trigger trg_liberar_horario after update of estado on public.turnos
for each row when (new.estado = 'cancelado') execute function public._liberar_horario();
drop trigger if exists trg_liberar_horario_borrado on public.turnos;
create trigger trg_liberar_horario_borrado after delete on public.turnos
for each row execute function public._liberar_horario();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.configuracion enable row level security;
alter table public.servicios enable row level security;
alter table public.barberos enable row level security;
alter table public.perfiles enable row level security;
alter table public.bloqueos enable row level security;
alter table public.turnos enable row level security;
alter table public.clientes enable row level security;
alter table public.lista_espera enable row level security;
alter table public.auditoria_turnos enable row level security;
alter table public.limites_publicos enable row level security;
alter table public.horarios_liberados enable row level security;
alter table public.gastos enable row level security;
alter table public.planes enable row level security;
alter table public.abonados enable row level security;
alter table public.pagos_abono enable row level security;
alter table public.productos enable row level security;
alter table public.ventas enable row level security;

-- El público no toca tablas: todo pasa por funciones.
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon, public;
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on public.limites_publicos, public.horarios_liberados from authenticated;
revoke insert, update, delete on public.auditoria_turnos from authenticated;

-- configuración
drop policy if exists cfg_leer on public.configuracion;
create policy cfg_leer on public.configuracion for select to authenticated using (public.es_equipo());
drop policy if exists cfg_editar on public.configuracion;
create policy cfg_editar on public.configuracion for update to authenticated using (public.es_admin()) with check (public.es_admin());

-- servicios y profesionales
drop policy if exists srv_leer on public.servicios;
create policy srv_leer on public.servicios for select to authenticated using (public.es_equipo());
drop policy if exists srv_admin on public.servicios;
create policy srv_admin on public.servicios for all to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists brb_leer on public.barberos;
create policy brb_leer on public.barberos for select to authenticated using (public.es_equipo());
drop policy if exists brb_admin on public.barberos;
create policy brb_admin on public.barberos for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- perfiles
drop policy if exists prf_leer on public.perfiles;
create policy prf_leer on public.perfiles for select to authenticated using (id = auth.uid() or public.es_admin());
drop policy if exists prf_admin on public.perfiles;
create policy prf_admin on public.perfiles for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- bloqueos: todos los ven (para calcular huecos); cada uno maneja los suyos
drop policy if exists blk_leer on public.bloqueos;
create policy blk_leer on public.bloqueos for select to authenticated using (public.es_equipo());
drop policy if exists blk_crear on public.bloqueos;
create policy blk_crear on public.bloqueos for insert to authenticated
  with check (public.es_admin() or (barbero_id is not null and barbero_id = public.mi_barbero()));
drop policy if exists blk_borrar on public.bloqueos;
create policy blk_borrar on public.bloqueos for delete to authenticated
  using (public.es_admin() or (barbero_id is not null and barbero_id = public.mi_barbero()));

-- turnos: el dueño todo; cada profesional los suyos. Borrar, solo el dueño (queda copia en auditoria_turnos).
drop policy if exists trn_leer on public.turnos;
create policy trn_leer on public.turnos for select to authenticated
  using (public.es_admin() or barbero_id = public.mi_barbero());
drop policy if exists trn_crear on public.turnos;
create policy trn_crear on public.turnos for insert to authenticated
  with check (public.es_admin() or barbero_id = public.mi_barbero());
drop policy if exists trn_editar on public.turnos;
create policy trn_editar on public.turnos for update to authenticated
  using (public.es_admin() or barbero_id = public.mi_barbero())
  with check (public.es_admin() or barbero_id = public.mi_barbero());
drop policy if exists trn_borrar on public.turnos;
create policy trn_borrar on public.turnos for delete to authenticated using (public.es_admin());
grant delete on public.turnos to authenticated;

-- fichas de clientes y lista de espera: todo el equipo
drop policy if exists cli_equipo on public.clientes;
create policy cli_equipo on public.clientes for all to authenticated using (public.es_equipo()) with check (public.es_equipo());
drop policy if exists esp_leer on public.lista_espera;
create policy esp_leer on public.lista_espera for select to authenticated using (public.es_equipo());
drop policy if exists esp_editar on public.lista_espera;
create policy esp_editar on public.lista_espera for update to authenticated using (public.es_equipo()) with check (public.es_equipo());

-- plata del local (gastos, abonos, ventas): solo el dueño. Las ventas se cargan con vender_producto().
drop policy if exists gst_admin on public.gastos;
create policy gst_admin on public.gastos for all to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists pln_admin on public.planes;
create policy pln_admin on public.planes for all to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists abn_admin on public.abonados;
create policy abn_admin on public.abonados for all to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists pab_admin on public.pagos_abono;
create policy pab_admin on public.pagos_abono for all to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists vta_leer on public.ventas;
create policy vta_leer on public.ventas for select to authenticated using (public.es_admin());
revoke insert, update, delete on public.ventas from authenticated;

-- productos: todo el equipo los ve (para vender); solo el dueño los edita
drop policy if exists prd_leer on public.productos;
create policy prd_leer on public.productos for select to authenticated using (public.es_equipo());
drop policy if exists prd_admin on public.productos;
create policy prd_admin on public.productos for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- auditoría: solo lectura del dueño
drop policy if exists aud_leer on public.auditoria_turnos;
create policy aud_leer on public.auditoria_turnos for select to authenticated using (public.es_admin());

-- ---------------------------------------------------------------------
-- Funciones públicas (lo único que puede usar la web de reservas)
-- ---------------------------------------------------------------------

-- Frena abusos: como máximo p_max llamadas por clave en la ventana.
create or replace function public._limite(p_clave text, p_max int, p_ventana interval)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.limites_publicos where creado_en < now() - interval '1 day';
  if (select count(*) from public.limites_publicos where clave = p_clave and creado_en > now() - p_ventana) >= p_max then
    raise exception 'Hiciste demasiados intentos (limite). Esperá unos minutos.';
  end if;
  insert into public.limites_publicos (clave) values (p_clave);
end;
$$;

create or replace function public._telefono_ok(p text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(p ~ '^549[0-9]{10}$', false) $$;

create or replace function public._nombre_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(char_length(btrim(p)) between 2 and 60 and p ~ '[[:alpha:]]' and p !~ '[<>{}]', false)
$$;

-- Agenda pública: datos del local, servicios, profesionales y franjas ocupadas
-- (sin nombres ni teléfonos de nadie).
create or replace function public.publico_agenda() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cfg public.configuracion;
  hasta date;
begin
  select * into cfg from public.configuracion where id = 1;
  hasta := public._hoy() + cfg.dias_max_reserva;
  return jsonb_build_object(
    'config', jsonb_build_object(
      'rubro', cfg.rubro, 'nombre_negocio', cfg.nombre_negocio, 'bajada', cfg.bajada,
      'direccion', cfg.direccion, 'ciudad', cfg.ciudad, 'telefono_whatsapp', cfg.telefono_whatsapp,
      'instagram', cfg.instagram, 'alias_pago', cfg.alias_pago, 'texto_local', cfg.texto_local, 'horario_texto', cfg.horario_texto,
      'intervalo_minutos', cfg.intervalo_minutos, 'antelacion_min_horas', cfg.antelacion_min_horas,
      'cancelacion_min_horas', cfg.cancelacion_min_horas, 'dias_max_reserva', cfg.dias_max_reserva,
      'pagos_online', cfg.pagos_online, 'sena_minutos', cfg.sena_minutos),
    'productos', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'descripcion', descripcion, 'precio', precio,
        'foto', foto, 'hay_stock', stock > 0) order by nombre)
      from public.productos where activo), '[]'::jsonb),
    'planes', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'descripcion', descripcion, 'precio', precio,
        'cortes_mes', cortes_mes) order by precio)
      from public.planes where activo), '[]'::jsonb),
    'servicios', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'categoria', categoria,
        'descripcion', descripcion, 'duracion_min', duracion_min, 'precio', precio, 'orden', orden, 'activo', activo,
        'sena', case when cfg.pagos_online then sena else 0 end) order by orden)
      from public.servicios where activo), '[]'::jsonb),
    'profesionales', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'iniciales', iniciales,
        'especialidad', especialidad, 'foto', foto, 'color', color, 'activo', activo, 'orden', orden, 'horarios', horarios) order by orden)
      from public.barberos where activo), '[]'::jsonb),
    'ocupado', coalesce((
      select jsonb_agg(o) from (
        select jsonb_build_object('barbero_id', barbero_id, 'fecha', fecha,
          'desde', to_char(hora_inicio, 'HH24:MI'), 'hasta', to_char(hora_fin, 'HH24:MI')) as o
        from public.turnos
        where fecha between public._hoy() and hasta and estado not in ('cancelado', 'no_asistio')
          and not (sena_estado = 'pendiente' and sena_vence < now())
        union all
        select jsonb_build_object('barbero_id', barbero_id, 'fecha', fecha,
          'desde', coalesce(to_char(hora_inicio, 'HH24:MI'), '00:00'), 'hasta', coalesce(to_char(hora_fin, 'HH24:MI'), '23:59'))
        from public.bloqueos where fecha between public._hoy() and hasta
      ) x), '[]'::jsonb)
  );
end;
$$;

-- Valida que un horario sea reservable (mismas reglas que el cálculo de la web).
create or replace function public._validar_horario(
  p_servicio public.servicios, p_barbero public.barberos, p_fecha date, p_hora time, p_excluir text
) returns time language plpgsql stable security definer set search_path = '' as $$
declare
  cfg public.configuracion;
  dia jsonb;
  fin time;
  dentro boolean := false;
  turno text;
  ini_turno time;
begin
  select * into cfg from public.configuracion where id = 1;
  if p_fecha < public._hoy() or p_fecha > public._hoy() + cfg.dias_max_reserva then
    raise exception 'Esa fecha no está disponible para reservar.';
  end if;
  if p_fecha + p_hora < public._ahora() + make_interval(hours => cfg.antelacion_min_horas) then
    raise exception 'Ese horario ya no se puede reservar online.';
  end if;
  if p_servicio.duracion_min >= 1440 or p_hora + make_interval(mins => p_servicio.duracion_min) <= p_hora then
    raise exception 'El servicio termina después del cierre.';
  end if;
  fin := p_hora + make_interval(mins => p_servicio.duracion_min);

  dia := p_barbero.horarios -> extract(dow from p_fecha)::int::text;
  if dia is null or coalesce((dia ->> 'activo')::boolean, false) = false then
    raise exception 'Ese día no atiende.';
  end if;
  foreach turno in array array['manana', 'tarde'] loop
    if jsonb_typeof(dia -> turno) = 'array' then
      ini_turno := (dia -> turno ->> 0)::time;
      if p_hora >= ini_turno and fin <= (dia -> turno ->> 1)::time
         and (extract(epoch from (p_hora - ini_turno)) / 60)::int % cfg.intervalo_minutos = 0 then
        dentro := true;
      end if;
    end if;
  end loop;
  if not dentro then
    raise exception 'Ese horario está fuera de la agenda.';
  end if;

  if exists (
    select 1 from public.bloqueos b
    where b.fecha = p_fecha and (b.barbero_id is null or b.barbero_id = p_barbero.id)
      and (b.hora_inicio is null or (p_hora < b.hora_fin and fin > b.hora_inicio))
  ) then
    raise exception 'Ese horario está ocupado.';
  end if;
  if exists (
    select 1 from public.turnos t
    where t.barbero_id = p_barbero.id and t.fecha = p_fecha and t.id is distinct from p_excluir
      and t.estado not in ('cancelado', 'no_asistio') and p_hora < t.hora_fin and fin > t.hora_inicio
  ) then
    raise exception 'Ese horario está ocupado.';
  end if;
  return fin;
end;
$$;

create or replace function public._vista_turno(t public.turnos) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'codigo', t.codigo, 'cliente_nombre', t.cliente_nombre, 'servicio_id', t.servicio_id,
    'servicio_nombre', t.servicio_nombre, 'barbero_id', t.barbero_id, 'fecha', t.fecha,
    'hora_inicio', to_char(t.hora_inicio, 'HH24:MI'), 'hora_fin', to_char(t.hora_fin, 'HH24:MI'),
    'duracion_min', t.duracion_min, 'precio', t.precio, 'estado', t.estado,
    'sena_monto', t.sena_monto, 'sena_estado', t.sena_estado, 'sena_vence', t.sena_vence)
$$;

drop function if exists public.publico_reservar(text, text, date, time, text, text, text);
create or replace function public.publico_reservar(
  p_servicio_id text, p_barbero_id text, p_fecha date, p_hora time,
  p_nombre text, p_telefono text, p_notas text default '', p_cumple text default null
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  srv public.servicios;
  brb public.barberos;
  cfg public.configuracion;
  fin time;
  t public.turnos;
begin
  if not public._nombre_ok(p_nombre) then raise exception 'Escribí tu nombre.'; end if;
  if not public._telefono_ok(p_telefono) then raise exception 'Revisá el WhatsApp: tiene que ser un celular con código de área.'; end if;
  if char_length(coalesce(p_notas, '')) > 280 then raise exception 'La nota es demasiado larga.'; end if;

  perform public._limite('reservar:' || p_telefono, 5, interval '1 hour');
  perform public._limite('reservar:global', 60, interval '10 minutes');

  -- Señas sin pagar que ya vencieron: liberan el horario antes de validar este turno
  update public.turnos set estado = 'cancelado', sena_estado = 'vencida'
   where sena_estado = 'pendiente' and sena_vence < now() and estado = 'confirmado'
     and fecha = p_fecha and barbero_id = p_barbero_id;

  select * into cfg from public.configuracion where id = 1;
  select * into srv from public.servicios where id = p_servicio_id and activo;
  select * into brb from public.barberos where id = p_barbero_id and activo;
  if srv.id is null or brb.id is null then raise exception 'Ese servicio o profesional ya no está disponible.'; end if;

  if (select count(*) from public.turnos where cliente_telefono = p_telefono
      and estado = 'confirmado' and fecha >= public._hoy()) >= 3 then
    raise exception 'Ya tenés 3 turnos pendientes. Cancelá uno para sacar otro.';
  end if;

  -- Candado del día: dos reservas simultáneas se validan una detrás de la otra
  perform public._candado_dia(p_fecha);
  fin := public._validar_horario(srv, brb, p_fecha, p_hora, null);

  loop
    begin
      insert into public.turnos (codigo, cliente_nombre, cliente_telefono, barbero_id, servicio_id, servicio_nombre,
        fecha, hora_inicio, hora_fin, duracion_min, precio, estado, notas, origen,
        sena_monto, sena_estado, sena_vence)
      values (public._codigo(), btrim(p_nombre), p_telefono, brb.id, srv.id, srv.nombre,
        p_fecha, p_hora, fin, srv.duracion_min, srv.precio,
        'confirmado',
        btrim(coalesce(p_notas, '')), 'web',
        -- Seña online: el horario queda tomado unos minutos hasta que se pague
        case when cfg.pagos_online and srv.sena > 0 then least(srv.sena, srv.precio) else 0 end,
        case when cfg.pagos_online and srv.sena > 0 then 'pendiente' end,
        case when cfg.pagos_online and srv.sena > 0 then now() + make_interval(mins => cfg.sena_minutos) end)
      returning * into t;
      exit;
    exception when unique_violation then
      -- código repetido (muy improbable): se genera otro
    end;
  end loop;
  -- Cumpleaños: solo si es válido y si todavía no lo teníamos
  if p_cumple ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then
    insert into public.clientes (telefono, cumple) values (p_telefono, p_cumple)
    on conflict (telefono) do update set cumple = coalesce(public.clientes.cumple, excluded.cumple);
  end if;
  return public._vista_turno(t);
exception when exclusion_violation then
  raise exception 'Ese horario está ocupado.';
end;
$$;

-- Importante: si no lo encuentra devuelve una fila vacía en lugar de lanzar
-- un error. Así el intento queda registrado (un error revertiría también el
-- registro del límite y permitiría probar códigos sin freno).
create or replace function public._buscar_turno(p_codigo text, p_telefono text) returns public.turnos
language plpgsql volatile security definer set search_path = '' as $$
declare t public.turnos;
begin
  perform public._limite('consulta:' || coalesce(p_telefono, '?'), 10, interval '10 minutes');
  perform public._limite('consulta:global', 300, interval '10 minutes');
  if not public._telefono_ok(p_telefono) or coalesce(p_codigo, '') !~ '^[0-9A-Z]{4,8}$' then
    return t;
  end if;
  select * into t from public.turnos where codigo = p_codigo and cliente_telefono = p_telefono;
  return t;
end;
$$;

create or replace function public._puede_cambiar(t public.turnos) returns boolean
language sql stable security definer set search_path = '' as $$
  select t.estado = 'confirmado'
    and (t.fecha + t.hora_inicio) - public._ahora()
        >= make_interval(hours => (select cancelacion_min_horas from public.configuracion where id = 1))
$$;

create or replace function public.publico_consultar(p_codigo text, p_telefono text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.turnos;
begin
  t := public._buscar_turno(p_codigo, p_telefono);
  if t.id is null then return null; end if;
  return public._vista_turno(t);
end;
$$;

-- "Mis turnos" por nombre y apellido. Devuelve los próximos turnos con ese nombre
-- (día, hora, servicio, profesional); el código solo viaja en los que el celular
-- demuestra haber reservado (manda su código y WhatsApp en p_mios).
create or replace function public._clave_nombre(p text) returns text
language sql immutable set search_path = '' as $$
  select translate(lower(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g')), 'áéíóúüñàèìòù', 'aeiouunaeiou')
$$;

create or replace function public.publico_buscar_por_nombre(p_nombre text, p_mios jsonb default '[]'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  clave text := public._clave_nombre(p_nombre);
  res jsonb := '[]'::jsonb;
  t public.turnos;
  propio boolean;
begin
  if not public._nombre_ok(p_nombre) or array_length(regexp_split_to_array(clave, ' '), 1) < 2 then
    raise exception 'Escribí tu nombre y apellido.';
  end if;
  if jsonb_typeof(p_mios) <> 'array' or jsonb_array_length(p_mios) > 10 then p_mios := '[]'::jsonb; end if;
  perform public._limite('nombre:' || clave, 10, interval '10 minutes');
  perform public._limite('consulta:global', 300, interval '10 minutes');
  for t in
    select * from public.turnos
    where estado = 'confirmado' and fecha >= public._hoy()
      and public._clave_nombre(cliente_nombre) = clave
    order by fecha, hora_inicio limit 6
  loop
    select exists (
      select 1 from jsonb_array_elements(p_mios) m
      where m->>'codigo' = t.codigo and m->>'telefono' = t.cliente_telefono
    ) into propio;
    if propio then
      res := res || jsonb_build_array(public._vista_turno(t) || jsonb_build_object('telefono', t.cliente_telefono, 'editable', true));
    else
      res := res || jsonb_build_array(jsonb_build_object(
        'servicio_nombre', t.servicio_nombre, 'barbero_id', t.barbero_id, 'fecha', t.fecha,
        'hora_inicio', to_char(t.hora_inicio, 'HH24:MI'), 'estado', t.estado, 'editable', false));
    end if;
  end loop;
  return res;
end;
$$;

create or replace function public.publico_cancelar(p_codigo text, p_telefono text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.turnos;
begin
  t := public._buscar_turno(p_codigo, p_telefono);
  if t.id is null then return null; end if;
  if not public._puede_cambiar(t) then
    raise exception 'Ya pasó el plazo para cancelar online. Escribinos por WhatsApp.';
  end if;
  update public.turnos set estado = 'cancelado' where id = t.id returning * into t;
  return public._vista_turno(t);
end;
$$;

create or replace function public.publico_reprogramar(
  p_codigo text, p_telefono text, p_servicio_id text, p_barbero_id text, p_fecha date, p_hora time
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.turnos;
  srv public.servicios;
  brb public.barberos;
  cfg public.configuracion;
  fin time;
begin
  t := public._buscar_turno(p_codigo, p_telefono);
  if t.id is null then return null; end if;
  if not public._puede_cambiar(t) then
    raise exception 'Ya pasó el plazo para cambiar el turno online.';
  end if;
  select * into srv from public.servicios where id = p_servicio_id and activo;
  select * into brb from public.barberos where id = p_barbero_id and activo;
  if srv.id is null or brb.id is null then raise exception 'Ese servicio o profesional ya no está disponible.'; end if;
  -- Un cambio de servicio no puede saltearse la seña: la que ya tiene el turno (pagada, o por
  -- pagar) tiene que alcanzar para el servicio nuevo.
  select * into cfg from public.configuracion where id = 1;
  if srv.id <> t.servicio_id and cfg.pagos_online
     and least(srv.sena, srv.precio) > (case when t.sena_estado in ('pagada', 'pendiente') then t.sena_monto else 0 end) then
    raise exception 'Ese servicio se reserva con seña. Cancelá este turno y sacá uno nuevo.';
  end if;
  perform public._candado_dia(p_fecha);
  fin := public._validar_horario(srv, brb, p_fecha, p_hora, t.id);
  update public.turnos set barbero_id = brb.id, servicio_id = srv.id, servicio_nombre = srv.nombre,
    fecha = p_fecha, hora_inicio = p_hora, hora_fin = fin, duracion_min = srv.duracion_min,
    precio = srv.precio, recordado_en = null
  where id = t.id returning * into t;
  return public._vista_turno(t);
exception when exclusion_violation then
  raise exception 'Ese horario está ocupado.';
end;
$$;

create or replace function public.publico_lista_espera(
  p_nombre text, p_telefono text, p_servicio_id text, p_barbero_id text, p_fecha date, p_consentimiento boolean
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare dup boolean;
begin
  if not public._nombre_ok(p_nombre) or not public._telefono_ok(p_telefono) or not coalesce(p_consentimiento, false) then
    raise exception 'Completá nombre, WhatsApp y aceptá que te contactemos.';
  end if;
  if p_fecha < public._hoy() or p_fecha > public._hoy() + 180 then raise exception 'Fecha inválida.'; end if;
  perform public._limite('espera:' || p_telefono, 5, interval '1 hour');
  perform public._limite('espera:global', 60, interval '10 minutes');
  select exists (select 1 from public.lista_espera where cliente_telefono = p_telefono and fecha = p_fecha and estado = 'pendiente') into dup;
  if not dup then
    insert into public.lista_espera (cliente_nombre, cliente_telefono, servicio_id, barbero_id, fecha, consentimiento)
    values (btrim(p_nombre), p_telefono,
      (select id from public.servicios where id = p_servicio_id),
      (select id from public.barberos where id = p_barbero_id),
      p_fecha, true);
  end if;
  return jsonb_build_object('duplicate', dup);
end;
$$;

-- Venta de un producto: descuenta el stock y registra la venta en una sola operación.
create or replace function public.vender_producto(p_producto_id text, p_cantidad int, p_metodo text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  p public.productos;
begin
  if not public.es_equipo() then raise exception 'Tu sesión no tiene permiso para esto.'; end if;
  if p_cantidad is null or p_cantidad not between 1 and 99 then raise exception 'Elegí la cantidad.'; end if;
  if p_metodo not in ('efectivo', 'transferencia', 'tarjeta') then raise exception 'Elegí cómo pagó.'; end if;
  update public.productos set stock = stock - p_cantidad
   where id = p_producto_id and stock >= p_cantidad
  returning * into p;
  if p.id is null then raise exception 'No hay stock suficiente.'; end if;
  insert into public.ventas (producto_id, nombre, cantidad, precio_unit, metodo)
  values (p.id, p.nombre, p_cantidad, p.precio, p_metodo);
  return true;
end;
$$;

-- Solo estas funciones quedan expuestas al público.
revoke all on all functions in schema public from anon, public;
grant execute on function public.publico_agenda() to anon, authenticated;
grant execute on function public.publico_reservar(text, text, date, time, text, text, text, text) to anon, authenticated;
grant execute on function public.publico_consultar(text, text) to anon, authenticated;
grant execute on function public.publico_buscar_por_nombre(text, jsonb) to anon, authenticated;
grant execute on function public.publico_cancelar(text, text) to anon, authenticated;
grant execute on function public.publico_reprogramar(text, text, text, text, date, time) to anon, authenticated;
grant execute on function public.publico_lista_espera(text, text, text, text, date, boolean) to anon, authenticated;
grant execute on function public.vender_producto(text, int, text) to authenticated;
grant execute on function public.es_equipo(), public.es_admin(), public.mi_barbero(), public._codigo(), public._hoy() to authenticated;

-- ---------------------------------------------------------------------
-- Recordatorios automáticos por WhatsApp
-- Los llama SOLO la función del servidor supabase/functions/recordatorios
-- (con la clave service_role, que nunca llega al navegador).
-- ---------------------------------------------------------------------
-- Toma los turnos que empiezan dentro de los próximos N minutos, los marca
-- como avisados en la misma operación (así dos ejecuciones nunca mandan dos
-- veces el mismo mensaje) y los devuelve para enviar.
create or replace function public._recordatorios_a_enviar()
returns table (turno_id text, nombre text, telefono text, hora text, servicio text, negocio text, minutos integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  cfg record;
begin
  select c.recordatorio_auto, c.recordatorio_min, c.nombre_negocio into cfg from public.configuracion c where c.id = 1;
  if cfg is null or not cfg.recordatorio_auto then
    return;
  end if;
  return query
  with elegidos as (
    update public.turnos t
       set recordado_en = now()
     where t.recordado_en is null
       and t.cliente_telefono <> ''
       and t.estado = 'confirmado'
       and t.fecha between public._hoy() and public._hoy() + 1
       and (t.fecha + t.hora_inicio) > public._ahora()
       and (t.fecha + t.hora_inicio) <= public._ahora() + make_interval(mins => cfg.recordatorio_min)
       -- Si reservó cuando ya faltaba menos que eso, no hace falta recordarle
       and (t.creado_en at time zone 'America/Argentina/Buenos_Aires') <= (t.fecha + t.hora_inicio) - make_interval(mins => cfg.recordatorio_min)
    returning t.id, t.cliente_nombre, t.cliente_telefono, t.hora_inicio, t.servicio_nombre
  )
  select e.id, e.cliente_nombre, e.cliente_telefono, to_char(e.hora_inicio, 'HH24:MI'), e.servicio_nombre, cfg.nombre_negocio::text, cfg.recordatorio_min
    from elegidos e;
end;
$$;

-- Si WhatsApp rechazó el envío, el turno vuelve a quedar sin avisar para reintentar.
create or replace function public._recordatorio_fallido(p_turno_id text) returns void
language sql security definer set search_path = '' as $$
  update public.turnos set recordado_en = null where id = p_turno_id
$$;

revoke all on function public._recordatorios_a_enviar() from public, anon, authenticated;
revoke all on function public._recordatorio_fallido(text) from public, anon, authenticated;
grant execute on function public._recordatorios_a_enviar() to service_role;
grant execute on function public._recordatorio_fallido(text) to service_role;

-- Pedido de reseña: turnos cobrados hace más de 90 minutos (y menos de un día), una vez cada
-- 4 meses por cliente. Se marcan en la misma operación para no pedir dos veces.
create or replace function public._resenas_a_pedir()
returns table (turno_id text, nombre text, telefono text, negocio text, link text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  cfg record;
begin
  select c.resena_auto, c.link_resenas, c.nombre_negocio into cfg from public.configuracion c where c.id = 1;
  if cfg is null or not cfg.resena_auto or cfg.link_resenas = '' then
    return;
  end if;
  return query
  with elegidos as (
    update public.turnos t
       set resena_pedida_en = now()
     where t.estado = 'completado'
       and t.resena_pedida_en is null
       and t.cliente_telefono <> ''
       and t.completado_en between now() - interval '1 day' and now() - interval '90 minutes'
       and not exists (
         select 1 from public.turnos o
          where o.cliente_telefono = t.cliente_telefono and o.id <> t.id
            and o.resena_pedida_en > now() - interval '120 days')
    returning t.id, t.cliente_nombre, t.cliente_telefono
  )
  select e.id, e.cliente_nombre, e.cliente_telefono, cfg.nombre_negocio::text, cfg.link_resenas::text from elegidos e;
end;
$$;

-- Respuesta del cliente al recordatorio ("Voy" / "No puedo"). Solo vale si el WhatsApp que
-- responde es el del turno. Con "No puedo" se cancela (y, como en toda cancelación, se avisa a la lista de espera).
create or replace function public._responder_recordatorio(p_turno_id text, p_telefono text, p_respuesta text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t public.turnos;
begin
  if p_respuesta not in ('voy', 'no_puede') then return jsonb_build_object('ok', false); end if;
  select * into t from public.turnos
   where id = p_turno_id and cliente_telefono = p_telefono and estado = 'confirmado'
     and fecha >= public._hoy();
  if t.id is null then return jsonb_build_object('ok', false); end if;
  if p_respuesta = 'voy' then
    update public.turnos set respuesta_cliente = 'voy', estado = 'confirmado' where id = t.id;
    return jsonb_build_object('ok', true, 'respuesta', 'voy', 'negocio', (select nombre_negocio from public.configuracion where id = 1));
  end if;
  update public.turnos set respuesta_cliente = 'no_puede', estado = 'cancelado' where id = t.id;
  return jsonb_build_object('ok', true, 'respuesta', 'no_puede',
    'negocio', (select nombre_negocio from public.configuracion where id = 1));
end;
$$;

-- Lista de espera: por cada horario liberado que sigue libre, el primero anotado para ese día
-- (y ese profesional, si eligió uno). Se marca en la misma operación para no avisar dos veces.
create or replace function public._esperas_a_avisar()
returns table (espera_id text, nombre text, telefono text, fecha text, hora text, negocio text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  h public.horarios_liberados;
  e public.lista_espera;
begin
  for h in delete from public.horarios_liberados returning * loop
    -- Ya pasó, se volvió a ocupar, el local lo bloqueó o el profesional ya no atiende
    continue when (h.fecha + h.hora_inicio) <= public._ahora()
      or not exists (select 1 from public.barberos b where b.id = h.barbero_id and b.activo)
      or exists (select 1 from public.turnos t
                  where t.barbero_id = h.barbero_id and t.fecha = h.fecha
                    and t.estado not in ('cancelado', 'no_asistio')
                    and t.hora_inicio < h.hora_fin and t.hora_fin > h.hora_inicio)
      or exists (select 1 from public.bloqueos k
                  where k.fecha = h.fecha and (k.barbero_id is null or k.barbero_id = h.barbero_id)
                    and (k.hora_inicio is null or (k.hora_inicio < h.hora_fin and k.hora_fin > h.hora_inicio)));
    select * into e from public.lista_espera l
     where l.estado = 'pendiente' and l.fecha = h.fecha
       and (l.barbero_id is null or l.barbero_id = h.barbero_id)
       and l.cliente_telefono <> h.cliente_telefono
     order by l.creado_en limit 1 for update skip locked;
    continue when e.id is null;
    update public.lista_espera set estado = 'avisado' where id = e.id;
    return query select e.id, e.cliente_nombre, e.cliente_telefono, to_char(h.fecha, 'DD/MM'),
      to_char(h.hora_inicio, 'HH24:MI'), (select c.nombre_negocio from public.configuracion c where c.id = 1);
  end loop;
end;
$$;

-- Si WhatsApp rechazó el envío, la persona vuelve a quedar en espera.
create or replace function public._espera_fallida(p_espera_id text) returns void
language sql security definer set search_path = '' as $$
  update public.lista_espera set estado = 'pendiente' where id = p_espera_id and estado = 'avisado'
$$;

revoke all on function public._esperas_a_avisar() from public, anon, authenticated;
revoke all on function public._espera_fallida(text) from public, anon, authenticated;
grant execute on function public._esperas_a_avisar(), public._espera_fallida(text) to service_role;

revoke all on function public._resenas_a_pedir() from public, anon, authenticated;
revoke all on function public._responder_recordatorio(text, text, text) from public, anon, authenticated;
grant execute on function public._resenas_a_pedir() to service_role;
grant execute on function public._responder_recordatorio(text, text, text) to service_role;

-- Cierre automático: cuando termina el horario de un turno se da por atendido y cobrado al
-- precio del servicio, sin que nadie toque nada. Forma de pago: abono si el cliente tiene uno
-- pagado ese mes con cortes disponibles, transferencia si lo eligió al reservar, si no efectivo.
-- Lo único manual que queda es marcar "No vino" (y eso también corrige un turno ya cerrado).
create or replace function public.completar_turnos_pasados() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  metodo text;
  n integer := 0;
begin
  -- Desde la app solo lo puede correr el equipo; el cron corre como postgres (sin usuario).
  if auth.uid() is not null and not public.es_equipo() then
    return 0;
  end if;
  -- Señas que no se pagaron a tiempo: el horario se libera
  update public.turnos set estado = 'cancelado', sena_estado = 'vencida'
   where sena_estado = 'pendiente' and sena_vence < now() and estado = 'confirmado';
  for r in
    select t.id, t.cliente_telefono, t.fecha, t.precio, t.notas
      from public.turnos t
     where t.estado in ('confirmado', 'en_silla')
       and (t.fecha + t.hora_fin) <= public._ahora()
       and t.fecha >= public._hoy() - 60
     order by t.fecha, t.hora_inicio
       for update skip locked
  loop
    metodo := case when position('Paga por transferencia.' in r.notas) > 0 then 'transferencia' else 'efectivo' end;
    if r.cliente_telefono <> '' and exists (
      select 1
        from public.abonados a
        join public.planes p on p.id = a.plan_id
        join public.pagos_abono pa on pa.abonado_id = a.id and pa.mes = to_char(r.fecha, 'YYYY-MM')
       where a.activo and a.telefono = r.cliente_telefono
         and p.cortes_mes > (
           select count(*) from public.turnos u
            where u.cliente_telefono = r.cliente_telefono and u.pago_metodo = 'abono'
              and to_char(u.fecha, 'YYYY-MM') = to_char(r.fecha, 'YYYY-MM'))
    ) then
      metodo := 'abono';
    end if;
    update public.turnos
       set estado = 'completado',
           pago_metodo = metodo,
           cobrado = case when metodo = 'abono' then 0 else r.precio end
     where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.completar_turnos_pasados() from public, anon;
grant execute on function public.completar_turnos_pasados() to authenticated, service_role;

-- Si el proyecto tiene pg_cron (Database → Extensions), se corre solo cada 5 minutos,
-- aunque nadie abra el panel. Sin pg_cron, lo corre el panel al abrirse y cada minuto.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('completar-turnos', '*/5 * * * *', 'select public.completar_turnos_pasados()');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Fotos que sube el dueño (barberos y productos)
-- ---------------------------------------------------------------------
-- Carpeta pública "fotos": cualquiera puede VER las fotos (salen en la web), pero solo el
-- dueño puede subir, cambiar o borrar. Solo WebP de hasta 1 MB (la app las achica antes).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 1048576, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/webp'];

drop policy if exists fotos_subir on storage.objects;
create policy fotos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.es_admin()
              and (storage.foldername(name))[1] in ('barberos', 'productos'));
drop policy if exists fotos_cambiar on storage.objects;
create policy fotos_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and public.es_admin())
  with check (bucket_id = 'fotos' and public.es_admin());
drop policy if exists fotos_borrar on storage.objects;
create policy fotos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.es_admin());

-- La foto puede ser un archivo del sitio (/img/...) o una subida a esa carpeta.
alter table public.barberos drop constraint if exists barberos_foto_check;
alter table public.barberos add constraint barberos_foto_check check (
  foto ~ '^(/img/[A-Za-z0-9_-]+\.(webp|jpg|png))?$'
  or foto ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/fotos/barberos/[A-Za-z0-9_-]+\.webp$');
alter table public.productos drop constraint if exists productos_foto_check;
alter table public.productos add constraint productos_foto_check check (
  foto ~ '^(/img/[A-Za-z0-9_-]+\.(webp|jpg|png))?$'
  or foto ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/fotos/productos/[A-Za-z0-9_-]+\.webp$');

-- ---------------------------------------------------------------------
-- Señas con Mercado Pago
-- ---------------------------------------------------------------------
-- El turno con seña entra reservado y con la seña "pendiente": el horario queda tomado
-- unos minutos (sena_minutos). Si no se paga, se libera solo. Si se paga, queda "pagada".
-- Si después se cancela (el cliente en plazo, o el local), la seña pasa a "devolver" y la
-- función pagos la devuelve sola por Mercado Pago. Si el cliente no viene, queda para el local.

create or replace function public._sena_devolver() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.estado = 'cancelado' and old.estado is distinct from 'cancelado' and old.sena_estado = 'pagada' then
    new.sena_estado := 'devolver';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_sena_devolver on public.turnos;
create trigger trg_sena_devolver before update of estado on public.turnos
for each row execute function public._sena_devolver();

-- Lo llama SOLO la función pagos, cuando Mercado Pago confirma un pago aprobado.
create or replace function public._sena_pagada(p_turno_id text, p_pago_id text, p_monto numeric)
returns text language plpgsql security definer set search_path = '' as $$
declare t public.turnos;
begin
  select * into t from public.turnos where id = p_turno_id for update;
  if t.id is null or t.sena_monto <= 0 then return 'desconocido'; end if;
  if t.sena_estado in ('pagada', 'devolver', 'devuelta') then return 'repetido'; end if;
  if p_monto < t.sena_monto or coalesce(p_pago_id, '') !~ '^[0-9]{1,30}$' then return 'monto'; end if;
  if t.estado = 'confirmado' and t.sena_estado = 'pendiente' then
    update public.turnos set sena_estado = 'pagada', sena_pago_id = p_pago_id where id = t.id;
    return 'pagada';
  end if;
  -- Pagó tarde y el horario ya se había liberado: si sigue libre, se recupera el turno;
  -- si no, se le devuelve la plata.
  begin
    update public.turnos set estado = 'confirmado', sena_estado = 'pagada', sena_pago_id = p_pago_id
     where id = t.id and t.estado = 'cancelado' and (t.fecha + t.hora_inicio) > public._ahora();
    if found then return 'pagada'; end if;
  exception when exclusion_violation then
    null;
  end;
  update public.turnos set sena_estado = 'devolver', sena_pago_id = p_pago_id where id = t.id;
  return 'devolver';
end;
$$;

-- Lo llama SOLO la función pagos: el turno a pagar, buscado por código y WhatsApp.
create or replace function public._sena_a_pagar(p_codigo text, p_telefono text)
returns table (turno_id text, monto integer, servicio text, negocio text, vence timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare t public.turnos;
begin
  t := public._buscar_turno(p_codigo, p_telefono);
  if t.id is null or t.estado <> 'confirmado' or t.sena_estado <> 'pendiente' or t.sena_vence <= now() then
    return;
  end if;
  return query select t.id, t.sena_monto, t.servicio_nombre,
    (select nombre_negocio from public.configuracion where id = 1)::text, t.sena_vence;
end;
$$;

-- Lo llama SOLO la función pagos: señas a devolver.
create or replace function public._senas_a_devolver()
returns table (turno_id text, pago_id text)
language sql security definer set search_path = '' as $$
  select id, sena_pago_id from public.turnos
   where sena_estado = 'devolver' and sena_pago_id is not null
   order by fecha limit 20
$$;
create or replace function public._sena_devuelta(p_turno_id text) returns void
language sql security definer set search_path = '' as $$
  update public.turnos set sena_estado = 'devuelta' where id = p_turno_id and sena_estado = 'devolver'
$$;

-- ---------------------------------------------------------------------
-- Avisos al dueño y saludo de cumpleaños (los manda la función recordatorios)
-- ---------------------------------------------------------------------
-- Turnos nuevos sacados por la web, para avisarle al dueño por WhatsApp. Se marcan en la
-- misma operación para no avisar dos veces.
create or replace function public._turnos_nuevos_dueno()
returns table (telefono text, cliente text, servicio text, fecha text, hora text, barbero text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare cfg record;
begin
  select c.aviso_turno_nuevo, c.whatsapp_dueno into cfg from public.configuracion c where c.id = 1;
  if cfg is null or not cfg.aviso_turno_nuevo or cfg.whatsapp_dueno = '' then return; end if;
  return query
  with nuevos as (
    update public.turnos t set dueno_avisado_en = now()
     where t.origen = 'web' and t.dueno_avisado_en is null and t.estado = 'confirmado'
       and t.creado_en > now() - interval '1 day'
       and (t.sena_estado is null or t.sena_estado = 'pagada')
    returning t.cliente_nombre, t.servicio_nombre, t.fecha, t.hora_inicio, t.barbero_id
  )
  select cfg.whatsapp_dueno::text, n.cliente_nombre, n.servicio_nombre,
         to_char(n.fecha, 'DD/MM'), to_char(n.hora_inicio, 'HH24:MI'),
         coalesce(split_part(b.nombre, ' ', 1), '')
    from nuevos n left join public.barberos b on b.id = n.barbero_id;
end;
$$;

-- Resumen de la semana pasada (lunes a domingo), una vez por semana, el lunes desde las 9.
create or replace function public._resumen_semanal()
returns table (telefono text, negocio text, facturado integer, atendidos integer, no_vinieron integer, gastos integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  cfg record;
  lunes date := date_trunc('week', public._ahora())::date;
  desde date := lunes - 7;
  hasta date := lunes - 1;
begin
  select c.resumen_semanal, c.whatsapp_dueno, c.resumen_enviado, c.nombre_negocio
    into cfg from public.configuracion c where c.id = 1;
  if cfg is null or not cfg.resumen_semanal or cfg.whatsapp_dueno = ''
     or public._ahora()::time < time '09:00' or coalesce(cfg.resumen_enviado, date '2000-01-01') >= lunes then
    return;
  end if;
  update public.configuracion set resumen_enviado = lunes where id = 1;
  return query select
    cfg.whatsapp_dueno::text, cfg.nombre_negocio::text,
    (coalesce((select sum(coalesce(t.cobrado, t.precio) + t.propina) from public.turnos t
               where t.estado = 'completado' and t.fecha between desde and hasta), 0)
     -- Señas de los que no vinieron: quedan para el local (igual que en la Caja)
     + coalesce((select sum(t.sena_monto) from public.turnos t
                 where t.estado = 'no_asistio' and t.sena_estado = 'pagada' and t.fecha between desde and hasta), 0)
     + coalesce((select sum(v.cantidad * v.precio_unit) from public.ventas v where v.fecha between desde and hasta), 0)
     + coalesce((select sum(p.monto) from public.pagos_abono p where p.fecha between desde and hasta), 0))::integer,
    (select count(*) from public.turnos t where t.estado = 'completado' and t.fecha between desde and hasta)::integer,
    (select count(*) from public.turnos t where t.estado = 'no_asistio' and t.fecha between desde and hasta)::integer,
    coalesce((select sum(g.monto) from public.gastos g where g.fecha between desde and hasta), 0)::integer;
end;
$$;

-- Cumpleaños de hoy, una vez por año por cliente, desde las 10.
create or replace function public._cumples_de_hoy()
returns table (telefono text, nombre text, negocio text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  cfg record;
  anio integer := extract(year from public._hoy())::integer;
begin
  select c.cumple_auto, c.nombre_negocio into cfg from public.configuracion c where c.id = 1;
  if cfg is null or not cfg.cumple_auto or public._ahora()::time < time '10:00' then return; end if;
  return query
  with hoy as (
    update public.clientes c set cumple_saludado = anio
     where c.cumple = to_char(public._hoy(), 'MM-DD') and coalesce(c.cumple_saludado, 0) < anio
    returning c.telefono
  )
  select h.telefono,
         coalesce((select t.cliente_nombre from public.turnos t where t.cliente_telefono = h.telefono
                    order by t.creado_en desc limit 1), ''),
         cfg.nombre_negocio::text
    from hoy h;
end;
$$;

-- ---------------------------------------------------------------------
-- Datos viejos: lo que dice la política de privacidad (2 años sin turnos, se borra)
-- ---------------------------------------------------------------------
create or replace function public._borrar_datos_viejos() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.turnos where fecha < public._hoy() - 730;
  delete from public.clientes c
   where c.actualizado_en < now() - interval '730 days'
     and not exists (select 1 from public.turnos t where t.cliente_telefono = c.telefono);
  delete from public.lista_espera where fecha < public._hoy() - 30;
  delete from public.horarios_liberados where fecha < public._hoy();
  delete from public.auditoria_turnos where creado_en < now() - interval '730 days';
end;
$$;

revoke all on function public._sena_pagada(text, text, numeric) from public, anon, authenticated;
revoke all on function public._sena_a_pagar(text, text) from public, anon, authenticated;
revoke all on function public._senas_a_devolver() from public, anon, authenticated;
revoke all on function public._sena_devuelta(text) from public, anon, authenticated;
revoke all on function public._turnos_nuevos_dueno() from public, anon, authenticated;
revoke all on function public._resumen_semanal() from public, anon, authenticated;
revoke all on function public._cumples_de_hoy() from public, anon, authenticated;
revoke all on function public._borrar_datos_viejos() from public, anon, authenticated;
grant execute on function public._sena_pagada(text, text, numeric), public._sena_a_pagar(text, text),
  public._senas_a_devolver(), public._sena_devuelta(text), public._turnos_nuevos_dueno(),
  public._resumen_semanal(), public._cumples_de_hoy(), public._borrar_datos_viejos() to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('borrar-datos-viejos', '30 4 * * *', 'select public._borrar_datos_viejos()');
  end if;
end $$;

-- Turnos y bloqueos en vivo para la agenda del equipo (respeta RLS)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.turnos; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.bloqueos; exception when duplicate_object then null; end;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Datos iniciales mínimos (editables desde Ajustes)
-- ---------------------------------------------------------------------
insert into public.configuracion (id) values (1) on conflict (id) do nothing;

-- Después de crear tu usuario en Authentication > Users, dale acceso de dueño:
--   insert into public.perfiles (id, nombre, rol)
--   values ('<uuid-del-usuario>', 'Tu nombre', 'admin');
-- Para un profesional:
--   insert into public.perfiles (id, nombre, rol, barbero_id)
--   values ('<uuid>', 'Nombre', 'barbero', '<id-del-barbero>');
