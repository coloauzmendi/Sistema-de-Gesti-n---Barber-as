# Mensajes automáticos por WhatsApp

Tres mensajes salen solos: el **recordatorio** antes del turno (con botones "Voy" y "No puedo"), el aviso a la **lista de espera** cuando alguien libera su horario y el **pedido de reseña en Google** después de cobrar.

## Recordatorios

Cada cliente que reservó con su WhatsApp recibe un mensaje antes del turno (por defecto, 1 hora antes). Nadie del local tiene que mandarlo. Se prende, se apaga y se elige cuánto antes desde **Editar → Recordatorios por WhatsApp**.

En la demo el envío es simulado: el turno se marca como "Avisado" en la agenda, pero no sale ningún mensaje. Los pedidos de reseña también se simulan; las respuestas "Voy"/"No puedo" no (en la demo hay un turno de ejemplo que ya dice "Viene").

## Cómo funciona

1. Cada 5 minutos, un cron de la base de datos llama a la función `recordatorios` (`supabase/functions/recordatorios`).
2. La función le pide a la base los turnos que empiezan dentro del tiempo elegido y todavía no fueron avisados. La base los marca como avisados en la misma operación, así un mensaje nunca sale dos veces.
3. Les manda a cada cliente la plantilla aprobada por WhatsApp Business. Si WhatsApp rechaza un envío, el turno vuelve a quedar sin avisar y se reintenta en la próxima pasada.

No se avisa a quien reservó cuando ya faltaba menos que ese tiempo, ni a los turnos cancelados o sin WhatsApp.

## Qué hace falta

- Una cuenta de **WhatsApp Business Platform (Cloud API)** de Meta, con un número propio del local. No puede ser el mismo número que se usa en la app común de WhatsApp Business del celular, salvo que se migre.
- Una **plantilla de mensaje aprobada** por Meta, categoría *Utilidad*. Meta cobra por cada conversación de utilidad iniciada; el precio para Argentina está en la página de precios de WhatsApp Business.

### La plantilla

Nombre: `recordatorio_turno`, idioma: español (Argentina) `es_AR`, categoría: Utilidad. Texto:

```
Hola {{1}}! Te esperamos {{2}} en {{3}}, a las {{4}}, para tu {{5}}. ¿Venís?
```

Variables, en orden: nombre del cliente, "en 1 hora", nombre del local, hora del turno y servicio. Agregale **dos botones de respuesta rápida**, en este orden: `Voy` y `No puedo`.

### Las otras dos plantillas

`turno_liberado` (Utilidad, es_AR), para el primero de la lista de espera de ese día:

```
Hola {{1}}! Se liberó un horario el {{2}} a las {{3}} en {{4}}. Si lo querés, reservalo acá: {{5}}
```

`pedido_resena` (Marketing, es_AR), 90 minutos después de cobrar, como mucho una vez cada 4 meses por cliente:

```
Gracias por venir, {{1}}! Si te gustó cómo te atendimos en {{2}}, nos ayuda un montón que lo cuentes en Google: {{3}}
```

## Qué pasa con cada botón

- **Voy:** el turno queda confirmado y en la agenda aparece "Viene". Al cliente le llega "¡Genial! Te esperamos".
- **No puedo:** el turno se cancela, el horario queda libre y se le avisa al primero de la lista de espera de ese día con `turno_liberado`.

La base comprueba que quien toca el botón sea el mismo WhatsApp del turno, así nadie puede cancelar turnos ajenos.

## Pasos para activarlo

1. Ejecutá `supabase/schema.sql` actualizado (agrega los campos y las funciones internas).
2. Publicá las dos funciones:
   ```
   supabase functions deploy recordatorios --no-verify-jwt
   supabase functions deploy whatsapp --no-verify-jwt
   ```
   Van sin JWT porque las llaman el cron y Meta, no un usuario: `recordatorios` la protege la clave `CRON_SECRET` y `whatsapp` la firma de Meta.
3. Cargá los secretos (nunca en el `.env` del sitio ni en variables `VITE_`):
   ```
   supabase secrets set CRON_SECRET=<clave al azar de 40 caracteres o más>
   supabase secrets set WHATSAPP_TOKEN=<token permanente de Meta>
   supabase secrets set WHATSAPP_PHONE_ID=<id del número>
   supabase secrets set WHATSAPP_APP_SECRET=<clave secreta de la app de Meta>
   supabase secrets set WHATSAPP_VERIFY_TOKEN=<otra clave al azar>
   supabase secrets set SITIO_URL=https://<tu-web>
   ```
4. En Meta (WhatsApp → Configuración → Webhook) poné como URL `https://<tu-proyecto>.supabase.co/functions/v1/whatsapp`, como token de verificación el mismo `WHATSAPP_VERIFY_TOKEN`, y suscribite al campo `messages`.
5. En el SQL Editor, guardá los datos del cron en el Vault y programalo. Activá antes las extensiones `pg_cron` y `pg_net` en Database → Extensions.
   ```sql
   select vault.create_secret('https://<tu-proyecto>.supabase.co/functions/v1/recordatorios', 'recordatorios_url');
   select vault.create_secret('<la misma CRON_SECRET>', 'cron_secret');

   select cron.schedule('recordatorios-whatsapp', '*/5 * * * *', $$
     select net.http_post(
       url := (select decrypted_secret from vault.decrypted_secrets where name = 'recordatorios_url'),
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
       ),
       body := '{}'::jsonb
     );
   $$);
   ```

## Seguridad

- El token de Meta y la clave `service_role` viven solo en el servidor de Supabase. El navegador nunca los ve.
- Las dos funciones de la base que marcan y desmarcan los avisos solo las puede ejecutar `service_role`. Ni el público ni el equipo pueden llamarlas.
- `whatsapp` rechaza todo llamado que no tenga la firma de Meta (HMAC-SHA256 con la clave secreta de la app, comparada en tiempo constante), y solo acepta botones con el formato esperado.
- `recordatorios` rechaza cualquier llamado sin la clave del cron, comparándola en tiempo constante, y solo manda a números argentinos válidos.
- La respuesta y los registros no incluyen nombres ni teléfonos de clientes.

**No probado todavía:** esto no se ejecutó contra un Supabase ni una cuenta de Meta reales. Al activarlo, conviene hacer una reserva de prueba para dentro de 70 minutos con tu propio número, revisar que llegue y tocar los dos botones.
