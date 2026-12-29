import { useState } from "react";
import { api, DEMO_STAFF, mode } from "../../lib/dataService.js";
import { BrandMark, ErrorNote } from "../ui.jsx";

export default function Login({ onLogin, initialError = "" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  const enter = async (e, creds) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    const r = await api.signIn(creds?.email ?? email, creds?.clave ?? password);
    setBusy(false);
    setPassword("");
    if (!r.ok) return setError(r.error);
    if (!r.data) return setError("No se pudo abrir la sesión.");
    onLogin(r.data);
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <BrandMark size={48} />
      <h1 className="mt-5 text-[40px]">Entrar a la agenda</h1>
      <p className="mt-1 text-ink2">Para el equipo del local.</p>

      <form onSubmit={enter} className="mt-6 space-y-4">
        <div>
          <label className="label" htmlFor="l-email">
            Correo
          </label>
          <input
            id="l-email"
            className="field"
            type="email"
            autoComplete="username"
            inputMode="email"
            maxLength={120}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="l-pass">
            Contraseña
          </label>
          <input
            id="l-pass"
            className="field"
            type="password"
            autoComplete="current-password"
            maxLength={200}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <ErrorNote>{error}</ErrorNote>
        <button
          type="submit"
          className="btn btn-primary w-full"
          disabled={busy}
        >
          {busy ? "Entrando…" : "Entrar"}
        </button>
      </form>

      {mode !== "demo" && <ForgotPassword initialEmail={email} />}

      {mode === "demo" && (
        <div className="mt-8 border-t border-line pt-5">
          <p className="text-[15px] text-ink2">
            Modo demo, sin base de datos conectada. Probá con:
          </p>
          <div className="mt-3 grid gap-2">
            {DEMO_STAFF.map((s) => (
              <button
                key={s.id}
                type="button"
                className="btn btn-ghost justify-start"
                onClick={(e) => enter(e, s)}
                disabled={busy}
              >
                {s.rol === "admin"
                  ? "Dueño del local"
                  : `Barbero (${s.nombre.split(" ")[0]})`}
              </button>
            ))}
          </div>
        </div>
      )}
      <a
        href="#/"
        className="mt-8 text-[15px] text-ink3 underline underline-offset-4"
      >
        Volver a la web de turnos
      </a>
    </main>
  );
}

/** Recuperar la contraseña: llega un correo con un link para elegir una nueva. */
function ForgotPassword({ initialEmail }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open)
    return (
      <button
        type="button"
        className="mt-4 self-start text-[15px] text-ink2 underline underline-offset-4"
        onClick={() => {
          setEmail(initialEmail);
          setOpen(true);
        }}
      >
        ¿Te olvidaste la contraseña?
      </button>
    );
  if (sent)
    return (
      <p className="mt-5 rounded-ctl bg-sunk p-4 text-[15px]">
        Si ese correo tiene usuario, te llegó un mail con un link para elegir
        una contraseña nueva. Fijate también en correo no deseado.
      </p>
    );
  return (
    <form
      className="mt-5 space-y-3 rounded-ctl border border-line p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const r = await api.sendPasswordReset(email);
        setBusy(false);
        if (!r.ok) return setError(r.error);
        setSent(true);
      }}
    >
      <label className="label" htmlFor="l-reset">
        Tu correo
      </label>
      <input
        id="l-reset"
        className="field"
        type="email"
        inputMode="email"
        autoComplete="username"
        maxLength={120}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <ErrorNote>{error}</ErrorNote>
      <button type="submit" className="btn btn-ghost w-full" disabled={busy}>
        {busy ? "Enviando…" : "Mandarme el link"}
      </button>
    </form>
  );
}

/** Pantalla a la que lleva el link del correo: se elige la contraseña nueva. */
export function NewPassword({ onDone }) {
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <BrandMark size={48} />
      <h1 className="mt-5 text-[36px]">Contraseña nueva</h1>
      <form
        className="mt-6 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (p1 !== p2) return setError("Las dos contraseñas no coinciden.");
          setBusy(true);
          setError("");
          const r = await api.setPassword(p1);
          setBusy(false);
          if (!r.ok) return setError(r.error);
          onDone();
        }}
      >
        <div>
          <label className="label" htmlFor="np-1">
            Contraseña nueva
          </label>
          <input
            id="np-1"
            className="field"
            type="password"
            autoComplete="new-password"
            maxLength={72}
            value={p1}
            onChange={(e) => setP1(e.target.value)}
            required
          />
          <p className="mt-1 text-[14px] text-ink3">
            Al menos 10 caracteres, con letras y números.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="np-2">
            Repetila
          </label>
          <input
            id="np-2"
            className="field"
            type="password"
            autoComplete="new-password"
            maxLength={72}
            value={p2}
            onChange={(e) => setP2(e.target.value)}
            required
          />
        </div>
        <ErrorNote>{error}</ErrorNote>
        <button
          type="submit"
          className="btn btn-primary w-full"
          disabled={busy}
        >
          {busy ? "Guardando…" : "Guardar y entrar"}
        </button>
      </form>
    </main>
  );
}
