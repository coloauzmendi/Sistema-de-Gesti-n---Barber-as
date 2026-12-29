# La demo: cómo mostrarla y qué probar

La demo funciona sola, sin base de datos: cada persona que la abre tiene sus propios datos de ejemplo, guardados en su navegador. Lo que haga no lo ve nadie más, y se reinicia desde **Editar → Restaurar demo**.

## Publicarla (una sola vez)

1. Crear una cuenta gratis en [vercel.com](https://vercel.com) (se puede entrar con Google o GitHub).
2. En la terminal, dentro de la carpeta del proyecto:
   ```
   npx vercel login
   npx vercel --prod
   ```
   La primera vez pregunta algunas cosas: Enter en todas. Al final da la dirección pública, tipo `https://hairstyle-barberia.vercel.app`.
3. No cargar las variables `VITE_SUPABASE_*`: sin ellas el sitio queda en modo demo.

Para cada cambio nuevo, se vuelve a correr `npx vercel --prod`.

## Guion para mostrarla (5 minutos, desde el celular)

1. **La web del local.** Abrí la dirección: la entrada con la tijera, servicios, barberos, abonos, productos.
2. **Sacar un turno** como si fueras cliente: servicio, barbero, horario, datos, pago. Mostrá el turno confirmado.
3. **Mis turnos** (menú): buscá con el nombre que usaste y cambiá el horario.
4. **El panel del dueño**: tocá "Ingresar" en el encabezado (en el celular, el ícono de la personita al lado del menú) y entrá como **Dueño del local**. Aparece el turno que acabás de sacar.
5. **Un turno**: tocalo y probá "Toca No puedo": el horario se libera solo. Después "Vino, cobrar" en otro.
6. **El calendario (en la computadora)**: pasá entre Día, Semana y Mes, filtrá por barbero y tocá un hueco verde para dar un turno a esa hora.
7. **Caja**: ingresos, gastos y "Te quedó"; "Cargar gasto" (alquiler), "Elegir fechas" y la lista de movimientos.
8. **Editar**: cambiá un precio y mostrá que en la web cambia al instante. Abonos, Productos y Reseñas tienen su propia entrada en el menú.
9. **Cumpleaños**: en Turnos aparece "Hoy cumple…" con el botón para escribirle. La fecha se pide una sola vez, en la primera reserva.

Entrar como **Barbero** muestra lo que ve un empleado: solo sus turnos y su caja, sin Editar.

## Qué se simula en la demo

| En la demo | En un local real |
| --- | --- |
| Recordatorio de WhatsApp: el turno se marca "Avisado" | El cliente recibe el mensaje 1 hora antes |
| "Voy" / "No puedo": botones de demo dentro del turno | El cliente toca los botones en WhatsApp |
| Pedido de reseña: se marca como enviado | El cliente recibe el link de Google |
| Datos en el navegador de cada uno | Base de datos propia del local (Supabase) |
