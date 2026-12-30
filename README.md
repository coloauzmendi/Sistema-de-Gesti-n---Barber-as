# Agenda de turnos para barberías, peluquerías y centros de estética

Una sola app, pensada primero para el celular:

- **`/` — Web de reservas para clientes.** Sin cuenta: servicio, con quién, horario, nombre y WhatsApp. Atajo al "próximo libre", lista de espera si el día está lleno, comprobante con calendario y mapa, y "Mis turnos" (con nombre y apellido; se cambia o cancela desde el celular con el que se reservó).
- **`/#/equipo` — Panel del local.** Los turnos se cierran solos: cuando termina el horario quedan atendidos y cobrados al precio del servicio (abono, transferencia si la eligió al reservar, o efectivo). Lo único manual es "No vino". Lo hace la función `completar_turnos_pasados()` de la base (cada 5 minutos si está pg_cron) y el panel al abrirse.
- **`/#/equipo` — Panel del local.** Secciones: **Turnos** (con el aviso de los clientes que cumplen años hoy y el saludo listo), **Caja** (ingresos, gastos, formas de pago, ventas de productos, abonos y el gráfico mes a mes del año), **Barberos** (lo que facturó cada uno, atendidos, ticket promedio y propinas; desde ahí se suman y editan), **Clientes** (totales, este mes y nuevos; los que más vienen y más gastan, con los 3 primeros resaltados y el botón para escribirles), **Abonos**, **Productos**, **Reseñas** y **Editar** (servicios, el local, reglas, recordatorios y feriados). En el celular, Turnos, Caja y Clientes van en la barra de abajo y el resto en "Más"; en la computadora o la tablet, en un menú a la izquierda, y Turnos es un calendario de día, semana y mes.
- **`/#/productos`** — los productos a la venta (aparece en el menú si el local carga alguno).

## Lo que la diferencia

| Función | Para qué le sirve al barbero |
| --- | --- |
| **Llenar huecos** | Cada hueco libre del día muestra a quién ofrecérselo (lista de espera y clientes a los que "ya les toca"), con el mensaje de WhatsApp armado. Tiempo muerto convertido en plata. |
| **Recordatorios automáticos** | El cliente recibe un WhatsApp 1 hora antes del turno (o lo que elija el local), sin que nadie lo mande. Ver [docs/RECORDATORIOS.md](docs/RECORDATORIOS.md). |
| **Ahora / siguiente** | Quién está en la silla y cuánto falta, o quién sigue. Si viene atrasado, "Avisar demora" por WhatsApp. |
| **"Voy" / "No puedo"** | El recordatorio trae dos botones. "No puedo" libera el horario y le avisa solo al primero de la lista de espera. |
| **Reseñas en Google** | Después de cobrar, el cliente recibe el link para dejar su reseña. |
| **Caja clara** | Cobro en dos toques. Cuánto se juntó, formas de pago, gastos cargados a mano (alquiler, luz) y cuánto quedó. |
| **Abonos mensuales** | Planes como "2 cortes por mes", con el cobro mensual y el uso en cada visita. |
| **Productos** | Catálogo en la web y venta con stock desde la Caja. |
| **Fidelidad y faltas** | Beneficio cada N visitas, y aviso de clientes que faltaron dos veces o más. |
| **Multi-rubro** | Barbería, peluquería o estética: cambia el vocabulario (barbero, estilista, profesional). |

## Correr en la compu

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # pruebas de la lógica de horarios, validación y CRM
npm run test:db # pruebas de la base (reservas, señas y permisos) en un Postgres local descartable; no hay que instalar nada más
npm run build
```

Sin configurar nada arranca en **modo demo**: los datos viven en el navegador y el login del equipo muestra dos cuentas de prueba (dueño y barbero). En `/#/equipo`, "Restaurar datos de demo" lo deja como nuevo.

## Pasar a producción (Supabase + Vercel)

1. Creá un proyecto en supabase.com. En **SQL Editor** pegá `supabase/schema.sql` completo y ejecutalo (en un proyecto nuevo).
2. En **Authentication → Users** creá tu usuario. Después, en el SQL Editor:
   ```sql
   insert into public.perfiles (id, nombre, rol) values ('<uuid-de-tu-usuario>', 'Tu nombre', 'admin');
   ```
   Para cada barbero: crealo en Ajustes, creale un usuario en Auth y
   `insert into public.perfiles (id, nombre, rol, barbero_id) values ('<uuid>', 'Nombre', 'barbero', '<id-del-barbero>');`
3. En **Authentication → Providers → Email** desactivá "Allow new users to sign up" (nadie de afuera puede crearse una cuenta).
4. Subí el repo a GitHub, importalo en Vercel y cargá las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (ver `.env.example`).

La clave `anon` es pública por diseño: con ella solo se pueden usar las funciones de reserva, que validan todo en el servidor. **Nunca** pongas la `service_role` key en una variable `VITE_*`.

Seguridad en detalle: [docs/SEGURIDAD.md](docs/SEGURIDAD.md).

**Lista completa para salir a vender** (Auth, funciones, cron, WhatsApp, Mercado Pago, legal): [docs/LANZAMIENTO.md](docs/LANZAMIENTO.md). La demo, sin otro proyecto: la misma web con `?demo` en la dirección.

## Estructura

```
src/
  App.jsx                      ruteo: web pública o agenda del equipo
  components/PublicBooking.jsx web de reservas
  components/ui.jsx            hoja inferior, avatar, estados, toast
  components/staff/            turnos, plata, editar, hojas de acción, login
  lib/time.js                  fechas en la zona del negocio
  lib/booking.js               horarios libres, huecos, reglas de cancelación
  lib/crm.js                   ritmo de visitas, a quién ofrecer un hueco, fidelidad
  lib/validate.js              saneamiento, teléfonos, códigos aleatorios
  lib/links.js                 WhatsApp, calendario, CSV seguro
  lib/dataService.js           datos: Supabase o demo local, mismas reglas
  data/seed.js                 datos de la demo
supabase/schema.sql            tablas, RLS, funciones públicas, auditoría
tests/logic.test.js            pruebas de la lógica
tests/db.test.js               pruebas de la base
```
