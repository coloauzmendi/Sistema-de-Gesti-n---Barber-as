import { lazy, Suspense, useEffect, useState } from "react";
import PublicBooking from "./components/PublicBooking.jsx";

// La app del equipo se descarga solo cuando alguien entra a #/equipo.
const StaffApp = lazy(() => import("./components/staff/StaffApp.jsx"));

function routeOf() {
  const h = window.location.hash;
  if (h.startsWith("#/equipo")) return "equipo";
  if (h.startsWith("#/productos")) return "productos";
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
    document.title = route === "equipo" ? "Agenda del equipo" : "HairStyle Barbería";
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
