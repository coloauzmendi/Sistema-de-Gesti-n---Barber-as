# Lo legal (Argentina)

> **Borradores.** Están escritos para la ley argentina, pero no los revisó un abogado. Antes de cobrarle al primer local, pagá una consulta para que los revise, y pasale este archivo y las páginas de la web.

## Qué ya está en la web

- **Términos y condiciones** (`/#/terminos`) y **Política de privacidad** (`/#/privacidad`), con el nombre, la dirección y el WhatsApp de cada local, sacados de Editar. Están linkeadas en el pie de la web y en el paso de datos al reservar ("Al reservar aceptás…").
- La privacidad cubre: qué datos se piden y para qué (nombre, WhatsApp, cumpleaños sin el año), con quién se comparten (Vercel, Supabase, Meta, Mercado Pago), cuánto se guardan (se borran solos después de 2 años sin turnos), cómo pedir verlos, corregirlos o borrarlos, y el aviso de la AAIP que exige la Ley 25.326.
- Las señas: cuándo se devuelven y cuándo no.

## Quién es quién

- **El local** es el *responsable* de los datos de sus clientes: los junta para sus turnos.
- **Vos** sos el *encargado del tratamiento*: les das el sistema y guardás los datos en su nombre. No los podés usar para otra cosa ni vendérselos a nadie. Eso queda escrito en el contrato de abajo.

## Inscribir la base de datos en la AAIP

La Ley 25.326 pide que el responsable (cada local) inscriba su base de clientes en el Registro Nacional de Bases de Datos. Es gratis y online:

1. Con el CUIT y la clave fiscal del dueño, entrar a **Trámites a Distancia (TAD)** y buscar "Inscripción de bases de datos" (Agencia de Acceso a la Información Pública).
2. Datos para cargar:
   - Nombre de la base: "Clientes y turnos".
   - Finalidad: gestión de turnos, recordatorios y comunicación con clientes.
   - Datos: nombre y apellido, teléfono, día y mes de cumpleaños, historial de turnos y pagos. **Sin datos sensibles.**
   - Dónde se guarda: servicio en la nube (Supabase), con acceso solo del local.
   - Encargado del tratamiento: tu nombre o tu empresa.
3. Guardar la constancia.

Ofrecé hacerlo vos por el local: es un plus de venta. Conviene que vos también inscribas tu base de clientes (los locales).

## Las otras cosas a tener en cuenta

- **Facturar:** con monotributo podés hacerle factura C a cada local por el abono.
- **Mensajes de marketing:** el pedido de reseña y el saludo de cumpleaños se pueden apagar desde Editar. Si un cliente pide que no le escriban más, hay que respetarlo.
- **Botón de arrepentimiento** (Res. 424/2020): es para ventas online a consumidores. Preguntale al abogado si aplica a las señas: la web ya devuelve la seña sola si se cancela a tiempo.
- **Fotos:** las de la demo son de bancos de imágenes gratuitos (Unsplash), que no exigen créditos. Cada local tiene que poner fotos propias, de su local, sus barberos y sus productos.

---

## Contrato de servicio (modelo)

**CONTRATO DE PRESTACIÓN DEL SERVICIO DE AGENDA ONLINE**

Entre **[TU NOMBRE O RAZÓN SOCIAL]**, CUIT [ ], con domicilio en [ ] (en adelante, "el Proveedor"), y **[NOMBRE DEL LOCAL]**, de [NOMBRE DEL DUEÑO], CUIT [ ], con domicilio en [ ] (en adelante, "el Cliente"), acuerdan:

**1. Servicio.** El Proveedor da al Cliente una web para que sus clientes saquen turnos y una agenda para administrarlos (turnos, caja, barberos, clientes, abonos, productos y mensajes automáticos), en la dirección [ ].

**2. Precio.** $[ ] por mes, por local, sin importar la cantidad de barberos, cobrado por suscripción de Mercado Pago. El precio se puede actualizar avisando con 30 días de anticipación. Los mensajes de WhatsApp [están incluidos hasta [ ] por mes / se cobran aparte según el precio de Meta].

**3. Plazo.** Mes a mes. Cualquiera de las partes lo puede terminar avisando con 15 días de anticipación. Si el Cliente deja de pagar, el Proveedor puede suspender el servicio a los 10 días del vencimiento.

**4. Datos personales.** El Cliente es el responsable de los datos de sus clientes, en los términos de la Ley 25.326. El Proveedor actúa como encargado del tratamiento y se compromete a:
a) usarlos solo para dar este servicio;
b) no venderlos, cederlos ni usarlos para otra cosa;
c) guardarlos con medidas de seguridad adecuadas (acceso con usuario y contraseña, cifrado en tránsito, copias de seguridad del proveedor de la nube);
d) avisar al Cliente dentro de las 72 horas si se entera de un acceso indebido;
e) al terminar el contrato, entregarle al Cliente una copia de sus datos si la pide dentro de los 30 días, y después borrarlos.

**5. Pagos de los clientes.** Las señas se cobran en la cuenta de Mercado Pago del Cliente. El Proveedor nunca recibe ni administra esa plata.

**6. Disponibilidad.** El Proveedor hace lo razonable para que el servicio funcione siempre, pero depende de terceros (Vercel, Supabase, Meta, Mercado Pago). No responde por cortes de esos servicios ni por turnos perdidos por causas ajenas.

**7. Contenido.** El Cliente es responsable de los precios, textos y fotos que carga, y de tener derecho a usarlos.

**8. Jurisdicción.** Para cualquier diferencia, las partes se someten a los tribunales ordinarios de [CIUDAD].

En [CIUDAD], a los [ ] días de [ ] de [ ].

Firma Proveedor ____________________  Firma Cliente ____________________
