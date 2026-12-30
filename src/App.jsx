import { lazy, Suspense, useEffect, useState } from "react";
import PublicBooking from "./components/PublicBooking.jsx";

// La app del equipo se descarga solo cuando alguien entra a #/equipo.
const StaffApp = lazy(() => import("./components/staff/StaffApp.jsx"));

function routeOf() {
  const h = window.location.hash;
  // Link del correo para elegir una contraseña nueva
  if (new URLSearchParams(window.location.search).has("recuperar"))
    return "equipo";
  if (h.startsWith("#/equipo")) return "equipo";
  if (h.startsWith("#/productos")) return "productos";
  if (h.startsWith("#/terminos")) return "terminos";
  if (h.startsWith("#/privacidad")) return "privacidad";
  return "publico";
}

export default function App() {
  const [route, setRoute] = useState(routeOf);

  useEffect(() => {
    const onHash = () => {
      const next = routeOf();
      setRoute((prev) => {
        if (prev !== next) window.scrollTo({ top: 0 });
        return next;
      });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    // En la web pública, cada página pone el título con el nombre del local
    if (route === "equipo") document.title = "Agenda del equipo";
  }, [route]);

  if (route === "equipo") {
    return (
      <Suspense fallback={<p className="p-6 text-ink3">Abriendo la agenda…</p>}>
        <StaffApp />
      </Suspense>
    );
  }
  return <PublicBooking key={route} page={route} />;
}
