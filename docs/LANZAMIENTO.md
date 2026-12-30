# Antes de salir a vender: lista completa

Todo lo que es código ya está hecho. Esto es lo que se hace en los paneles de Supabase, Meta y Mercado Pago, en orden. Cada paso dice cuánto tarda.

## 1. Base de datos al día (5 min)

1. Supabase → **Database → Extensions**: activá `pg_cron` y `pg_net`.
2. **SQL Editor → New query**: pegá `supabase/schema.sql` **completo** y tocá **Run**. Se puede correr las veces que quieras: no borra nada, solo agrega lo nuevo (señas, avisos, fotos, cierre automático, borrado de datos viejos).
3. Borrá el turno de prueba que hice en tu web:
   ```sql
   delete from public.turnos where cliente_nombre = 'Prueba Claude';
   delete from public.clientes where telefono = '5493415550999';
   ```

## 2. Inicio de sesión del equipo (10 min)

En Supabase → **Authentication**:

1. **Sign In / Providers**: "Allow new users to sign up" **apagado**.
2. **URL Configuration**:
   - Site URL: `https://sistemadegestionbarberias.vercel.app`
   - Redirect URLs: agregá `https://sistemadegestionbarberias.vercel.app/**`
3. **Emails → SMTP Settings**: el correo que trae Supabase solo manda a los mails de tu equipo de Supabase, y pocos por hora. Para que "¿Te olvidaste la contraseña?" le llegue a cualquier dueño, creá una cuenta gratis en **resend.com**, verificá un dominio (o usá el que te dan para probar) y copiá en Supabase los datos de SMTP que te da Resend.
4. **Emails → Templates → Reset password**: cambiá el link del botón por este (así funciona aunque se abra el mail en otro celular):
   ```
   {{ .SiteURL }}/?recuperar=1&token_hash={{ .TokenHash }}&type=recovery
   ```
5. Probá "¿Te olvidaste la contraseña?" con tu mail. Si al poner la nueva da error, en **Sign In / Providers → Email** apagá "Require current password when updating" y probá de nuevo.
6. Opcional, muy recomendado: **MFA** para tu cuenta de dueño.

## 3. Funciones del servidor (15 min)

En la terminal de VS Code, dentro de la carpeta del proyecto:

```
npx supabase login
npx supabase link --project-ref <id-de-tu-proyecto>
npx supabase functions deploy equipo
npx supabase functions deploy recordatorios --no-verify-jwt
npx supabase functions deploy whatsapp --no-verify-jwt
npx supabase functions deploy pagos --no-verify-jwt

npx supabase secrets set SITIO_URL=https://sistemadegestionbarberias.vercel.app
npx supabase secrets set CRON_SECRET=<40 letras y números al azar>
```

El `id-de-tu-proyecto` es lo que va antes de `.supabase.co` en tu Project URL. Para la clave al azar, un generador de contraseñas de 40 caracteres sin símbolos sirve.

`equipo` es la que crea los usuarios de los barberos desde **Barberos → Darle acceso**. Sin ella ese botón no anda.

## 4. El reloj que dispara todo (2 min)

En el **SQL Editor**, reemplazá las tres cosas entre `< >` y corrélo una sola vez:

```sql
select vault.create_secret('https://<id-de-tu-proyecto>.supabase.co/functions/v1', 'funciones_url');
select vault.create_secret('<la misma CRON_SECRET>', 'cron_secret');

-- WhatsApp: recordatorios, reseñas, avisos al dueño, resumen y cumpleaños
select cron.schedule('mensajes-whatsapp', '*/5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'funciones_url') || '/recordatorios',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb);
$$);

-- Mercado Pago: devolver señas de turnos cancelados a tiempo
select cron.schedule('devolver-senas', '*/10 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'funciones_url') || '/pagos',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb);
$$);
```

Los turnos que ya pasaron se cierran solos cada 5 minutos aunque no corras esto (lo programa el `schema.sql`).

## 5. WhatsApp (de 1 a 5 días, por la verificación de Meta)

Seguí [RECORDATORIOS.md](RECORDATORIOS.md). Ahí está qué tenés que crear en Meta, las 6 plantillas para copiar y pegar, y cuánto cuesta.

## 6. Mercado Pago (20 min)

Seguí [PAGOS.md](PAGOS.md): las señas (con la cuenta del local) y tu suscripción mensual para cobrarle a cada local.

## 7. Los datos del local (10 min, desde el panel)

No hay que tocar código: el emblema con las iniciales, el título, el ícono de la pestaña y la vista previa del link salen del nombre que se carga acá. En un local nuevo **no corras** `supabase/datos/hairstyle.sql`: es solo el ejemplo.

- **Editar → El local**: nombre, dirección, horario, el Instagram real y la **foto del local** (si no cargás una, esa sección va sin foto).
- **Editar → Avisos para vos**: tu WhatsApp personal.
- **Reseñas**: el link real de Google (en Google Maps, tu local → **Pedir reseñas** → copiar link). Si todavía no lo tenés, apagá el pedido.
- **Barberos**: teléfonos reales y **fotos propias** con "Subir foto". Las de la demo son de internet.
- **Productos**: fotos propias. Las de la demo muestran marcas que no son tuyas.

## 8. La demo para mostrar

No hace falta otro proyecto en Vercel: abrí **https://sistemadegestionbarberias.vercel.app/?demo**. Con `?demo` en la dirección, la web funciona en modo demo (con datos de ejemplo guardados en el celular de quien la abre) y no toca tu base real. Para entrar al panel de prueba: el muñequito de arriba → "Dueño del local".

Guion para mostrarla: [DEMO.md](DEMO.md).

## 9. Botón "Reservar" en Instagram y Google (5 min por local)

Es lo que más reservas trae, y no lleva código.

**Instagram** (cuenta de empresa o creador):
1. Perfil → **Editar perfil → Botones de acción → Reservar**.
2. Si aparece "Agregar link", pegá la web. Si no, poné la web en **Enlaces** del perfil, primera.
3. En las historias destacadas, una que diga "Turnos" con el sticker de enlace.

**Google** (Perfil de Empresa en Google Maps):
1. Buscá el local en Google estando logueado con la cuenta dueña → **Editar perfil → Contacto**.
2. En **Vínculos de reserva** (o "Agregar vínculo de turnos"), pegá la web.
3. Aparece el botón **Reservar** en Maps y en la búsqueda.

**WhatsApp Business** del local (el del celular): *Herramientas para la empresa → Perfil → Sitio web*, y en el **mensaje de bienvenida**: "Sacá tu turno acá en un minuto: <link>".

## 10. Antes del primer cliente real

- [ ] Hacer un turno de prueba con tu número, de punta a punta: reserva, aviso al dueño, recordatorio, "Voy", y que se cierre solo.
- [ ] Probar una seña con las credenciales de prueba de Mercado Pago, y cancelarla para ver que se devuelva.
- [ ] Supabase → **Advisors → Security**: que no quede ningún aviso rojo.
- [ ] Pasar [LEGAL.md](LEGAL.md) por un abogado.
- [ ] Mandar el link por WhatsApp a alguien y ver que aparezca la foto con "Sacá tu turno" y el nombre del local (los pone solos `middleware.js`, con cualquier dirección). WhatsApp guarda la vista previa un tiempo: si ya habías mandado el link, probá con `/?v=2` al final.
