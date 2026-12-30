# Pagos con Mercado Pago

Dos cosas distintas:

1. **Señas de los clientes del local** (ya programado): el cliente paga una seña al reservar los servicios largos. La plata va directo a la cuenta de Mercado Pago **del local**.
2. **Tu cobro a cada local** (no lleva código): una suscripción mensual de Mercado Pago, a **tu** cuenta.

## 1. Señas

### Cómo funciona

- En **Editar → Cobrar señas** se prende y se elige cuánto tiempo hay para pagar (15 min por defecto).
- En cada servicio, **Seña online** dice cuánto. En 0 no pide seña.
- Al reservar ese servicio, el último paso dice "Pagar seña de $X" y lleva a Mercado Pago. El horario queda tomado mientras paga.
- **Si paga:** el turno queda confirmado y en la ficha del turno dice "Seña pagada con Mercado Pago". La Caja cobra solo el resto.
- **Si no paga a tiempo:** el horario se libera solo.
- **Si cancela a tiempo** (con la anticipación de "Reglas para reservar"): la seña se le devuelve sola por Mercado Pago.
- **Si no viene, o cancela tarde:** la seña queda para el local. Si marcás "No vino", figura sola en la Caja y en el resumen semanal.
- **Si quiere pasar a un servicio que pide más seña:** no se puede desde un turno ya sacado. Tiene que cancelarlo y reservar el otro, pagando su seña.
- Con una seña pagada, el dueño no puede "Borrar" el turno, solo "Cancelarlo", así la seña se devuelve y no se pierde la plata de nadie.

Mercado Pago cobra su comisión de siempre por cada pago (la ves en tu cuenta, en *Costos*). No se aceptan Rapipago ni Pago Fácil: tardan días y la seña vence en minutos.

### Lo que hace el local (una vez)

1. Entrar a mercadopago.com.ar/developers con la cuenta del local → **Tus integraciones → Crear aplicación** (tipo *Pagos online → CheckoutPro*).
2. En la aplicación, **Credenciales de producción**: copiar el **Access Token** (empieza con `APP_USR-`).
3. En **Webhooks → Configurar notificaciones**, modo productivo:
   - URL: `https://<id-de-tu-proyecto>.supabase.co/functions/v1/pagos?webhook=1`
   - Evento: **Pagos**.
   - Guardar y copiar la **clave secreta** que aparece.

### Lo que hacés vos

```
npx supabase functions deploy pagos --no-verify-jwt
npx supabase secrets set MP_ACCESS_TOKEN=<access token de producción del local>
npx supabase secrets set MP_WEBHOOK_SECRET=<clave secreta del webhook>
```

(`SITIO_URL` y `CRON_SECRET` ya los cargaste en [LANZAMIENTO.md](LANZAMIENTO.md); el cron de devoluciones está en el paso 4.)

Para probar sin plata real: hacé lo mismo con las credenciales **de prueba** y una tarjeta de prueba de Mercado Pago, y después cambiá a las de producción.

### Seguridad

- El Access Token vive solo en Supabase. El navegador nunca lo ve.
- La web nunca dice cuánto se pagó: cada aviso de Mercado Pago se verifica con su firma, y después se le pregunta el pago directamente a Mercado Pago. Solo se acepta si está aprobado y el monto alcanza.
- Un pago repetido no se cuenta dos veces. Una devolución solo se marca hecha cuando Mercado Pago la confirma, y nunca se devuelve dos veces.
- Solo se puede pedir el link de pago con el código del turno y el WhatsApp con el que se reservó.

## 2. Tu cobro a los locales

No hace falta programar nada: lo hace Mercado Pago.

1. En tu cuenta: **Tu negocio → Suscripciones** (o mercadopago.com.ar/subscription-plans) → **Crear plan**.
2. Nombre: "Agenda HairStyle, abono mensual". Frecuencia: mensual. Precio: el que elijas, fijo por local, sin cobrar por barbero.
3. Opcional: 1 mes de prueba gratis.
4. Mercado Pago te da un **link**. Se lo mandás al dueño: entra, pone su tarjeta, y se le cobra solo todos los meses. Lo podés pausar o cancelar desde tu cuenta.

Si un local deja de pagar, lo ves en la lista de suscriptores. Para cortarle el servicio, pausás su proyecto en Supabase.
