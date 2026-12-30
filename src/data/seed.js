// Datos de demostración. Solo se usan en modo local (sin Supabase).
import { addDaysISO, todayISO, toHHMM, toMin, weekday } from "../lib/time.js";

export const INITIAL_CONFIG = {
  id: 1,
  rubro: "barberia",
  nombre_negocio: "HairStyle Barbería",
  bajada: "Cortes, barba y afeitado con oficio.",
  direccion: "San Martín 450",
  ciudad: "Carcarañá, Santa Fe",
  telefono_whatsapp: "5493412507458",
  instagram: "hairstyle.barberia",
  alias_pago: "hairstyle.barberia",
  texto_local:
    "Acá no hay apuro. Te sentás, charlamos un rato qué querés y recién ahí agarramos la máquina. Podés traer una foto de referencia, si no, te tiramos un par de ideas según tu pelo y cómo lo peinás todos los días.\n\nHay café, mate y buena música. Y si un día se te complica venir, mandanos un WhatsApp y te lo pasamos para otro día, sin drama.",
  foto_local: "/img/local-frente.webp",
  horario_texto: "Martes a sábado, de 9 a 13 y de 16 a 20:30",
  intervalo_minutos: 30,
  antelacion_min_horas: 1,
  cancelacion_min_horas: 2,
  dias_max_reserva: 30,
  fidelidad_cada: 10,
  recordatorio_auto: true,
  recordatorio_min: 60,
  pagos_online: true,
  sena_minutos: 15,
  whatsapp_dueno: "",
  aviso_turno_nuevo: true,
  resumen_semanal: true,
  cumple_auto: true,
  resena_auto: true,
  link_resenas: "https://g.page/r/hairstyle-barberia/review",
};

const s = (
  id,
  nombre,
  categoria,
  descripcion,
  duracion_min,
  precio,
  orden,
  sena = 0,
) => ({
  id,
  nombre,
  categoria,
  descripcion,
  duracion_min,
  precio,
  orden,
  sena,
  activo: true,
});

export const INITIAL_SERVICES = [
  s(
    "srv-clasico",
    "Corte clásico",
    "Cortes",
    "Tijera o máquina, terminación prolija y lavado.",
    30,
    11000,
    1,
  ),
  s(
    "srv-nino",
    "Corte niño",
    "Cortes",
    "Corte clásico para chicos.",
    30,
    9000,
    2,
  ),
  s(
    "srv-jubilado",
    "Corte jubilado",
    "Cortes",
    "Corte clásico para adultos mayores.",
    30,
    9500,
    3,
  ),
  s(
    "srv-barba",
    "Arreglo y perfilado de barba",
    "Barba",
    "Recorte, perfilado y toalla tibia.",
    30,
    10000,
    4,
  ),
  s(
    "srv-afeitado",
    "Afeitado al ras",
    "Barba",
    "Afeitado al ras con máquina shaver.",
    30,
    9500,
    5,
  ),
  s(
    "srv-combo",
    "Corte y barba",
    "Combos",
    "Corte y arreglo de barba.",
    60,
    18000,
    6,
  ),
  s(
    "srv-combo-cejas",
    "Corte, barba y cejas",
    "Combos",
    "Corte, perfilado de barba y diseño de cejas.",
    60,
    22000,
    7,
  ),
  s(
    "srv-completo",
    "Servicio completo",
    "Combos",
    "Corte, barba, lavado y limpieza facial.",
    90,
    35000,
    8,
    10000,
  ),
  s(
    "srv-mechas",
    "Reflejos o mechas",
    "Color",
    "Reflejos y aclarado personalizado.",
    120,
    30000,
    9,
    10000,
  ),
  s(
    "srv-tintura",
    "Tintura",
    "Color",
    "Coloración completa.",
    90,
    25000,
    10,
    8000,
  ),
];

const week = (manana, tarde, off = []) =>
  Object.fromEntries(
    [0, 1, 2, 3, 4, 5, 6].map((d) => [
      d,
      d === 0 || off.includes(d)
        ? { activo: false, manana: null, tarde: null }
        : { activo: true, manana: d === 1 ? null : manana, tarde },
    ]),
  );

export const INITIAL_BARBERS = [
  {
    id: "brb-marcos",
    nombre: "Marcos Ferreyra",
    iniciales: "MF",
    especialidad: "",
    foto: "/img/barbero-marcos.webp",
    telefono: "5493415550101",
    color: "plum",
    activo: true,
    orden: 1,
    comision_pct: 50,
    horarios: week(["09:00", "13:00"], ["16:00", "20:30"]),
  },
  {
    id: "brb-lucas",
    nombre: "Lucas Benítez",
    iniciales: "LB",
    especialidad: "",
    foto: "/img/barbero-lucas.webp",
    telefono: "5493415550102",
    color: "clay",
    activo: true,
    orden: 2,
    comision_pct: 50,
    horarios: week(["09:00", "13:00"], ["16:00", "20:30"], [1]),
  },
  {
    id: "brb-nico",
    nombre: "Nicolás Pereyra",
    iniciales: "NP",
    especialidad: "",
    foto: "/img/barbero-nicolas.webp",
    telefono: "5493415550103",
    color: "slate",
    activo: true,
    orden: 3,
    comision_pct: 45,
    horarios: week(["09:30", "13:00"], ["16:00", "20:30"]),
  },
];

// Cuentas de prueba: SOLO existen en modo demo local. Con Supabase se usa Supabase Auth.
export const DEMO_STAFF = [
  {
    id: "usr-admin",
    nombre: "Martín Gómez",
    email: "dueno@demo.local",
    clave: "demo-dueno",
    rol: "admin",
    barbero_id: null,
  },
  {
    id: "usr-marcos",
    nombre: "Marcos Ferreyra",
    email: "marcos@demo.local",
    clave: "demo-barbero",
    rol: "barbero",
    barbero_id: "brb-marcos",
  },
];

const CLIENTS = [
  ["Tomás Ríos", "5493415550201", "brb-marcos", "srv-clasico", 21],
  ["Ezequiel Luna", "5493415550202", "brb-lucas", "srv-clasico", 28],
  ["Agustín Sosa", "5493415550203", "brb-nico", "srv-combo", 14],
  ["Mateo Díaz", "5493415550204", "brb-marcos", "srv-combo", 21],
  ["Franco Herrera", "5493415550205", "brb-lucas", "srv-barba", 14],
  ["Juan Pérez", "5493415550206", "brb-marcos", "srv-clasico", 30],
  ["Ramiro Torres", "5493415550207", "brb-marcos", "srv-combo", 20],
  ["Santiago Vega", "5493415550208", "brb-lucas", "srv-clasico", 25],
  ["Luciano Acosta", "5493415550209", "brb-nico", "srv-barba", 15],
  ["Ignacio Paz", "5493415550210", "brb-marcos", "srv-clasico", 35],
  ["Federico Molina", "5493415550211", "brb-lucas", "srv-nino", 30],
  ["Bruno Castro", "5493415550212", "brb-nico", "srv-afeitado", 21],
];

export function buildSeedState(now = new Date()) {
  const hoy = todayISO(now);
  const srv = Object.fromEntries(INITIAL_SERVICES.map((x) => [x.id, x]));
  const barbers = Object.fromEntries(INITIAL_BARBERS.map((x) => [x.id, x]));
  const bookings = [];
  let n = 0;
  const add = (cli, fecha, hora, estado, extra = {}) => {
    const [nombre, tel, brb, sid] = cli;
    const sv = srv[extra.servicio_id || sid];
    n += 1;
    bookings.push({
      id: `trn-seed-${n}`,
      codigo: `DEMO${String(n).padStart(2, "0")}`,
      cliente_nombre: nombre,
      cliente_telefono: tel,
      barbero_id: extra.barbero_id || brb,
      servicio_id: sv.id,
      servicio_nombre: sv.nombre,
      fecha,
      hora_inicio: hora,
      hora_fin: toHHMM(toMin(hora) + sv.duracion_min),
      duracion_min: sv.duracion_min,
      precio: sv.precio,
      estado,
      notas: extra.notas || "",
      origen: extra.origen || "web",
      cobrado: estado === "completado" ? sv.precio : null,
      propina: estado === "completado" ? extra.propina || 0 : 0,
      pago_metodo: estado === "completado" ? extra.pago || "efectivo" : null,
      recordado_en: null,
      creado_en: now.toISOString(),
    });
  };

  // Historial: cada cliente vino con su ritmo habitual. Algunos dejaron de venir.
  const DEJARON_DE_VENIR = new Set([1, 3, 4]); // Ezequiel, Mateo y Franco: aparecen como "les toca volver" al llenar un hueco
  CLIENTS.forEach((cli, i) => {
    const ritmo = cli[4];
    const stopped = DEJARON_DE_VENIR.has(i) ? ritmo * 2 + 3 : 2 + (i % 5);
    for (let k = 0; k < 4; k += 1) {
      let fecha = addDaysISO(hoy, -(stopped + k * ritmo));
      // domingo y lunes cerrado para algunos: se corre al sábado anterior
      while ([0, 1].includes(weekday(fecha))) fecha = addDaysISO(fecha, -1);
      add(
        cli,
        fecha,
        ["10:00", "11:00", "17:00", "18:30"][(i + k) % 4],
        "completado",
        {
          pago: ["efectivo", "transferencia"][k % 2],
          propina: k % 3 === 0 ? 1000 : 0,
        },
      );
    }
  });

  // Un año de movimiento diario (martes a sábado) para que Caja tenga números de muestra mes a mes
  const WALK_IN = [
    "Diego Romero",
    "Nahuel Benítez",
    "Lautaro Gil",
    "Joaquín Medina",
    "Thiago Ruiz",
    "Facundo Ortiz",
    "Gonzalo Ibarra",
    "Valentín Rojas",
  ];
  const SVC = [
    "srv-clasico",
    "srv-combo",
    "srv-barba",
    "srv-clasico",
    "srv-afeitado",
    "srv-combo",
  ];
  const PAGOS = [
    "efectivo",
    "transferencia",
    "transferencia",
    "tarjeta",
    "efectivo",
  ];
  const BRB = ["brb-marcos", "brb-lucas", "brb-nico"];
  for (let d = 1; d <= 365; d += 1) {
    const fecha = addDaysISO(hoy, -d);
    if ([0, 1].includes(weekday(fecha))) continue;
    const mesN = Number(fecha.slice(5, 7));
    // entre 2 y 6 turnos extra por día; diciembre y los meses de calor se mueven más
    const per =
      2 +
      ((d * 7) % 4) +
      ([11, 12, 1].includes(mesN) ? 1 : 0) -
      ([6, 7].includes(mesN) && d % 2 ? 1 : 0);
    for (let j = 0; j < per; j += 1) {
      const k = d * 5 + j;
      const cli = [
        WALK_IN[k % WALK_IN.length],
        `54934155503${String(k % WALK_IN.length).padStart(2, "0")}`,
        BRB[j % 3],
        SVC[k % SVC.length],
      ];
      const hora =
        ["09:00", "12:00", "16:00", "19:30"][Math.floor(j / 3) + (d % 2) * 2] ||
        "12:00";
      const estado = k % 23 === 0 ? "no_asistio" : "completado";
      add(cli, fecha, hora, estado, {
        pago: PAGOS[k % PAGOS.length],
        propina: k % 4 === 0 ? 1000 : 0,
        origen: j % 2 ? "mostrador" : "web",
      });
    }
  }

  // Hoy y próximos días
  const c = (i) => CLIENTS[i];
  add(c(5), hoy, "09:30", "completado", { pago: "transferencia" });
  add(c(6), hoy, "16:00", "confirmado", { notas: "Fade bajo, 3 arriba." });
  add(c(7), hoy, "17:30", "confirmado", {
    barbero_id: "brb-marcos",
    origen: "mostrador",
  });
  add(c(8), hoy, "19:00", "confirmado", {
    barbero_id: "brb-marcos",
    origen: "whatsapp",
  });
  add(c(9), hoy, "18:00", "confirmado", { barbero_id: "brb-lucas" });
  // Respondió "Voy" al recordatorio
  Object.assign(bookings[bookings.length - 1], {
    recordado_en: now.toISOString(),
    respuesta_cliente: "voy",
  });
  add(c(10), addDaysISO(hoy, 1), "17:30", "confirmado", {
    barbero_id: "brb-marcos",
  });
  add(c(11), addDaysISO(hoy, 1), "18:30", "confirmado", {
    barbero_id: "brb-marcos",
  });
  add(c(0), addDaysISO(hoy, 1), "10:00", "confirmado", {
    barbero_id: "brb-lucas",
  });
  add(c(2), addDaysISO(hoy, 2), "16:30", "confirmado");

  const fichas = {
    5493415550207: {
      notas: "Fade bajo con 0.5, tijera arriba. Le gusta charlar de fútbol.",
      actualizado_en: now.toISOString(),
    },
    5493415550201: {
      notas: "Máquina 2 a los costados, raya al costado izquierdo.",
      actualizado_en: now.toISOString(),
      cumple: "03-14",
    },
    // Cumpleaños de muestra: uno cumple hoy, para ver el aviso en Turnos
    5493415550203: {
      notas: "",
      actualizado_en: now.toISOString(),
      cumple: hoy.slice(5),
    },
    5493415550204: {
      notas: "",
      actualizado_en: now.toISOString(),
      cumple: "08-02",
    },
  };

  const mes = hoy.slice(0, 7);
  const productos = [
    {
      id: "prd-pomada",
      nombre: "Pomada mate",
      descripcion: "Fijación fuerte, sin brillo. Se lava fácil.",
      precio: 9500,
      foto: "/img/prod-pomada.webp",
      stock: 12,
      activo: true,
    },
    {
      id: "prd-spray",
      nombre: "Spray de sal",
      descripcion: "Textura y volumen para peinados despeinados.",
      precio: 8500,
      foto: "/img/prod-spray.webp",
      stock: 7,
      activo: true,
    },
    {
      id: "prd-aceite",
      nombre: "Aceite para barba",
      descripcion: "Suaviza la barba y saca la picazón.",
      precio: 7800,
      foto: "/img/prod-aceite.webp",
      stock: 0,
      activo: true,
    },
    {
      id: "prd-shampoo",
      nombre: "Shampoo y acondicionador",
      descripcion: "Para lavado diario, los dos juntos.",
      precio: 14000,
      foto: "/img/prod-shampoo.webp",
      stock: 5,
      activo: true,
    },
    {
      id: "prd-brillantina",
      nombre: "Pomada con brillo",
      descripcion: "Peinados clásicos que duran todo el día.",
      precio: 9500,
      foto: "/img/prod-brillantina.webp",
      stock: 9,
      activo: true,
    },
    {
      id: "prd-balsamo",
      nombre: "Bálsamo para barba",
      descripcion: "Ordena los pelos sueltos y humecta la piel.",
      precio: 8900,
      foto: "/img/prod-balsamo.webp",
      stock: 6,
      activo: true,
    },
    {
      id: "prd-tonico",
      nombre: "Tónico capilar",
      descripcion: "Unas gotas por día para el cuero cabelludo.",
      precio: 11500,
      foto: "/img/prod-tonico.webp",
      stock: 4,
      activo: true,
    },
    {
      id: "prd-aftershave",
      nombre: "Loción after shave",
      descripcion: "Calma la piel después de afeitar. No arde.",
      precio: 8200,
      foto: "/img/prod-aftershave.webp",
      stock: 8,
      activo: true,
    },
    {
      id: "prd-crema",
      nombre: "Crema de afeitar",
      descripcion: "Mucha espuma con poca cantidad.",
      precio: 7500,
      foto: "/img/prod-crema.webp",
      stock: 10,
      activo: true,
    },
    {
      id: "prd-brocha",
      nombre: "Brocha de afeitar",
      descripcion: "Cerdas suaves, arma la espuma en segundos.",
      precio: 12000,
      foto: "/img/prod-brocha.webp",
      stock: 3,
      activo: true,
    },
    {
      id: "prd-peine",
      nombre: "Peine de madera",
      descripcion: "Para barba y pelo. No genera frizz.",
      precio: 5500,
      foto: "/img/prod-peine.webp",
      stock: 15,
      activo: true,
    },
    {
      id: "prd-perfume",
      nombre: "Perfume de la casa",
      descripcion: "Fresco y amaderado, 100 ml.",
      precio: 24000,
      foto: "/img/prod-perfume.webp",
      stock: 2,
      activo: true,
    },
  ];
  const planes = [
    {
      id: "pln-basico",
      nombre: "Abono corte",
      descripcion: "Dos cortes por mes con el barbero que quieras.",
      precio: 19000,
      cortes_mes: 2,
      activo: true,
    },
    {
      id: "pln-full",
      nombre: "Abono corte y barba",
      descripcion: "Dos cortes con barba por mes, y prioridad para reservar.",
      precio: 32000,
      cortes_mes: 2,
      activo: true,
    },
  ];
  const abonados = [
    {
      id: "abn-1",
      nombre: "Tomás Ríos",
      telefono: "5493415550201",
      plan_id: "pln-basico",
      desde: addDaysISO(hoy, -70),
      activo: true,
    },
    {
      id: "abn-2",
      nombre: "Agustín Sosa",
      telefono: "5493415550203",
      plan_id: "pln-full",
      desde: addDaysISO(hoy, -40),
      activo: true,
    },
    {
      id: "abn-3",
      nombre: "Bruno Castro",
      telefono: "5493415550212",
      plan_id: "pln-basico",
      desde: addDaysISO(hoy, -10),
      activo: true,
    },
  ];
  const pagos_abono = [
    {
      id: "pab-1",
      abonado_id: "abn-1",
      mes,
      monto: 19000,
      metodo: "transferencia",
      fecha: `${mes}-03`,
    },
    {
      id: "pab-2",
      abonado_id: "abn-2",
      mes,
      monto: 32000,
      metodo: "efectivo",
      fecha: `${mes}-05`,
    },
  ].filter((x) => x.fecha <= hoy);
  const gastos = [
    { id: "gst-1", concepto: "Alquiler", monto: 450000, fecha: `${mes}-01` },
    { id: "gst-2", concepto: "Luz", monto: 62000, fecha: `${mes}-10` },
    { id: "gst-3", concepto: "Productos", monto: 85000, fecha: `${mes}-12` },
  ].filter((x) => x.fecha <= hoy);
  const ventas = [
    {
      id: "vta-1",
      producto_id: "prd-pomada",
      nombre: "Pomada mate",
      cantidad: 2,
      precio_unit: 9500,
      metodo: "efectivo",
      fecha: addDaysISO(hoy, -2),
    },
    {
      id: "vta-2",
      producto_id: "prd-spray",
      nombre: "Spray de sal",
      cantidad: 1,
      precio_unit: 8500,
      metodo: "transferencia",
      fecha: addDaysISO(hoy, -4),
    },
  ];
  // Ventas de muestra de todo el año: unas pocas por semana
  for (let d = 6; d <= 365; d += 3) {
    const p = productos[(d * 5) % productos.length];
    ventas.push({
      id: `vta-h${d}`,
      producto_id: p.id,
      nombre: p.nombre,
      cantidad: 1 + (d % 2),
      precio_unit: p.precio,
      metodo: ["efectivo", "transferencia", "tarjeta"][d % 3],
      fecha: addDaysISO(hoy, -d),
    });
  }
  return {
    productos,
    planes,
    abonados,
    pagos_abono,
    gastos,
    ventas,
    config: INITIAL_CONFIG,
    services: INITIAL_SERVICES,
    barbers: Object.values(barbers),
    bookings,
    blocks: [
      {
        id: "blk-seed-1",
        barbero_id: "brb-nico",
        fecha: addDaysISO(hoy, 3),
        hora_inicio: "09:30",
        hora_fin: "13:00",
        motivo: "Trámite personal",
      },
    ],
    fichas,
    waitlist: [],
  };
}
