# Seguridad

## Modelo

| Quién | Qué puede hacer | Cómo se hace cumplir |
| --- | --- | --- |
| Público (sin login) | Ver horarios libres, reservar, ver sus próximos turnos con nombre y apellido (sin teléfono ni código); cambiar o cancelar solo desde el celular con el que reservó (guarda código + WhatsApp), anotarse en lista de espera | Rol `anon` sin acceso a ninguna tabla. Solo puede ejecutar las funciones `publico_*` (`security definer`, `search_path` vacío), que validan todo y nunca devuelven datos de otros clientes. |
| Barbero | Ver y operar **sus** turnos, bloquear **sus** horarios, fichas de clientes | Supabase Auth + RLS con `mi_barbero()`. No puede borrar turnos, cambiar precios ni pasarle un turno a otro. Su usuario lo crea el dueño desde Barberos, con la función `equipo`, que comprueba en el servidor que quien la llama sea admin. |
| Dueño | Todo, incluida la auditoría, gastos, abonos y ventas | RLS con `es_admin()`. Las ventas solo se cargan con `vender_producto`, que descuenta el stock en la misma operación. |

## Defensas concretas

- **Sin datos personales en la web pública**: la agenda pública solo recibe franjas ocupadas (profesional, día, desde, hasta).
- **Sin turnos superpuestos**: la tabla de turnos tiene una restricción de exclusión (`turnos_no_solapamiento`) que impide, en la propia base, que un barbero tenga dos turnos activos que se crucen, aunque lleguen dos reservas en el mismo milisegundo. Además, toda reserva, cambio de horario o bloqueo toma un candado del día (`pg_advisory_xact_lock`) antes de validar, así un bloqueo y un turno tampoco se cruzan.
- **Cumpleaños**: solo se guarda día y mes (`MM-DD`, validado en el cliente y con `check` en la tabla), nunca el año. Si el cliente ya tiene uno guardado, el servidor no lo pisa.
- **Validación en el servidor**: horario dentro de la jornada, alineado al intervalo, sin bloqueos ni solapes, con antelación mínima y dentro de los días permitidos; nombre, teléfono y notas con formato y largo máximo (también como `check` en las tablas).
- **Sin doble reserva**: restricción de exclusión GiST, atómica aunque dos personas reserven al mismo tiempo.
- **Límites anti abuso**: intentos por teléfono y globales en reservas, consultas y lista de espera. Las consultas fallidas también cuentan (no lanzan error, para que el intento no se revierta).
- **Códigos de turno** de 6 caracteres con generador criptográfico (~887 millones de combinaciones) y además exigen el WhatsApp correcto.
- **Máximo 3 turnos pendientes** por teléfono.
- **Webhook de WhatsApp**: firma HMAC de Meta verificada en tiempo constante; un "No puedo" solo cancela si el WhatsApp coincide con el del turno.
- **Link de reseñas**: solo `https` y solo dominios de Google (también como `check` en la base).
- **Auditoría** de cada alta, cambio y baja de turnos, con el usuario que lo hizo.
- **Navegador**: Content-Security-Policy estricta (sin scripts ni estilos externos, `frame-ancestors 'none'`), HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` (ver `vercel.json`). Fuentes servidas desde el propio sitio.
- **Frontend**: React escapa todo el texto; no hay `innerHTML`. Enlaces externos con `noopener noreferrer`. CSV con protección contra inyección de fórmulas. La URL de Supabase se acepta solo si es `https://*.supabase.co`.
- **Sesión del equipo**: Supabase Auth con PKCE; se cierra sola tras 12 h sin uso. Si un usuario no tiene perfil, se le cierra la sesión.

## Antes de abrir al público

- [ ] Ejecutar `supabase/schema.sql` en un proyecto nuevo y crear los perfiles.
- [ ] Desactivar el registro abierto en Supabase Auth.
- [ ] Activar MFA para la cuenta del dueño (Supabase Auth → MFA).
- [ ] Contraseñas largas para todo el equipo.
- [ ] Revisar en Supabase → Advisors (Security) que no queden avisos.
- [ ] Opcional: Cloudflare Turnstile en la reserva si aparece spam.

## Pagos, fotos y datos viejos

- **Señas**: el token de Mercado Pago vive solo en la Edge Function `pagos`. Cada aviso se verifica con la firma de Mercado Pago (HMAC, ventana de 10 minutos) y el pago se consulta directamente a Mercado Pago; solo cuenta si está aprobado y el monto alcanza. Pagos repetidos se ignoran; las devoluciones se marcan solo cuando Mercado Pago las confirma. El link de pago solo se pide con código + WhatsApp del turno, y la web solo acepta redirigir a `mercadopago.com`.
- **Fotos**: bucket `fotos` público de solo lectura; solo el dueño sube, únicamente a las carpetas `barberos`, `productos` y `local`, solo WebP de hasta 1 MB (la foto se achica y se convierte en el navegador antes de subir). La base solo acepta URLs de ese bucket o de `/img`.
- **Contraseña olvidada**: el pedido siempre responde lo mismo (no revela qué mails existen) y tiene límite de 3 cada 10 minutos.
- **Datos viejos**: un cron diario borra turnos, clientes y auditoría de más de 2 años, como dice la política de privacidad.
- **Borrado de turnos**: solo el dueño, y queda copia en la auditoría. Un turno con seña pagada no se borra: se cancela, para que la seña se devuelva.

## Pendiente

- Multi-local en una misma base (hoy es un local por proyecto de Supabase, que es el aislamiento más simple y seguro).
