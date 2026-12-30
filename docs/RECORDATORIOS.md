# Mensajes automáticos por WhatsApp

Salen solos, sin que nadie del local toque nada:

| Mensaje | A quién | Cuándo | Plantilla |
| --- | --- | --- | --- |
| Recordatorio, con botones "Voy" y "No puedo" | Cliente | 1 hora antes (se elige en Editar) | `recordatorio_turno` |
| Se liberó un horario | Primero de la lista de espera | Hasta 5 min después de una cancelación: del cliente (web o WhatsApp) o del local | `turno_liberado` |
| Pedido de reseña en Google | Cliente | 90 min después del turno, como mucho cada 4 meses | `pedido_resena` |
| Saludo de cumpleaños | Cliente | El día del cumple, desde las 10 | `saludo_cumple` |
| Turno nuevo | Dueño | Apenas alguien reserva por la web | `aviso_turno_nuevo` |
| Resumen de la semana | Dueño | Los lunes desde las 9 | `resumen_semanal` |

Se prenden y apagan desde **Editar → Recordatorios por WhatsApp** y **Editar → Avisos para vos**. En la demo no sale ningún mensaje.

## Lo que tenés que hacer vos (una sola vez)

Son cuentas a tu nombre, con tu documento y tu tarjeta: no las puedo crear yo.

1. **Un número nuevo solo para esto.** Un chip barato sirve. No puede estar usándose en la app de WhatsApp del celular (si lo está, hay que borrar esa cuenta antes). Tiene que poder recibir un SMS o una llamada una vez.
2. **Cuenta de Meta Business:** en business.facebook.com, creá el negocio con tu Facebook. Después, en *Configuración del negocio → Centro de seguridad*, pedí la **verificación del negocio** con tu CUIT o constancia de monotributo. Tarda de 1 a 5 días. Sin verificar se puede mandar a 250 personas por día, alcanza para probar.
3. **La app:** en developers.facebook.com → *Mis apps → Crear app → Empresa*, agregá el producto **WhatsApp** y elegí tu negocio. En *WhatsApp → Configuración de la API*, agregá el número nuevo y verificalo.
4. **Medio de pago:** en *WhatsApp Manager → Configuración → Métodos de pago*, una tarjeta.
5. **Token permanente:** en *Configuración del negocio → Usuarios del sistema*, creá un usuario "Agenda" con rol Administrador, asignale la app y la cuenta de WhatsApp con control total, y tocá **Generar token** con `whatsapp_business_messaging` y `whatsapp_business_management`, sin vencimiento.
6. **Las 6 plantillas** de abajo, en *WhatsApp Manager → Plantillas de mensajes → Crear*. Meta las aprueba en minutos u horas.

Con eso cargás tres datos como secretos de Supabase (comandos más abajo): el **token**, el **Phone number ID** (pantalla de Configuración de la API) y el **App secret** (en la app: *Configuración → Básica*). Nunca van en el código ni en Vercel.

## Cuánto cuesta, y por qué no conviene lo "gratis"

Meta cobra **cada mensaje que sale con plantilla**, según la categoría:

- **Utilidad** (recordatorio, lista de espera, avisos al dueño): unos centavos de dólar cada uno. Si esa persona le escribió al número en las últimas 24 h, es **gratis**.
- **Marketing** (reseña, cumpleaños): un poco más caro.
- **Contestar** cuando el cliente escribe primero: gratis.

Una barbería con 400 turnos por mes gasta, más o menos, lo que sale un corte. Los precios exactos para Argentina están en la página *Pricing* de WhatsApp Business Platform. Lo recomendable: **incluirlo en tu abono** y usar una sola cuenta de Meta tuya para todos los locales, con un número por local.

Lo que usaste en otro proyecto sin pagar seguramente era una de estas dos cosas:

- **Links `wa.me`:** el mensaje se arma solo, pero alguien tiene que tocar "Enviar". La app ya los usa en todos los botones de WhatsApp del panel. Gratis, pero no automático.
- **Una API no oficial** (las que conectan un WhatsApp común escaneando un QR): van contra las reglas de WhatsApp, y el número suele quedar **bloqueado para siempre** cuando manda mensajes automáticos a mucha gente. Para un producto que le vendés a un negocio, no vale el riesgo.

## Las plantillas

Idioma **español (Argentina)**. Copiá el nombre y el texto tal cual; Meta pide un ejemplo para cada `{{n}}`.

**`recordatorio_turno`** · Utilidad · dos botones de respuesta rápida, en este orden: `Voy` y `No puedo`
```
Hola {{1}}! Te esperamos {{2}} en {{3}}, a las {{4}}, para tu {{5}}. ¿Venís?
```
Ejemplo: Tomás · en 1 hora · HairStyle Barbería · 17:30 · corte clásico

**`turno_liberado`** · Utilidad
```
Hola {{1}}! Se liberó un horario el {{2}} a las {{3}} en {{4}}. Si lo querés, reservalo acá: {{5}}
```
Ejemplo: Tomás · jueves 31 · 18:00 · HairStyle Barbería · https://sistemadegestionbarberias.vercel.app

**`pedido_resena`** · Marketing
```
Gracias por venir, {{1}}! Si te gustó cómo te atendimos en {{2}}, nos ayuda un montón que lo cuentes en Google: {{3}}
```
Ejemplo: Tomás · HairStyle Barbería · https://g.page/r/xxxx/review

**`saludo_cumple`** · Marketing
```
¡Feliz cumple, {{1}}! Que lo pases bárbaro. Te esperamos en {{2}} cuando quieras: {{3}}
```
Ejemplo: Tomás · HairStyle Barbería · https://sistemadegestionbarberias.vercel.app

**`aviso_turno_nuevo`** · Utilidad
```
Nuevo turno: {{1}}, {{2}}, el {{3}} a las {{4}}, con {{5}}.
```
Ejemplo: Tomás Pérez · Corte clásico · jue 31/12 · 17:30 · Marcos

**`resumen_semanal`** · Utilidad
```
Semana de {{1}}: facturaste {{2}}, atendiste {{3}} turnos y {{4}} no vinieron. Gastos cargados: {{5}}.
```
Ejemplo: HairStyle Barbería · $ 845.000 · 62 · 3 · $ 120.000

## Los botones del recordatorio

- **Voy:** el turno sigue en pie y al cliente le llega "¡Genial! Te esperamos".
- **No puedo:** el turno se cancela, el horario queda libre y se le avisa al primero de la lista de espera de ese día.

El aviso a la lista de espera sale igual con cualquier cancelación, solo si el horario sigue libre. Si cancelás turnos porque ese día no se atiende, **bloqueá el día primero**: así no se le ofrece a nadie.

La base comprueba que quien toca el botón sea el mismo WhatsApp del turno: nadie puede cancelar turnos ajenos.

## Activarlo

Desde la carpeta del proyecto, en la terminal de VS Code:

```
npx supabase login
npx supabase link --project-ref <id-de-tu-proyecto>
npx supabase functions deploy recordatorios --no-verify-jwt
npx supabase functions deploy whatsapp --no-verify-jwt

npx supabase secrets set WHATSAPP_TOKEN=<token permanente>
npx supabase secrets set WHATSAPP_PHONE_ID=<phone number id>
npx supabase secrets set WHATSAPP_APP_SECRET=<app secret>
npx supabase secrets set WHATSAPP_VERIFY_TOKEN=<una clave al azar>
```

(`CRON_SECRET` y `SITIO_URL` se cargan en [LANZAMIENTO.md](LANZAMIENTO.md), paso 3.)

En Meta, *WhatsApp → Configuración → Webhook*: URL `https://<id-de-tu-proyecto>.supabase.co/functions/v1/whatsapp`, como token de verificación el mismo `WHATSAPP_VERIFY_TOKEN`, y suscribite al campo `messages`.

## Seguridad

- El token de Meta y la clave `service_role` viven solo en el servidor de Supabase. El navegador nunca los ve.
- Las funciones de la base que eligen a quién mandar solo las puede ejecutar `service_role`.
- `whatsapp` rechaza todo llamado sin la firma de Meta (HMAC-SHA256, comparada en tiempo constante).
- `recordatorios` rechaza todo llamado sin la clave del cron y solo manda a números argentinos válidos.
- Cada mensaje se marca como enviado en la misma operación que lo elige: nunca sale dos veces.
- Las respuestas y los registros no incluyen nombres ni teléfonos.

**Sin probar contra Meta todavía.** Cuando lo actives, sacá un turno para dentro de 70 minutos con tu número y revisá que lleguen el aviso de turno nuevo y el recordatorio, y que anden los dos botones.
