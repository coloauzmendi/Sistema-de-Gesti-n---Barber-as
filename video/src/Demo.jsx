// Video de presentación del sistema (vertical 9:16, para reels, historias y WhatsApp).
// Las pantallas son capturas reales de la app en modo demo (public/shots).
import { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

// Paleta de la app
const C = {
  ink: "#171716",
  ink2: "#2a2a28",
  paper: "#F5F2EC",
  card: "#FCFBF8",
  brand: "#1F7A57",
  glow: "#86D6AA",
  muted: "#6f6c66",
  wa: "#25D366",
};
const DISPLAY = "'Archivo', 'Arial Narrow', sans-serif";
const BODY = "'Public Sans', system-ui, sans-serif";
const WHATSAPP = "+54 9 341 250-7458";

// Escenas: [inicio, duración] en cuadros (30 por segundo)
const S = {
  hook: [0, 110],
  brand: [100, 100],
  booking: [190, 420],
  panel: [600, 240],
  reminder: [830, 135],
  deposit: [955, 135],
  cash: [1080, 150],
  more: [1220, 150],
  cta: [1360, 200],
};
export const DURATION = 1560;

const ease = Easing.bezier(0.22, 1, 0.36, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };

function useFonts() {
  const [handle] = useState(() => delayRender("fuentes"));
  useEffect(() => {
    const faces = [
      new FontFace("Archivo", `url(${staticFile("fonts/archivo-latin-wdth-normal.woff2")})`, {
        weight: "100 900",
        stretch: "62% 125%",
      }),
      new FontFace("Public Sans", `url(${staticFile("fonts/public-sans-latin-wght-normal.woff2")})`, {
        weight: "100 900",
      }),
    ];
    Promise.all(faces.map((f) => f.load()))
      .then((loaded) => loaded.forEach((f) => document.fonts.add(f)))
      .finally(() => continueRender(handle));
  }, [handle]);
}

/** Entra desde abajo con un resorte; `d` es el retraso en cuadros. */
function Rise({ d = 0, y = 60, children, style }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - d, fps, config: { damping: 200, mass: 0.8 } });
  return (
    <div style={{ opacity: p, transform: `translateY(${(1 - p) * y}px)`, ...style }}>{children}</div>
  );
}

/** Fundido de entrada y salida de cada escena. */
function Scene({ len: _len, children, bg = C.paper }) {
  const frame = useCurrentFrame();
  // Solo entra: la escena nueva tapa a la anterior (sin mezclar las dos)
  const o = interpolate(frame, [0, 12], [0, 1], { ...clamp, easing: ease });
  const y = interpolate(frame, [0, 14], [70, 0], { ...clamp, easing: ease });
  return (
    <AbsoluteFill style={{ background: bg, opacity: o, transform: `translateY(${y}px)` }}>{children}</AbsoluteFill>
  );
}

function Title({ children, color = C.ink, size = 96, d = 0, style }) {
  return (
    <Rise d={d}>
      <h1
        style={{
          margin: 0,
          fontFamily: DISPLAY,
          fontStretch: "78%",
          fontWeight: 800,
          fontSize: size,
          lineHeight: 0.98,
          letterSpacing: -1,
          color,
          ...style,
        }}
      >
        {children}
      </h1>
    </Rise>
  );
}

function Sub({ children, color = C.muted, d = 6, size = 40, style }) {
  return (
    <Rise d={d} y={30}>
      <p style={{ margin: "26px 0 0", fontFamily: BODY, fontSize: size, lineHeight: 1.3, color, ...style }}>
        {children}
      </p>
    </Rise>
  );
}

function Logo({ size = 180 }) {
  return <Img src={staticFile("icon.svg")} style={{ width: size, height: size, borderRadius: "50%" }} />;
}

// ---------------------------------------------------------------------------
// 1. El gancho
function Hook() {
  const frame = useCurrentFrame();
  const cut = interpolate(frame, [52, 72], [0, 1], { ...clamp, easing: ease });
  return (
    <Scene len={S.hook[1]} bg={C.ink}>
      <Img
        src={staticFile("local-1600.webp")}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          opacity: 0.28,
          transform: `scale(${1.15 - frame * 0.0012})`,
        }}
      />
      <AbsoluteFill style={{ padding: "0 90px", justifyContent: "center" }}>
        <Title color={C.paper} size={124}>
          ¿Seguís dando
        </Title>
        <Title color={C.paper} size={124} d={6}>
          turnos por
        </Title>
        <div style={{ position: "relative", alignSelf: "flex-start" }}>
          <Title color={C.glow} size={124} d={12}>
            WhatsApp?
          </Title>
          <div
            style={{
              position: "absolute",
              left: -10,
              top: "52%",
              height: 10,
              width: `${cut * 106}%`,
              background: C.paper,
              borderRadius: 6,
            }}
          />
        </div>
        <Sub color="rgba(245,242,236,.75)" d={30} size={44}>
          Mensajes a medianoche, turnos que se olvidan, sillas vacías.
        </Sub>
      </AbsoluteFill>
    </Scene>
  );
}

// 2. La marca
function Brand() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 14, mass: 0.7 } });
  return (
    <Scene len={S.brand[1]} bg={C.ink}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center", padding: 80 }}>
        <div style={{ transform: `scale(${0.6 + s * 0.4}) rotate(${(1 - s) * -20}deg)`, opacity: s }}>
          <Logo size={230} />
        </div>
        <Title color={C.paper} size={112} d={8} style={{ marginTop: 50 }}>
          HairStyle Barbería
        </Title>
        <Sub color={C.glow} d={16} size={46}>
          Turnos online y gestión, en una sola app
        </Sub>
      </AbsoluteFill>
    </Scene>
  );
}

// ---------------------------------------------------------------------------
// Teléfono con las capturas (390 x 844 puntos de pantalla)
const PHONE_W = 640;
const SCALE = PHONE_W / 390;
const PHONE_H = 844 * SCALE;

function Phone({ children, style }) {
  return (
    <div
      style={{
        width: PHONE_W + 28,
        height: PHONE_H + 28,
        padding: 14,
        borderRadius: 82,
        background: C.ink,
        boxShadow: "0 60px 120px -40px rgba(23,23,22,.55), 0 0 0 2px #3a3a37 inset",
        ...style,
      }}
    >
      <div style={{ position: "relative", width: PHONE_W, height: PHONE_H, borderRadius: 68, overflow: "hidden", background: C.paper }}>
        {children}
      </div>
    </div>
  );
}

function Screen({ src, from, to, frame }) {
  const o = interpolate(frame, [from, from + 8, to - 8, to], [0, 1, 1, 0], clamp);
  const x = interpolate(frame, [from, from + 12], [40, 0], { ...clamp, easing: ease });
  if (frame < from - 1 || frame > to + 1) return null;
  return (
    <Img
      src={staticFile(`shots/${src}.png`)}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: o, transform: `translateX(${x}px)` }}
    />
  );
}

/** Toque del dedo en (x, y) en puntos de la pantalla del celular. */
function Tap({ x, y, at, frame }) {
  const t = frame - at;
  if (t < 0 || t > 22) return null;
  const s = interpolate(t, [0, 22], [0.4, 1.6]);
  const o = interpolate(t, [0, 4, 22], [0, 0.85, 0]);
  return (
    <div
      style={{
        position: "absolute",
        left: x * SCALE - 50,
        top: y * SCALE - 50,
        width: 100,
        height: 100,
        borderRadius: "50%",
        background: "rgba(23,23,22,.25)",
        border: "4px solid rgba(255,255,255,.9)",
        transform: `scale(${s})`,
        opacity: o,
      }}
    />
  );
}

// 3. El cliente reserva
const STEPS = [
  // captura, desde, hasta, texto, toques [x, y, cuadro]
  ["m-hero", 0, 70, "Entra a la web de tu barbería", [[195, 530, 52]]],
  ["m-servicio-sel", 70, 130, "Elige el servicio", [[195, 669, 84], [195, 800, 116]]],
  ["m-barbero", 130, 185, "Elige el barbero", [[195, 800, 170]]],
  ["m-cuando", 185, 245, "Elige día y horario", [[230, 190, 196], [74, 402, 210], [195, 800, 232]]],
  ["m-datos", 245, 300, "Deja su nombre y WhatsApp", [[195, 800, 288]]],
  ["m-confirmado", 300, 420, "¡Listo! Turno confirmado", []],
];

function Booking() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - 6, fps, config: { damping: 200 } });
  const step = STEPS.findLast((s) => frame >= s[1]) || STEPS[0];
  return (
    <Scene len={S.booking[1]}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 110 }}>
        <div style={{ textAlign: "center", padding: "0 70px" }}>
          <Title size={92}>Tus clientes reservan solos</Title>
          <Sub d={8}>En un minuto, desde el celular. Sin llamarte.</Sub>
        </div>
        <div style={{ marginTop: 56, transform: `translateY(${(1 - enter) * 500}px) scale(.86)`, transformOrigin: "top center" }}>
          <Phone>
            {STEPS.map(([src, from, to, , taps]) => (
              <div key={src}>
                <Screen src={src} from={from} to={to} frame={frame} />
                {taps.map(([x, y, at]) => (
                  <Tap key={at} x={x} y={y} at={at} frame={frame} />
                ))}
              </div>
            ))}
          </Phone>
        </div>
        <StepChip key={step[0]} text={step[3]} done={step[0] === "m-confirmado"} />
      </AbsoluteFill>
    </Scene>
  );
}

function StepChip({ text, done }) {
  return (
    <div style={{ position: "absolute", bottom: 70 }}>
      <Rise y={24}>
        <div
          style={{
            fontFamily: BODY,
            fontWeight: 700,
            fontSize: 40,
            padding: "22px 40px",
            borderRadius: 999,
            background: done ? C.brand : C.ink,
            color: "#fff",
          }}
        >
          {text}
        </div>
      </Rise>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Captura de la compu dentro de una tarjeta, con zoom lento
function Desk({ src, frame, len, from = 1, to = 1.25, origin = "50% 30%", height = 1100 }) {
  const z = interpolate(frame, [0, len], [from, to], { ...clamp, easing: Easing.inOut(Easing.quad) });
  return (
    <div
      style={{
        width: 960,
        height,
        borderRadius: 36,
        overflow: "hidden",
        background: C.card,
        boxShadow: "0 50px 100px -40px rgba(23,23,22,.45)",
        border: "2px solid #e2ddd3",
      }}
    >
      <Img
        src={staticFile(`shots/${src}.png`)}
        style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: origin, transform: `scale(${z})`, transformOrigin: origin }}
      />
    </div>
  );
}

// 4. El dueño lo ve en la agenda
function Panel() {
  const frame = useCurrentFrame();
  return (
    <Scene len={S.panel[1]}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 130 }}>
        <div style={{ textAlign: "center", padding: "0 70px" }}>
          <Title size={92}>Y vos lo ves al instante</Title>
          <Sub d={8}>Agenda por día, semana y mes. Para mover un turno, lo arrastrás.</Sub>
        </div>
        <Rise d={14} y={120} style={{ marginTop: 70 }}>
          <Desk src="pc-semana" frame={frame} len={S.panel[1]} from={1} to={1.5} origin="72% 55%" height={1150} />
        </Rise>
      </AbsoluteFill>
    </Scene>
  );
}

// 5a. Recordatorio por WhatsApp
function Reminder() {
  const frame = useCurrentFrame();
  const typing = frame > 18 && frame < 40;
  return (
    <Scene len={S.reminder[1]} bg="#ECE5DA">
      <AbsoluteFill style={{ padding: "150px 80px 0" }}>
        <Title size={92}>Recordatorio automático por WhatsApp</Title>
        <Sub d={8}>1 hora antes de cada turno. Si no puede venir, el horario se libera solo.</Sub>
        <div style={{ marginTop: 180 }}>
          {typing && (
            <Rise d={18} y={20}>
              <div style={{ ...bubble, width: 150, display: "flex", gap: 14, justifyContent: "center" }}>
                {[0, 1, 2].map((i) => (
                  <span key={i} style={{ width: 18, height: 18, borderRadius: 9, background: C.muted, opacity: 0.4 + 0.6 * Math.abs(Math.sin((frame + i * 6) / 6)) }} />
                ))}
              </div>
            </Rise>
          )}
          {frame >= 40 && (
            <Rise d={40} y={40}>
              <div style={bubble}>
                <p style={{ margin: 0 }}>
                  Hola Tomás! Te esperamos <b>en 1 hora</b> en HairStyle Barbería, a las <b>10:30</b>, para tu corte y barba. ¿Venís?
                </p>
                <p style={{ margin: "14px 0 0", textAlign: "right", fontSize: 28, color: C.muted }}>9:30</p>
              </div>
              <div style={{ display: "flex", gap: 16, marginTop: 14, width: 760 }}>
                {["Voy", "No puedo"].map((t, i) => (
                  <div
                    key={t}
                    style={{
                      ...bubble,
                      flex: 1,
                      textAlign: "center",
                      color: "#1b8ad1",
                      fontWeight: 700,
                      padding: 26,
                      borderRadius: 26,
                      background: i === 0 && frame >= 90 && frame < 104 ? "#dceefa" : "#fff",
                    }}
                  >
                    {t}
                  </div>
                ))}
              </div>
            </Rise>
          )}
          {frame >= 100 && (
            <Rise d={100} y={30} style={{ display: "flex", justifyContent: "flex-end", marginTop: 34, width: 920 }}>
              <div style={{ ...bubble, background: "#D9FDD3", borderRadius: "34px 6px 34px 34px", width: "auto", padding: "26px 36px" }}>Voy</div>
            </Rise>
          )}
        </div>
      </AbsoluteFill>
    </Scene>
  );
}
const bubble = {
  width: 760,
  background: "#fff",
  borderRadius: "6px 34px 34px 34px",
  padding: "34px 38px",
  fontFamily: BODY,
  fontSize: 40,
  lineHeight: 1.35,
  color: C.ink,
  boxShadow: "0 8px 20px -10px rgba(0,0,0,.25)",
};

// 5b. Seña con Mercado Pago
function Deposit() {
  const frame = useCurrentFrame();
  return (
    <Scene len={S.deposit[1]}>
      <AbsoluteFill style={{ padding: "150px 80px 0" }}>
        <Title size={92}>Señas con Mercado Pago</Title>
        <Sub d={8}>Para los servicios largos. Si no paga a tiempo, el horario se libera solo.</Sub>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 70 }}>
          <Rise d={14} y={160}>
            <Phone style={{ transform: "scale(.82)", transformOrigin: "top center" }}>
              <Img src={staticFile("shots/m-sena.png")} style={{ width: "100%", height: "100%" }} />
              <Tap x={195} y={800} at={90} frame={frame} />
            </Phone>
          </Rise>
        </div>
      </AbsoluteFill>
    </Scene>
  );
}

// 5c. La caja
function Cash() {
  const frame = useCurrentFrame();
  return (
    <Scene len={S.cash[1]}>
      <AbsoluteFill style={{ padding: "150px 60px 0", alignItems: "center" }}>
        <div style={{ padding: "0 20px", alignSelf: "stretch" }}>
          <Title size={92}>La caja se arma sola</Title>
          <Sub d={8}>Ingresos, gastos, formas de pago y lo que te quedó en el mes.</Sub>
        </div>
        <Rise d={14} y={120} style={{ marginTop: 80 }}>
          <Desk src="pc-caja" frame={frame} len={S.cash[1]} from={1.4} to={1.1} origin="55% 30%" height={1050} />
        </Rise>
      </AbsoluteFill>
    </Scene>
  );
}

// 6. Todo lo demás
const MORE = [
  ["pc-clientes", "Clientes", "Quiénes vienen más y quiénes gastan más"],
  ["pc-barberos", "Barberos", "Lo que hizo cada uno"],
  ["pc-productos", "Productos", "Tu tienda, con stock"],
];
function More() {
  const frame = useCurrentFrame();
  return (
    <Scene len={S.more[1]}>
      <AbsoluteFill style={{ padding: "150px 60px 0" }}>
        <div style={{ padding: "0 20px" }}>
          <Title size={92}>Y todo lo demás, en el mismo lugar</Title>
          <Sub d={8}>Cumpleaños, abonos mensuales, reseñas en Google.</Sub>
        </div>
        <div style={{ marginTop: 60, display: "flex", flexDirection: "column", gap: 28 }}>
          {MORE.map(([src, t, d], i) => (
            <Rise key={src} d={16 + i * 12} y={80}>
              <div style={{ display: "flex", alignItems: "center", gap: 34, background: C.card, borderRadius: 32, padding: 22, border: "2px solid #e2ddd3" }}>
                <div style={{ width: 380, height: 250, borderRadius: 20, overflow: "hidden", flexShrink: 0 }}>
                  <Img
                    src={staticFile(`shots/${src}.png`)}
                    style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "55% 20%", transform: `scale(${1.25 + frame * 0.002})`, transformOrigin: "55% 30%" }}
                  />
                </div>
                <div>
                  <p style={{ margin: 0, fontFamily: DISPLAY, fontStretch: "78%", fontWeight: 800, fontSize: 58, color: C.ink }}>{t}</p>
                  <p style={{ margin: "8px 0 0", fontFamily: BODY, fontSize: 32, lineHeight: 1.3, color: C.muted }}>{d}</p>
                </div>
              </div>
            </Rise>
          ))}
        </div>
      </AbsoluteFill>
    </Scene>
  );
}

// 7. Cierre
function WaIcon({ size = 64 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="#fff" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

function Cta() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pulse = 1 + 0.03 * Math.sin(Math.max(0, frame - 60) / 7);
  const btn = spring({ frame: frame - 40, fps, config: { damping: 12 } });
  return (
    <Scene len={S.cta[1]} bg={C.ink}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center", padding: 80 }}>
        <Rise>
          <Logo size={160} />
        </Rise>
        <Title color={C.paper} size={128} d={8} style={{ marginTop: 60 }}>
          Probalo gratis
        </Title>
        <Title color={C.glow} size={128} d={14}>
          un mes
        </Title>
        <Sub color="rgba(245,242,236,.75)" d={22} size={44}>
          Te armo la web de tu barbería con tus servicios, tus precios y tu equipo.
        </Sub>
        <div style={{ marginTop: 80, transform: `scale(${btn * pulse})`, opacity: btn }}>
          <div style={{ display: "flex", alignItems: "center", gap: 26, background: C.brand, color: "#fff", borderRadius: 999, padding: "34px 60px", fontFamily: BODY, fontWeight: 800, fontSize: 56 }}>
            <WaIcon size={70} />
            {WHATSAPP}
          </div>
        </div>
        <Sub color="rgba(245,242,236,.6)" d={50} size={36}>
          Escribime por WhatsApp
        </Sub>
      </AbsoluteFill>
    </Scene>
  );
}

// ---------------------------------------------------------------------------
const SCENES = [
  [Hook, S.hook],
  [Brand, S.brand],
  [Booking, S.booking],
  [Panel, S.panel],
  [Reminder, S.reminder],
  [Deposit, S.deposit],
  [Cash, S.cash],
  [More, S.more],
  [Cta, S.cta],
];

export function Demo() {
  useFonts();
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      {SCENES.map(([Comp, [from, len]], i) => (
        <Sequence key={i} from={from} durationInFrames={len}>
          <Comp />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
