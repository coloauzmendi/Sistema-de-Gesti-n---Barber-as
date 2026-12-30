// Pruebas de supabase/schema.sql en un Postgres local y descartable (npm run test:db).
// Levanta su propia base en una carpeta temporal y nunca lee credenciales: no puede tocar una real.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const sql = (ruta) => readFileSync(new URL(ruta, import.meta.url), "utf8");
const DUENO = "00000000-0000-0000-0000-000000000001";
const LUCAS = "00000000-0000-0000-0000-000000000002";
const SIN_PERFIL = "00000000-0000-0000-0000-000000000003";
const ANA = "5493415550001";
const BETO = "5493415550002";

let carpeta, servidor, pool, dia;

const puertoLibre = () => new Promise((ok, mal) => {
  const s = createServer().once("error", mal).listen(0, "127.0.0.1", () => {
    const { port } = s.address();
    s.close(() => ok(port));
  });
});

before(async () => {
  carpeta = mkdtempSync(join(tmpdir(), "a1click-db-"));
  chmodSync(carpeta, 0o755); // para que el usuario de Postgres pueda entrar
  const port = await puertoLibre();
  servidor = new EmbeddedPostgres({
    databaseDir: join(carpeta, "datos"), port, user: "postgres", password: "local", persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C", "--locale-provider=builtin", "--builtin-locale=C.UTF-8"],
    // Postgres no arranca como root (pasa en contenedores): usa un usuario del sistema aparte
    createPostgresUser: process.getuid?.() === 0,
    onLog: () => {},
  });
  await servidor.initialise();
  await servidor.start();
  pool = new pg.Pool({ host: "127.0.0.1", port, user: "postgres", password: "local", database: "postgres" });
  await pool.query(sql("./supabase-local.sql"));
  await pool.query(sql("../supabase/schema.sql"));

  const horarios = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, { activo: true, manana: ["09:00", "13:00"], tarde: null }]));
  await pool.query("insert into auth.users values ($1), ($2), ($3)", [DUENO, LUCAS, SIN_PERFIL]);
  await pool.query("insert into barberos (id, nombre, horarios) values ('lucas', 'Lucas', $1), ('marcos', 'Marcos', $1)", [horarios]);
  await pool.query("insert into perfiles (id, nombre, rol, barbero_id) values ($1, 'Dueño', 'admin', null), ($2, 'Lucas', 'barbero', 'lucas')", [DUENO, LUCAS]);
  await pool.query(`insert into servicios (id, nombre, duracion_min, precio, sena) values
    ('corte', 'Corte', 30, 10000, 0), ('color', 'Color', 60, 40000, 5000)`);
  dia = (await pool.query("select (_hoy() + 2)::text as d")).rows[0].d;
});

after(async () => {
  await pool?.end();
  await servidor?.stop();
  if (carpeta) rmSync(carpeta, { recursive: true, force: true });
});

beforeEach(async () => {
  await pool.query("truncate turnos, clientes, lista_espera, limites_publicos, auditoria_turnos, gastos, bloqueos");
  await pool.query("update configuracion set pagos_online = true, cancelacion_min_horas = 2");
});

// Corre consultas con los permisos de un rol, como lo hace la API de Supabase.
async function como(rol, uid, hacer) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(`set local role ${rol}`);
    await c.query("select set_config('request.jwt.claims', $1, true)", [uid ? JSON.stringify({ sub: uid }) : ""]);
    const r = await hacer((texto, valores) => c.query(texto, valores));
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
const visitante = (texto, valores) => como("anon", null, (q) => q(texto, valores));
const dueno = (texto, valores) => como("authenticated", DUENO, (q) => q(texto, valores));
const barbero = (texto, valores) => como("authenticated", LUCAS, (q) => q(texto, valores));
const servidorApp = (texto, valores) => como("service_role", null, (q) => q(texto, valores));

const RESERVAR = "select publico_reservar($1, $2, $3, $4, $5, $6) as t";
const datos = ({ servicio = "corte", con = "lucas", hora = "10:00", nombre = "Ana Paz", tel = ANA } = {}) => [servicio, con, dia, hora, nombre, tel];
const reservar = async (d) => (await visitante(RESERVAR, datos(d))).rows[0].t;
const turno = async (codigo) => (await pool.query("select * from turnos where codigo = $1", [codigo])).rows[0];
const pagar = async (codigo, monto = 5000, pago = "123") =>
  (await servidorApp("select _sena_pagada($1, $2, $3) as r", [(await turno(codigo)).id, pago, monto])).rows[0].r;
const vencer = (codigo) => pool.query("update turnos set sena_vence = now() - interval '1 minute' where codigo = $1", [codigo]);

// ---------------------------------------------------------------- Reservas

test("reserva: el precio y la duración los pone la base", async () => {
  const t = await reservar();
  assert.deepEqual([t.estado, t.precio, t.hora_inicio, t.hora_fin, t.sena_estado], ["confirmado", 10000, "10:00", "10:30", null]);
});

test("agenda pública: un turno reservado aparece ocupado, sin datos del cliente", async () => {
  await reservar();
  const agenda = (await visitante("select publico_agenda() as a")).rows[0].a;
  assert.deepEqual(agenda.ocupado, [{ barbero_id: "lucas", fecha: dia, desde: "10:00", hasta: "10:30" }]);
});

test("dos personas reservan la misma hora a la vez: entra una sola", async () => {
  const [a, b] = [await pool.connect(), await pool.connect()];
  try {
    for (const c of [a, b]) await c.query("begin; set local role anon");
    await a.query(RESERVAR, datos()); // Ana todavía no terminó...
    const segunda = b.query(RESERVAR, datos({ nombre: "Beto Gil", tel: BETO })).then(() => "entró", (e) => e.message);
    const primero = await Promise.race([segunda, new Promise((ok) => setTimeout(ok, 300, "espera"))]);
    assert.equal(primero, "espera"); // ...y Beto espera su turno en la base
    await a.query("commit");
    assert.match(await segunda, /está ocupado/);
  } finally {
    await a.query("rollback");
    await b.query("rollback");
    a.release();
    b.release();
  }
  assert.equal((await pool.query("select count(*)::int as n from turnos")).rows[0].n, 1);
});

test("la tabla misma rechaza turnos pisados, y acepta los seguidos, los de otro barbero y los liberados", async () => {
  const cargar = (con, desde, hasta) => dueno(
    `insert into turnos (cliente_nombre, barbero_id, servicio_id, servicio_nombre, fecha, hora_inicio, hora_fin, duracion_min, precio)
     values ('Mostrador', $1, 'corte', 'Corte', $2, $3, $4, 30, 10000)`, [con, dia, desde, hasta]);
  await cargar("lucas", "10:00", "10:30");
  await assert.rejects(cargar("lucas", "10:15", "10:45"), { code: "23P01" });
  await cargar("lucas", "10:30", "11:00");
  await cargar("marcos", "10:00", "10:30");
  await dueno("update turnos set estado = 'no_asistio' where barbero_id = 'lucas' and hora_inicio = '10:00'");
  await cargar("lucas", "10:00", "10:30");
});

test("reserva: rechaza horarios inválidos, bloqueados y un cuarto turno pendiente", async () => {
  await assert.rejects(reservar({ hora: "15:00" }), /fuera de la agenda/);
  await assert.rejects(reservar({ hora: "10:10" }), /fuera de la agenda/);
  await dueno("insert into bloqueos (barbero_id, fecha, hora_inicio, hora_fin) values ('lucas', $1, '12:00', '13:00')", [dia]);
  await assert.rejects(reservar({ hora: "12:00" }), /está ocupado/);
  for (const hora of ["09:00", "09:30", "10:00"]) await reservar({ hora });
  await assert.rejects(reservar({ hora: "10:30" }), /Ya tenés 3 turnos/);
});

test("cancelar y reprogramar: solo con el código y el WhatsApp del turno, y dentro del plazo", async () => {
  const { codigo } = await reservar();
  const cancelar = async (tel) => (await visitante("select publico_cancelar($1, $2) as t", [codigo, tel])).rows[0].t;
  assert.equal(await cancelar(BETO), null);
  const movido = await visitante("select publico_reprogramar($1, $2, 'corte', 'lucas', $3, '11:00') as t", [codigo, ANA, dia]);
  assert.equal(movido.rows[0].t.hora_inicio, "11:00");
  await pool.query("update configuracion set cancelacion_min_horas = 168");
  await assert.rejects(cancelar(ANA), /pasó el plazo/);
  await pool.query("update configuracion set cancelacion_min_horas = 2");
  assert.equal((await cancelar(ANA)).estado, "cancelado");
  await reservar({ hora: "11:00", nombre: "Beto Gil", tel: BETO }); // el horario quedó libre
});

// ------------------------------------------------------------------- Señas

test("seña: toma el horario, no acepta un monto menor y un pago repetido no cuenta dos veces", async () => {
  const t = await reservar({ servicio: "color" });
  assert.deepEqual([t.sena_monto, t.sena_estado], [5000, "pendiente"]);
  await assert.rejects(reservar({ nombre: "Beto Gil", tel: BETO }), /está ocupado/);
  assert.equal(await pagar(t.codigo, 4999), "monto");
  assert.equal(await pagar(t.codigo), "pagada");
  assert.equal(await pagar(t.codigo, 5000, "456"), "repetido");
  const final = await turno(t.codigo);
  assert.deepEqual([final.sena_estado, final.sena_pago_id], ["pagada", "123"]);
});

test("seña vencida: libera el horario; si pagó tarde y ya lo tomó otro, se devuelve", async () => {
  const t = await reservar({ servicio: "color" });
  await vencer(t.codigo);
  await reservar({ nombre: "Beto Gil", tel: BETO });
  assert.equal((await turno(t.codigo)).sena_estado, "vencida");
  assert.equal(await pagar(t.codigo), "devolver");
});

test("seña vencida: si pagó tarde y el horario sigue libre, recupera el turno", async () => {
  const t = await reservar({ servicio: "color" });
  await vencer(t.codigo);
  await servidorApp("select completar_turnos_pasados()");
  assert.equal((await turno(t.codigo)).estado, "cancelado");
  assert.equal(await pagar(t.codigo), "pagada");
  assert.equal((await turno(t.codigo)).estado, "confirmado");
});

test("seña pagada: se devuelve si cancela en plazo y queda para el local si no vino", async () => {
  const a = await reservar({ servicio: "color" });
  const b = await reservar({ servicio: "color", con: "marcos", nombre: "Beto Gil", tel: BETO });
  await pagar(a.codigo);
  await pagar(b.codigo, 5000, "456");
  await visitante("select publico_cancelar($1, $2)", [a.codigo, ANA]);
  await dueno("update turnos set estado = 'no_asistio' where codigo = $1", [b.codigo]);
  const { rows } = await servidorApp("select turno_id, pago_id from _senas_a_devolver()");
  assert.deepEqual(rows, [{ turno_id: (await turno(a.codigo)).id, pago_id: "123" }]);
  await servidorApp("select _sena_devuelta($1)", [rows[0].turno_id]);
  assert.equal((await servidorApp("select * from _senas_a_devolver()")).rowCount, 0);
});

test("seña pagada: si toca \"No puedo\" fuera de plazo, queda para el local (docs/PAGOS.md)", async () => {
  const { codigo } = await reservar({ servicio: "color" });
  await pagar(codigo);
  await pool.query("update configuracion set cancelacion_min_horas = 168"); // el plazo ya pasó
  await servidorApp("select _responder_recordatorio($1, $2, 'no_puede')", [(await turno(codigo)).id, ANA]);
  const t = await turno(codigo);
  assert.equal(t.estado, "cancelado");
  assert.equal(t.sena_estado, "pagada");
});

test("seña: no se puede esquivar reservando un servicio sin seña y cambiándolo después", async () => {
  const { codigo } = await reservar({ servicio: "corte" });
  await visitante("select publico_reprogramar($1, $2, 'color', 'lucas', $3, '11:00')", [codigo, ANA, dia]).catch(() => {});
  const t = await turno(codigo);
  assert.ok(t.servicio_id === "corte" || t.sena_estado === "pendiente",
    `quedó en "${t.servicio_id}" con seña ${t.sena_monto} (${t.sena_estado})`);
});

test("reprogramar: un horario con seña vencida se puede tomar, igual que lo muestra la agenda", async () => {
  const vencida = await reservar({ servicio: "color", nombre: "Beto Gil", tel: BETO });
  const { codigo } = await reservar({ hora: "12:00" });
  await vencer(vencida.codigo);
  const agenda = (await visitante("select publico_agenda() as a")).rows[0].a;
  assert.ok(!agenda.ocupado.some((o) => o.desde === "10:00")); // la web lo ofrece libre
  await visitante("select publico_reprogramar($1, $2, 'corte', 'lucas', $3, '10:00')", [codigo, ANA, dia]);
});

// ---------------------------------------------------------------- Permisos

test("visitante: no puede leer ni escribir ninguna tabla", async () => {
  await reservar();
  const { rows: tablas } = await pool.query("select tablename from pg_tables where schemaname = 'public'");
  assert.ok(tablas.length > 10);
  for (const { tablename: tabla } of tablas) {
    for (const q of [`select * from ${tabla}`, `insert into ${tabla} default values`, `delete from ${tabla}`, `truncate ${tabla}`]) {
      await assert.rejects(visitante(q), { code: "42501" }, q);
    }
  }
  await assert.rejects(visitante("update turnos set precio = 0"), { code: "42501" });
});

test("visitante: solo puede ejecutar las funciones públicas de reserva", async () => {
  const { rows } = await pool.query(`select proname from pg_proc
    where pronamespace = 'public'::regnamespace and prorettype <> 'trigger'::regtype
      and has_function_privilege('anon', oid, 'execute') order by 1`);
  assert.deepEqual(rows.map((r) => r.proname), ["publico_agenda", "publico_buscar_por_nombre", "publico_cancelar",
    "publico_consultar", "publico_lista_espera", "publico_reprogramar", "publico_reservar"]);
});

test("visitante: buscar por nombre no muestra teléfono ni código ajenos", async () => {
  const { codigo } = await reservar({ nombre: "Ana Páz" });
  const buscar = async (mios) => (await visitante("select publico_buscar_por_nombre('ana paz', $1) as r", [JSON.stringify(mios)])).rows[0].r;
  const [ajeno] = await buscar([{ codigo, telefono: BETO }]);
  assert.equal(ajeno.editable, false);
  assert.ok(!JSON.stringify(ajeno).includes(codigo) && !JSON.stringify(ajeno).includes(ANA));
  assert.equal((await buscar([{ codigo, telefono: ANA }]))[0].codigo, codigo);
});

test("cuenta sin perfil: entra pero no ve ni cambia nada", async () => {
  await reservar();
  await como("authenticated", SIN_PERFIL, async (q) => {
    for (const tabla of ["turnos", "clientes", "configuracion", "barberos", "perfiles", "gastos"]) {
      assert.equal((await q(`select * from ${tabla}`)).rowCount, 0, tabla);
    }
    assert.equal((await q("update turnos set precio = 0")).rowCount, 0);
  });
  await assert.rejects(como("authenticated", SIN_PERFIL, (q) => q("insert into perfiles (id, nombre, rol) values ($1, 'Intruso', 'admin')", [SIN_PERFIL])), { code: "42501" });
});

test("barbero: solo sus turnos, sin cambiar precios, borrar, ver la plata ni hacerse dueño", async () => {
  await reservar();
  await reservar({ con: "marcos", nombre: "Beto Gil", tel: BETO });
  await dueno("insert into gastos (concepto, monto) values ('Alquiler', 1000)");
  assert.deepEqual((await barbero("select barbero_id from turnos")).rows, [{ barbero_id: "lucas" }]);
  assert.equal((await barbero("update turnos set estado = 'no_asistio' where barbero_id = 'marcos'")).rowCount, 0);
  await assert.rejects(barbero("update turnos set precio = 1"), /Solo el dueño/);
  await assert.rejects(barbero("update turnos set barbero_id = 'marcos', hora_inicio = '12:00', hora_fin = '12:30'"), { code: "42501" });
  assert.equal((await barbero("delete from turnos")).rowCount, 0);
  assert.equal((await barbero("select * from gastos")).rowCount, 0);
  assert.equal((await barbero("update perfiles set rol = 'admin'")).rowCount, 0);
});

test("dueño: ve y edita todo; la auditoría y las ventas no las puede tocar a mano", async () => {
  await reservar();
  await reservar({ con: "marcos", nombre: "Beto Gil", tel: BETO });
  assert.equal((await dueno("select * from turnos")).rowCount, 2);
  assert.equal((await dueno("update turnos set precio = 12000")).rowCount, 2);
  assert.equal((await dueno("update servicios set precio = precio")).rowCount, 2);
  assert.equal((await dueno("update configuracion set bajada = 'Hola'")).rowCount, 1);
  await dueno("insert into gastos (concepto, monto) values ('Luz', 1000)");
  assert.equal((await dueno("delete from turnos where barbero_id = 'marcos'")).rowCount, 1);
  assert.equal((await dueno("select * from auditoria_turnos where accion = 'delete'")).rowCount, 1);
  await assert.rejects(dueno("delete from auditoria_turnos"), { code: "42501" });
  await assert.rejects(dueno("insert into ventas (nombre, cantidad, precio_unit, metodo) values ('Cera', 1, 100, 'efectivo')"), { code: "42501" });
});

test("servidor: la función equipo puede leer barberos y crear el acceso de uno (proyecto nuevo de Supabase)", async () => {
  await servidorApp("select id, nombre from barberos");
  await servidorApp("select rol from perfiles");
  const nuevo = "00000000-0000-0000-0000-000000000004";
  await pool.query("insert into auth.users values ($1)", [nuevo]);
  await servidorApp("insert into perfiles (id, nombre, rol, barbero_id) values ($1, 'Marcos', 'barbero', 'marcos')", [nuevo]);
});
