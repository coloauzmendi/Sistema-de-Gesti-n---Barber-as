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
