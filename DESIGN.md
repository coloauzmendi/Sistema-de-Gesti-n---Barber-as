# Sistema de diseño: "comanda de barbería"

## Identidad actual: HairStyle Barbería (2026-12-28)

- **Paleta (única, en `src/index.css` :root):** minimalista. Carbón `#181817` (tinta, secciones oscuras, ticket, pie), grises cálidos y crema `#F5F2EC` de fondo. Un solo color, verde esmeralda `#1F7A57` (≈10 %), para la acción ("Sacar turno", selección) y su versión clara `--glow` `#86D6AA` sobre fondos oscuros. Rojo solo para errores y cancelar.
- **Logo:** sello carbón con filete verde y las iniciales del local en crema (HairStyle → HS), sacadas del nombre en `src/lib/marca.js`. `BrandMark` y `Wordmark` en `src/components/ui.jsx`. Sin nombre todavía (cargando, ingreso) va una tijera, igual a `public/icon.svg`.
- **Portada:** ocupa toda la pantalla (100svh), composición centrada: emblema, "Barbería en …", título en dos líneas que suben desde una máscara, bajada, "Sacar turno" + "Enviar un mensaje" (WhatsApp) y "Próximo libre" abajo. Entradas escalonadas con `.enter`/`.reveal` y `--d` (solo transform y opacity, sin JS, desactivadas con reduced motion). Foto con zoom lento y saturación baja.
- **Nuestros barberos:** retratos en blanco y negro (color al pasar el mouse), nombre y "Reservar". Sin especialidad: todos hacen todo. La foto se carga en Ajustes (solo rutas /img/...).
- **Mis turnos:** botón del encabezado que abre una ventana (no hay sección en la página).
- **Reserva (`BookingWizard.jsx`):** asistente en pantalla completa en el celular: servicio → barbero → día y horario → datos → pago (en el local o transferencia con alias) → turno confirmado con agenda, Google Calendar, WhatsApp y cómo llegar.
- **Fotos:** `public/img/*.webp`, de Unsplash (licencia gratuita), con créditos en el pie. Para usar las del local, reemplazar los archivos manteniendo el nombre (lista en `src/components/site/photos.js`).


Herramienta de trabajo antes que vidriera. Papel cálido, tinta negra, una sola señal roja para "ahora" y verde solo para "libre". Las horas se leen grandes, en tipografía condensada, como en una comanda.

## Tokens (`src/index.css`, `:root`)

| Token | Uso |
| --- | --- |
| `paper` #F3EFE6 | fondo |
| `card` #FFFDF8 | tarjetas, hojas, campos |
| `sunk` #EAE5DA | selección suave, superficies hundidas |
| `ink` #17150F | texto y **acción principal** (botón negro) |
| `ink-2` / `ink-3` | texto secundario / ayudas |
| `line` / `line-2` | bordes / bordes de controles |
| `signal` #B8321D | "ahora", en la silla, códigos, errores y cancelar |
| `free` #186844 | horario libre, huecos, cobrar, confirmado |
| `warn` #855610 | por confirmar, atrasado |
| `pro-*` | color de cada profesional (pine, clay, slate, plum, ochre) |

Nunca un color literal fuera de `:root`; en JSX solo nombres de token de Tailwind.

## Tipografía

- **Archivo Variable** condensada (`font-stretch` 75–85 %): títulos, horas, precios, códigos (clase `.num`, cifras tabulares).
- **Public Sans Variable**: todo lo demás, 16 px mínimo en campos para que iOS no haga zoom.
- Etiquetas en minúscula/oración, sin mayúsculas espaciadas.

## Componentes (`src/index.css` y `src/components/ui.jsx`)

- `.btn` + `-primary` (tinta), `-ghost`, `-free`, `-danger`, `-sm`. Cápsula, 48 px de alto (40 px en `-sm`).
- `.chip` con `aria-pressed` para selecciones.
- `.field` 50 px, borde que pasa a tinta al enfocar; `aria-invalid` lo marca en rojo.
- `Sheet`: hoja inferior en celular, diálogo en escritorio; foco atrapado, Escape cierra.
- `StatusPill`, `Avatar`, `Toast`, `ErrorNote`.

## Reglas

- Pensado para el pulgar: acción principal abajo (barra fija o botón flotante), objetivos táctiles de 44 px o más.
- Una idea por bloque; sin tarjetas dentro de tarjetas, sin emojis, sin degradados.
- Movimiento corto (`transform`/`opacity`), todo con alternativa `prefers-reduced-motion`.
- Foco visible inmediato en todo lo interactivo.
- No inventar reseñas, métricas ni fotos del local: si no hay material real, no se muestra.
