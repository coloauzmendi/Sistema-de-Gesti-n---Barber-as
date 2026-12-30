// A1Click - Barberías: video de presentación (vertical 9:16, para reels, historias y WhatsApp).
// Las pantallas son grabaciones reales de la app en modo demo (public/clips).
// La voz (es-AR) y sus tiempos salen de guion.json -> public/voz/*.mp3 y src/voz.json.
import { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import VOZ from "./voz.json";

const C = {
  ink: "#171716",
  paper: "#F5F2EC",
  card: "#FCFBF8",
  brand: "#1F7A57",
  glow: "#86D6AA",
  muted: "#6f6c66",
  line: "#e2ddd3",
};
const DISPLAY = "'Archivo', 'Arial Narrow', sans-serif";
const BODY = "'Public Sans', system-ui, sans-serif";
const WHATSAPP = "+54 9 341 250-7458";
const FPS = 30;
const VOICE_AT = 6; // la voz arranca a los 6 cuadros de cada escena
const OVERLAP = 12; // cada escena entra tapando a la anterior

const ease = Easing.bezier(0.22, 1, 0.36, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const sec = (s) => Math.round(s * FPS);

// ---------------------------------------------------------------------------
// Fuentes de la app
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

function Rise({ d = 0, y = 60, children, style }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - d, fps, config: { damping: 200, mass: 0.8 } });
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * y}px)`, ...style }}>{children}</div>;
}

function Scene({ children, bg = C.paper }) {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, OVERLAP], [0, 1], { ...clamp, easing: ease });
  const y = interpolate(frame, [0, OVERLAP + 2], [70, 0], { ...clamp, easing: ease });
  return <AbsoluteFill style={{ background: bg, opacity: o, transform: `translateY(${y}px)` }}>{children}</AbsoluteFill>;
}

function Title({ children, color = C.ink, size = 92, d = 0, style }) {
  return (
    <Rise d={d}>
      <h1 style={{ margin: 0, fontFamily: DISPLAY, fontStretch: "78%", fontWeight: 800, fontSize: size, lineHeight: 0.98, letterSpacing: -1, color, ...style }}>
        {children}
      </h1>
    </Rise>
  );
}

function Head({ title, dark }) {
  return (
    <div style={{ position: "absolute", top: 110, left: 70, right: 70, textAlign: "center" }}>
      <Title color={dark ? C.paper : C.ink}>{title}</Title>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Subtítulos de la voz: una frase (o un pedazo de frase larga) por vez
function chunks(subs) {
  const out = [];
  for (const s of subs) {
    let text = s.text.trim();
    if (text.endsWith("?") && !text.startsWith("¿")) text = `¿${text}`;
    if (text.length <= 46) {
      out.push({ ...s, text });
      continue;
    }
    const parts = [];
    let cur = [];
    for (const w of text.split(" ")) {
      cur.push(w);
      if (cur.join(" ").length > 34 || /[,:]$/.test(w)) {
        parts.push(cur.join(" "));
        cur = [];
      }
    }
    if (cur.length) parts.push(cur.join(" "));
    const total = parts.reduce((a, p) => a + p.length, 0);
    let t = s.from;
    for (const p of parts) {
      const d = ((s.to - s.from) * p.length) / total;
      out.push({ from: t, to: t + d, text: p });
      t += d;
    }
  }
  return out;
}

function Captions({ k, dark }) {
  const frame = useCurrentFrame();
  const t = (frame - VOICE_AT) / FPS;
  const cur = chunks(VOZ[k].subs).find((c) => t >= c.from - 0.05 && t < c.to + 0.15);
  if (!cur) return null;
  const local = t - cur.from;
  const o = interpolate(local, [0, 0.12], [0, 1], clamp);
  const y = interpolate(local, [0, 0.18], [16, 0], { ...clamp, easing: ease });
  return (
    <div style={{ position: "absolute", left: 60, right: 60, bottom: 84, display: "flex", justifyContent: "center" }}>
      <div
        style={{
          opacity: o,
          transform: `translateY(${y}px)`,
          background: dark ? "rgba(245,242,236,.14)" : "rgba(23,23,22,.88)",
          color: "#fff",
          fontFamily: BODY,
          fontWeight: 700,
          fontSize: 46,
          lineHeight: 1.25,
          textAlign: "center",
          padding: "20px 34px",
          borderRadius: 26,
          maxWidth: 960,
        }}
      >
        {cur.text}
      </div>
    </div>
  );
}

function Voice({ k }) {
  return (
    <Sequence from={VOICE_AT}>
      <Audio src={staticFile(`voz/${k}.mp3`)} />
    </Sequence>
  );
}

// ---------------------------------------------------------------------------
// Logo de A1Click: aparece la A, después el 1, entra el cursor, hace click y se escribe "Click"
function Cursor({ size = 120, pressed }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ transform: `scale(${pressed ? 0.86 : 1})`, transformOrigin: "10% 8%", filter: "drop-shadow(0 8px 14px rgba(0,0,0,.45))" }}>
      <path d="M4 2.5 L4 19.5 L8.6 15.4 L11.7 22 L14.6 20.7 L11.6 14.2 L17.8 14.2 Z" fill="#fff" stroke={C.ink} strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

function A1Logo({ from = 0, size = 230, tagline = true, still = false }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = still ? 999 : frame - from;
  const pop = (d) => spring({ frame: f - d, fps, config: { damping: 11, mass: 0.6 } });
  const a = pop(0);
  const one = pop(8);
  const cIn = interpolate(f, [14, 32], [0, 1], { ...clamp, easing: ease });
  const pressed = f >= 33 && f < 38;
  const ring = interpolate(f, [33, 50], [0, 1], clamp);
  const typed = f < 37 ? 0 : Math.min(5, Math.floor((f - 37) / 2.2) + 1);
  const cOut = interpolate(f, [52, 66], [0, 1], { ...clamp, easing: ease });
  const tag = spring({ frame: f - 56, fps, config: { damping: 200 } });
  // mientras se escribe "Click", el logo se corre para quedar centrado
  const shift = still ? 0 : interpolate(f, [37, 52], [size * 1.25, 0], { ...clamp, easing: ease });
  const letter = { fontFamily: DISPLAY, fontWeight: 900, fontStretch: "92%", fontSize: size, lineHeight: 1, letterSpacing: -size * 0.03 };
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ position: "relative", display: "flex", alignItems: "baseline", transform: `translateX(${shift}px)` }}>
        <span style={{ ...letter, color: C.glow, display: "inline-block", transform: `scale(${a})`, opacity: Math.min(1, a * 1.4) }}>A</span>
        <span style={{ ...letter, color: C.glow, display: "inline-block", transform: `translateY(${(1 - one) * 40}px) scale(${one})`, opacity: Math.min(1, one * 1.4) }}>1</span>
        <span style={{ ...letter, color: C.paper, position: "relative", marginLeft: size * 0.04 }}>
          {"Click".split("").map((ch, i) => (
            <span key={i} style={{ opacity: i < typed ? 1 : 0, display: "inline-block", transform: i < typed ? "none" : "translateY(20px)" }}>
              {ch}
            </span>
          ))}
          {!still && (
            <>
              {/* onda del click, al lado del "1" */}
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  top: size * 0.5,
                  width: size * 0.5,
                  height: size * 0.5,
                  marginLeft: -size * 0.25,
                  marginTop: -size * 0.25,
                  borderRadius: "50%",
                  border: `6px solid ${C.glow}`,
                  opacity: ring > 0 ? 1 - ring : 0,
                  transform: `scale(${0.2 + ring * 1.3})`,
                }}
              />
              <span
                style={{
                  position: "absolute",
                  left: -size * 0.06,
                  top: size * 0.44,
                  opacity: cIn * (1 - cOut),
                  transform: `translate(${(1 - cIn) * 380 + cOut * 260}px, ${(1 - cIn) * 300 + cOut * 220}px)`,
                }}
              >
                <Cursor size={size * 0.5} pressed={pressed} />
              </span>
            </>
          )}
        </span>
      </div>
      {tagline && (
        <div style={{ marginTop: 34, opacity: still ? 1 : tag, transform: `translateY(${still ? 0 : (1 - tag) * 30}px)` }}>
          <span style={{ fontFamily: BODY, fontWeight: 700, fontSize: size * 0.24, color: C.paper, background: C.brand, padding: `${size * 0.05}px ${size * 0.13}px`, borderRadius: 999 }}>
            Barberías
          </span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Teléfono con una grabación de la app
const PHONE_W = 640;
const PHONE_H = (844 / 390) * PHONE_W;

function Phone({ children, scale = 0.82 }) {
  return (
    <div style={{ width: (PHONE_W + 28) * scale, height: (PHONE_H + 28) * scale }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
        <div style={{ width: PHONE_W + 28, height: PHONE_H + 28, padding: 14, borderRadius: 82, background: C.ink, boxShadow: "0 60px 120px -40px rgba(23,23,22,.55), 0 0 0 2px #3a3a37 inset" }}>
          <div style={{ position: "relative", width: PHONE_W, height: PHONE_H, borderRadius: 68, overflow: "hidden", background: C.ink }}>{children}</div>
        </div>
      </div>
    </div>
  );
}

function Clip({ src, startAt = 0, rate = 1 }) {
  return (
    <OffthreadVideo
      src={staticFile(`clips/${src}.mp4`)}
      startFrom={sec(startAt)}
      playbackRate={rate}
      muted
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
    />
  );
}

/** Pantalla de la compu: llena el alto de la tarjeta y la "cámara" se mueve (pan y zoom).
 *  keys: [segundo, posición horizontal 0..1, zoom] */
function Desk({ src, rate = 1, startAt = 0, keys, height = 1180 }) {
  const frame = useCurrentFrame();
  const w = height * 1.6;
  const t = keys.map((k) => sec(k[0]));
  const x = interpolate(frame, t, keys.map((k) => k[1]), { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const z = interpolate(frame, t, keys.map((k) => k[2] ?? 1), { ...clamp, easing: Easing.inOut(Easing.cubic) });
  return (
    <div style={{ width: 1000, height, borderRadius: 34, overflow: "hidden", background: C.card, border: `2px solid ${C.line}`, boxShadow: "0 50px 100px -40px rgba(23,23,22,.45)", position: "relative" }}>
      <div style={{ position: "absolute", top: 0, left: 0, width: w, height, transform: `translateX(${-x * (w - 1000)}px) scale(${z})`, transformOrigin: `${x * 100}% 40%` }}>
        <Clip src={src} rate={rate} startAt={startAt} />
      </div>
    </div>
  );
}

const Stage = ({ top = 300, children }) => (
  <div style={{ position: "absolute", top, left: 0, right: 0, display: "flex", justifyContent: "center" }}>{children}</div>
);

// ---------------------------------------------------------------------------
// Escenas
function Hook() {
  const frame = useCurrentFrame();
  const cut = interpolate(frame, [70, 88], [0, 1], { ...clamp, easing: ease });
  return (
    <Scene bg={C.ink}>
      <Img
        src={staticFile("local-1600.webp")}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.28, transform: `scale(${1.15 - frame * 0.001})` }}
      />
      <AbsoluteFill style={{ padding: "0 90px", justifyContent: "center" }}>
        <Title color={C.paper} size={124}>¿Seguís dando</Title>
        <Title color={C.paper} size={124} d={6}>turnos por</Title>
        <div style={{ position: "relative", alignSelf: "flex-start" }}>
          <Title color={C.glow} size={124} d={12}>WhatsApp?</Title>
          <div style={{ position: "absolute", left: -10, top: "52%", height: 10, width: `${cut * 106}%`, background: C.paper, borderRadius: 6 }} />
        </div>
      </AbsoluteFill>
      <Voice k="hook" />
      <Captions k="hook" dark />
    </Scene>
  );
}

function Logo() {
  return (
    <Scene bg={C.ink}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 80 }}>
        <A1Logo from={4} />
      </AbsoluteFill>
      <Voice k="logo" />
      <Captions k="logo" dark />
    </Scene>
  );
}

function Web() {
  return (
    <Scene>
      <Head title="Diseñamos la web de tu barbería, a tu gusto" />
      <Stage top={330}>
        <Rise d={8} y={300}>
          <Phone scale={0.8}>
            <Clip src="web" startAt={1.2} rate={1.5} />
          </Phone>
        </Rise>
      </Stage>
      <Voice k="web" />
      <Captions k="web" />
    </Scene>
  );
}

const BOOK_FAST = { startAt: 0.2, until: 13.3, rate: 1.6 }; // hasta tocar "Confirmar turno"
function Booking() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fastLen = sec((BOOK_FAST.until - BOOK_FAST.startAt) / BOOK_FAST.rate);
  const hit = spring({ frame: frame - fastLen - 10, fps, config: { damping: 12, mass: 0.7 } });
  const burst = interpolate(frame, [fastLen + 6, fastLen + 40], [0, 1], clamp);
  return (
    <Scene>
      <Head title="Tus clientes reservan solos" />
      <Stage top={330}>
        {/* aro verde cuando se confirma el turno */}
        <div
          style={{
            position: "absolute",
            top: 140,
            width: 700,
            height: 700,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${C.glow}cc 0%, ${C.glow}00 65%)`,
            opacity: burst > 0 ? 1 - burst : 0,
            transform: `scale(${0.4 + burst * 1.7})`,
          }}
        />
        <Rise d={6} y={300}>
          <div style={{ transform: `scale(${1 + Math.max(0, hit) * 0.05})` }}>
            <Phone scale={0.8}>
              <Sequence durationInFrames={fastLen}>
                <Clip src="booking" startAt={BOOK_FAST.startAt} rate={BOOK_FAST.rate} />
              </Sequence>
              <Sequence from={fastLen}>
                <Clip src="booking" startAt={BOOK_FAST.until} rate={0.85} />
              </Sequence>
            </Phone>
          </div>
        </Rise>
      </Stage>
      <Voice k="booking" />
      <Captions k="booking" />
    </Scene>
  );
}

function Panel() {
  const frame = useCurrentFrame();
  const hint = interpolate(frame, [sec(3.4), sec(3.7), sec(5.6), sec(6)], [0, 1, 1, 0], clamp);
  return (
    <Scene>
      <Head title="Y vos lo ves al instante" />
      <Stage top={300}>
        <Rise d={8} y={200}>
          <Desk
            src="panel"
            height={1180}
            keys={[
              [0, 0.02, 1],
              [1.5, 0.15, 1],
              [2.4, 0.55, 1],
              [3.5, 0.6, 1.08],
              [5.2, 0.5, 1.08],
              [6.2, 0.22, 1],
              [7.6, 0.3, 1],
              [10, 0.55, 1],
            ]}
          />
        </Rise>
      </Stage>
      <div style={{ position: "absolute", top: 1530, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: hint }}>
        <span style={{ fontFamily: BODY, fontWeight: 700, fontSize: 40, color: "#fff", background: C.brand, padding: "16px 34px", borderRadius: 999 }}>
          Lo arrastrás y listo
        </span>
      </div>
      <Voice k="panel" />
      <Captions k="panel" />
    </Scene>
  );
}

function Reminder() {
  const frame = useCurrentFrame();
  const typing = frame > 18 && frame < 46;
  const bubble = { width: 820, background: "#fff", borderRadius: "6px 34px 34px 34px", padding: "34px 38px", fontFamily: BODY, fontSize: 42, lineHeight: 1.35, color: C.ink, boxShadow: "0 8px 20px -10px rgba(0,0,0,.25)" };
  return (
    <Scene bg="#ECE5DA">
      <Head title="Recordatorio automático por WhatsApp" />
      <div style={{ position: "absolute", top: 480, left: 90 }}>
        <Rise d={4} y={20}>
          <div style={{ display: "flex", alignItems: "center", gap: 22, marginBottom: 40 }}>
            <Img src={staticFile("icon.svg")} style={{ width: 84, height: 84, borderRadius: "50%" }} />
            <div style={{ fontFamily: BODY }}>
              <div style={{ fontWeight: 800, fontSize: 38, color: C.ink }}>HairStyle Barbería</div>
              <div style={{ fontSize: 28, color: C.muted }}>Cuenta de empresa</div>
            </div>
          </div>
        </Rise>
        {typing && (
          <Rise d={18} y={20}>
            <div style={{ ...bubble, width: 150, display: "flex", gap: 14, justifyContent: "center" }}>
              {[0, 1, 2].map((i) => (
                <span key={i} style={{ width: 18, height: 18, borderRadius: 9, background: C.muted, opacity: 0.4 + 0.6 * Math.abs(Math.sin((frame + i * 6) / 6)) }} />
              ))}
            </div>
          </Rise>
        )}
        {frame >= 46 && (
          <Rise d={46} y={40}>
            <div style={bubble}>
              Hola Tomás! Te esperamos <b>en 1 hora</b> en HairStyle Barbería, a las <b>10:30</b>, para tu corte y barba. ¿Venís?
              <div style={{ marginTop: 12, textAlign: "right", fontSize: 28, color: C.muted }}>9:30</div>
            </div>
            <div style={{ display: "flex", gap: 16, marginTop: 14, width: 820 }}>
              {["Voy", "No puedo"].map((t, i) => (
                <div
                  key={t}
                  style={{ ...bubble, flex: 1, textAlign: "center", color: "#1b8ad1", fontWeight: 700, padding: 26, borderRadius: 26, background: i === 0 && frame >= 120 && frame < 134 ? "#dceefa" : "#fff" }}
                >
                  {t}
                </div>
              ))}
            </div>
          </Rise>
        )}
        {frame >= 134 && (
          <Rise d={134} y={30} style={{ display: "flex", justifyContent: "flex-end", marginTop: 34, width: 900 }}>
            <div style={{ ...bubble, background: "#D9FDD3", borderRadius: "34px 6px 34px 34px", width: "auto", padding: "26px 36px" }}>Voy</div>
          </Rise>
        )}
      </div>
      <Voice k="reminder" />
      <Captions k="reminder" />
    </Scene>
  );
}

function Deposit() {
  return (
    <Scene>
      <Head title="Señas con Mercado Pago" />
      <Stage top={250}>
        <Rise d={6} y={300}>
          <Phone scale={0.84}>
            <Clip src="sena" />
          </Phone>
        </Rise>
      </Stage>
      <Voice k="deposit" />
      <Captions k="deposit" />
    </Scene>
  );
}

function Cash() {
  return (
    <Scene>
      <Head title="La caja se arma sola" />
      <Stage top={300}>
        <Rise d={8} y={200}>
          <Desk
            src="caja"
            rate={1.3}
            height={1180}
            keys={[
              [0, 0.15, 1],
              [1.4, 0.2, 1],
              [4.2, 0.35, 1.05],
              [6.6, 0.85, 1],
            ]}
          />
        </Rise>
      </Stage>
      <Voice k="cash" />
      <Captions k="cash" />
    </Scene>
  );
}

const MORE = ["Clientes", "Barberos", "Productos", "Abonos"];
function More() {
  const frame = useCurrentFrame();
  const i = Math.min(MORE.length - 1, Math.floor(Math.max(0, frame - 6) / sec(1.8)));
  return (
    <Scene>
      <Head title="Y todo lo demás, en el mismo lugar" />
      <div style={{ position: "absolute", top: 330, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 14 }}>
        {MORE.map((t, j) => (
          <span
            key={t}
            style={{ fontFamily: BODY, fontWeight: 700, fontSize: 34, padding: "10px 26px", borderRadius: 999, background: j === i ? C.ink : "transparent", color: j === i ? "#fff" : C.muted, border: `2px solid ${j === i ? C.ink : C.line}` }}
          >
            {t}
          </span>
        ))}
      </div>
      <Stage top={420}>
        <Rise d={8} y={200}>
          <Desk src="more" height={1080} keys={[[0, 0.1, 1], [8.3, 0.28, 1]]} />
        </Rise>
      </Stage>
      <Voice k="more" />
      <Captions k="more" />
    </Scene>
  );
}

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
  const btn = spring({ frame: frame - 120, fps, config: { damping: 12 } });
  const pulse = 1 + 0.03 * Math.sin(Math.max(0, frame - 150) / 7);
  return (
    <Scene bg={C.ink}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center", padding: "0 80px 160px" }}>
        <Rise>
          <A1Logo still size={150} />
        </Rise>
        <Rise d={8} style={{ marginTop: 80 }}>
          <p style={{ margin: 0, fontFamily: BODY, fontSize: 46, color: "rgba(245,242,236,.8)" }}>
            ¿Necesitás otra función? <b style={{ color: C.glow }}>La sumamos.</b>
          </p>
        </Rise>
        <div style={{ marginTop: 50 }}>
          <Title color={C.paper} size={132} d={50}>Probalo gratis</Title>
          <Title color={C.glow} size={132} d={56}>7 días</Title>
        </div>
        <div style={{ marginTop: 70, transform: `scale(${btn * pulse})`, opacity: btn }}>
          <div style={{ display: "flex", alignItems: "center", gap: 26, background: C.brand, color: "#fff", borderRadius: 999, padding: "34px 60px", fontFamily: BODY, fontWeight: 800, fontSize: 56 }}>
            <WaIcon size={70} />
            {WHATSAPP}
          </div>
        </div>
      </AbsoluteFill>
      <Voice k="cta" />
      <Captions k="cta" dark />
    </Scene>
  );
}

// ---------------------------------------------------------------------------
// Línea de tiempo: cada escena dura lo que su voz, más un margen
const PLAN = [
  [Hook, "hook", 0.7],
  [Logo, "logo", 1.3],
  [Web, "web", 0.9],
  [Booking, "booking", 3.0],
  [Panel, "panel", 1.4],
  [Reminder, "reminder", 1.0],
  [Deposit, "deposit", 1.3],
  [Cash, "cash", 1.2],
  [More, "more", 0.8],
  [Cta, "cta", 2.5],
];
const TIMELINE = [];
let cursor = 0;
for (const [Comp, k, pad] of PLAN) {
  const len = VOICE_AT + sec(VOZ[k].dur + pad);
  TIMELINE.push({ Comp, k, from: cursor, len });
  cursor += len - OVERLAP;
}
export const DURATION = cursor + OVERLAP;
export const SCENES = TIMELINE.map(({ k, from, len }) => ({ k, from, len }));

export function Demo() {
  useFonts();
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      {TIMELINE.map(({ Comp, from, len }, i) => (
        <Sequence key={i} from={from} durationInFrames={len}>
          <Comp />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
