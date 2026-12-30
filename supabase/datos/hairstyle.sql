-- Datos iniciales de HairStyle Barbería: los mismos servicios, barberos, abonos, productos,
-- reseñas y datos del local de la demo.
-- Pegalo en Supabase → SQL Editor → New query → Run (después de schema.sql).
-- Se puede correr más de una vez: si ya existen, los actualiza.

insert into public.servicios (id, nombre, categoria, descripcion, duracion_min, precio, orden, activo) values
  ('srv-clasico', 'Corte clásico', 'Cortes', 'Tijera o máquina, terminación prolija y lavado.', 30, 11000, 1, true),
  ('srv-nino', 'Corte niño', 'Cortes', 'Corte clásico para chicos.', 30, 9000, 2, true),
  ('srv-jubilado', 'Corte jubilado', 'Cortes', 'Corte clásico para adultos mayores.', 30, 9500, 3, true),
  ('srv-barba', 'Arreglo y perfilado de barba', 'Barba', 'Recorte, perfilado y toalla tibia.', 30, 10000, 4, true),
  ('srv-afeitado', 'Afeitado al ras', 'Barba', 'Afeitado al ras con máquina shaver.', 30, 9500, 5, true),
  ('srv-combo', 'Corte y barba', 'Combos', 'Corte y arreglo de barba.', 60, 18000, 6, true),
  ('srv-combo-cejas', 'Corte, barba y cejas', 'Combos', 'Corte, perfilado de barba y diseño de cejas.', 60, 22000, 7, true),
  ('srv-completo', 'Servicio completo', 'Combos', 'Corte, barba, lavado y limpieza facial.', 90, 35000, 8, true),
  ('srv-mechas', 'Reflejos o mechas', 'Color', 'Reflejos y aclarado personalizado.', 120, 30000, 9, true),
  ('srv-tintura', 'Tintura', 'Color', 'Coloración completa.', 90, 25000, 10, true)
on conflict (id) do update set nombre = excluded.nombre, categoria = excluded.categoria, descripcion = excluded.descripcion,
  duracion_min = excluded.duracion_min, precio = excluded.precio, orden = excluded.orden, activo = excluded.activo;

insert into public.barberos (id, nombre, iniciales, especialidad, foto, telefono, color, comision_pct, activo, orden, horarios) values
  ('brb-marcos', 'Marcos Ferreyra', 'MF', '', '/img/barbero-marcos.webp', '5493415550101', 'plum', 50, true, 1,
   '{"0":{"activo":false,"manana":null,"tarde":null},"1":{"activo":true,"manana":null,"tarde":["16:00","20:30"]},"2":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]},"3":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]},"4":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]},"5":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]},"6":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]}}'::jsonb),
  ('brb-lucas', 'Lucas Benítez', 'LB', '', '/img/barbero-lucas.webp', '5493415550102', 'clay', 50, true, 2,
   '{"0":{"activo":false,"manana":null,"tarde":null},"1":{"activo":false,"manana":null,"tarde":null},"2":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]},"3":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]},"4":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]},"5":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]},"6":{"activo":true,"manana":["09:00","13:00"],"tarde":["16:00","20:30"]}}'::jsonb),
  ('brb-nico', 'Nicolás Pereyra', 'NP', '', '/img/barbero-nicolas.webp', '5493415550103', 'slate', 45, true, 3,
   '{"0":{"activo":false,"manana":null,"tarde":null},"1":{"activo":true,"manana":null,"tarde":["16:00","20:30"]},"2":{"activo":true,"manana":["09:30","13:00"],"tarde":["16:00","20:30"]},"3":{"activo":true,"manana":["09:30","13:00"],"tarde":["16:00","20:30"]},"4":{"activo":true,"manana":["09:30","13:00"],"tarde":["16:00","20:30"]},"5":{"activo":true,"manana":["09:30","13:00"],"tarde":["16:00","20:30"]},"6":{"activo":true,"manana":["09:30","13:00"],"tarde":["16:00","20:30"]}}'::jsonb)
on conflict (id) do update set nombre = excluded.nombre, iniciales = excluded.iniciales, especialidad = excluded.especialidad,
  foto = excluded.foto, telefono = excluded.telefono, color = excluded.color, comision_pct = excluded.comision_pct,
  activo = excluded.activo, orden = excluded.orden, horarios = excluded.horarios;

-- Datos del local (después los cambiás desde Editar)
update public.configuracion set
  rubro = 'barberia',
  nombre_negocio = 'HairStyle Barbería',
  bajada = 'Cortes, barba y afeitado con oficio.',
  direccion = 'San Martín 450',
  ciudad = 'Carcarañá, Santa Fe',
  telefono_whatsapp = '5493412507458',
  instagram = 'hairstyle.barberia',
  alias_pago = 'hairstyle.barberia',
  texto_local = 'Acá no hay apuro. Te sentás, charlamos un rato qué querés y recién ahí agarramos la máquina. Podés traer una foto de referencia, si no, te tiramos un par de ideas según tu pelo y cómo lo peinás todos los días.

Hay café, mate y buena música. Y si un día se te complica venir, mandanos un WhatsApp y te lo pasamos para otro día, sin drama.',
  foto_local = '/img/local-frente.webp',
  horario_texto = 'Martes a sábado, de 9 a 13 y de 16 a 20:30',
  intervalo_minutos = 30,
  antelacion_min_horas = 1,
  cancelacion_min_horas = 2,
  dias_max_reserva = 30,
  fidelidad_cada = 10,
  recordatorio_auto = true,
  recordatorio_min = 60,
  -- Reseñas: pedido automático prendido. Cambiá este link por el de tu ficha de Google
  -- (Google Maps → tu local → Pedir reseñas → copiar link).
  resena_auto = true,
  link_resenas = 'https://g.page/r/hairstyle-barberia/review'
where id = 1;

-- Abonos mensuales (los planes; los abonados se suman desde el panel)
insert into public.planes (id, nombre, descripcion, precio, cortes_mes, activo) values
  ('pln-basico', 'Abono corte', 'Dos cortes por mes con el barbero que quieras.', 19000, 2, true),
  ('pln-full', 'Abono corte y barba', 'Dos cortes con barba por mes, y prioridad para reservar.', 32000, 2, true)
on conflict (id) do update set nombre = excluded.nombre, descripcion = excluded.descripcion, precio = excluded.precio,
  cortes_mes = excluded.cortes_mes, activo = excluded.activo;

-- Productos (con sus fotos de public/img)
insert into public.productos (id, nombre, descripcion, precio, foto, stock, activo) values
  ('prd-pomada', 'Pomada mate', 'Fijación fuerte, sin brillo. Se lava fácil.', 9500, '/img/prod-pomada.webp', 12, true),
  ('prd-spray', 'Spray de sal', 'Textura y volumen para peinados despeinados.', 8500, '/img/prod-spray.webp', 7, true),
  ('prd-aceite', 'Aceite para barba', 'Suaviza la barba y saca la picazón.', 7800, '/img/prod-aceite.webp', 0, true),
  ('prd-shampoo', 'Shampoo y acondicionador', 'Para lavado diario, los dos juntos.', 14000, '/img/prod-shampoo.webp', 5, true),
  ('prd-brillantina', 'Pomada con brillo', 'Peinados clásicos que duran todo el día.', 9500, '/img/prod-brillantina.webp', 9, true),
  ('prd-balsamo', 'Bálsamo para barba', 'Ordena los pelos sueltos y humecta la piel.', 8900, '/img/prod-balsamo.webp', 6, true),
  ('prd-tonico', 'Tónico capilar', 'Unas gotas por día para el cuero cabelludo.', 11500, '/img/prod-tonico.webp', 4, true),
  ('prd-aftershave', 'Loción after shave', 'Calma la piel después de afeitar. No arde.', 8200, '/img/prod-aftershave.webp', 8, true),
  ('prd-crema', 'Crema de afeitar', 'Mucha espuma con poca cantidad.', 7500, '/img/prod-crema.webp', 10, true),
  ('prd-brocha', 'Brocha de afeitar', 'Cerdas suaves, arma la espuma en segundos.', 12000, '/img/prod-brocha.webp', 3, true),
  ('prd-peine', 'Peine de madera', 'Para barba y pelo. No genera frizz.', 5500, '/img/prod-peine.webp', 15, true),
  ('prd-perfume', 'Perfume de la casa', 'Fresco y amaderado, 100 ml.', 24000, '/img/prod-perfume.webp', 2, true)
on conflict (id) do update set nombre = excluded.nombre, descripcion = excluded.descripcion, precio = excluded.precio,
  foto = excluded.foto, stock = excluded.stock, activo = excluded.activo;
