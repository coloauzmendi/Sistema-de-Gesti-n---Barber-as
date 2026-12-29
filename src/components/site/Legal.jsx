// Términos y condiciones, y política de privacidad (Ley 25.326 de Protección de Datos
// Personales, Argentina). BORRADOR: que lo revise un abogado antes de usarlo con clientes.
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { formatPhone } from "../../lib/validate.js";
import { Wordmark } from "../ui.jsx";

const UPDATED = "29 de diciembre de 2026";

export default function Legal({ kind, data }) {
  const { config } = data;
  const local = config.nombre_negocio || "el local";
  const where = [config.direccion, config.ciudad].filter(Boolean).join(", ");
  const phone = config.telefono_whatsapp
    ? formatPhone(config.telefono_whatsapp)
    : "";
  const isPrivacy = kind === "privacidad";
  const title = isPrivacy ? "Política de privacidad" : "Términos y condiciones";

  useEffect(() => {
    document.title = `${title}, ${local}`;
    window.scrollTo({ top: 0 });
  }, [title, local]);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <a href="#/" className="min-w-0" aria-label={`${local}, inicio`}>
            <Wordmark name={local} size={40} tone="dark" />
          </a>
          <a href="#/" className="btn btn-ghost btn-sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver
          </a>
        </div>
      </header>

      <main className="legal mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6">
        <h1 className="text-[40px] leading-none sm:text-[48px]">{title}</h1>
        <p className="mt-3 text-ink3">Última actualización: {UPDATED}</p>
        {isPrivacy ? (
          <Privacy local={local} where={where} phone={phone} />
        ) : (
          <Terms local={local} where={where} phone={phone} config={config} />
        )}
        <p className="mt-12 text-[15px] text-ink2">
          Ver también:{" "}
          <a
            href={isPrivacy ? "#/terminos" : "#/privacidad"}
            className="underline underline-offset-4"
          >
            {isPrivacy ? "Términos y condiciones" : "Política de privacidad"}
          </a>
        </p>
      </main>
    </div>
  );
}

function Privacy({ local, where, phone }) {
  return (
    <>
      <h2>Quién cuida tus datos</h2>
      <p>
        El responsable de tus datos es {local}
        {where ? `, con domicilio en ${where}` : ""}. Los usamos solo para
        darte el turno y atenderte. El sistema de turnos lo provee un tercero
        que guarda los datos por cuenta del local y no los usa para nada más.
      </p>

      <h2>Qué datos guardamos</h2>
      <ul>
        <li>Tu nombre y apellido, y tu número de WhatsApp.</li>
        <li>Los turnos que sacás: día, hora, servicio y con quién.</li>
        <li>Lo que nos quieras contar en la nota del turno.</li>
        <li>
          Si nos la das, la fecha de tu cumpleaños: solo día y mes, nunca el año.
        </li>
        <li>
          Si pagás una seña online, el comprobante del pago. Los datos de tu
          tarjeta los maneja Mercado Pago: nosotros nunca los vemos.
        </li>
      </ul>

      <h2>Para qué los usamos</h2>
      <ul>
        <li>Para reservar, cambiar o cancelar tu turno.</li>
        <li>
          Para mandarte por WhatsApp el recordatorio del turno, y si se libera
          un horario que esperabas.
        </li>
        <li>
          Después de atenderte, a veces te pedimos que nos dejes una reseña en
          Google. Es opcional.
        </li>
        <li>Si nos diste tu cumpleaños, para saludarte ese día.</li>
      </ul>
      <p>
        No vendemos ni prestamos tus datos, y no te mandamos publicidad de
        otras empresas.
      </p>

      <h2>Con quién se comparten</h2>
      <p>
        Solo con los servicios que hacen funcionar el sistema: el alojamiento
        de la web y la base de datos (Vercel y Supabase, con servidores que
        pueden estar fuera de Argentina), WhatsApp de Meta para los mensajes y
        Mercado Pago si pagás online. Cada uno los usa solo para prestar ese
        servicio.
      </p>

      <h2>En tu celular</h2>
      <p>
        Si tildás &quot;Recordar mis datos en este celular&quot;, tu nombre y
        tu WhatsApp quedan guardados solo en tu navegador, para no tener que
        escribirlos de nuevo. No usamos cookies de publicidad ni de
        seguimiento.
      </p>

      <h2>Cuánto tiempo los guardamos</h2>
      <p>
        Mientras seas cliente del local. Si pasan dos años sin que saques un
        turno, o si nos lo pedís, los borramos.
      </p>

      <h2>Tus derechos</h2>
      <p>
        Podés pedirnos ver tus datos, corregirlos o borrarlos, gratis, cada
        seis meses o antes si tenés un motivo. Escribinos
        {phone ? ` por WhatsApp al ${phone}` : " por WhatsApp"} o pasá por el
        local, y te respondemos en un plazo máximo de 10 días hábiles (5 días
        si es para corregir o borrar).
      </p>
      <p>
        La Agencia de Acceso a la Información Pública, órgano de control de la
        Ley 25.326, atiende las denuncias por incumplimiento de las normas de
        protección de datos personales.
      </p>

      <h2>Seguridad</h2>
      <p>
        La web viaja siempre cifrada (HTTPS). Desde &quot;Mis turnos&quot;
        cualquiera que escriba tu nombre ve el día y la hora de tus próximos
        turnos, pero nunca tu teléfono, y solo se pueden cambiar o cancelar
        desde el celular con el que se sacaron. Solo el equipo del local entra
        a la agenda, con usuario y contraseña, y cada barbero ve solo sus
        turnos.
      </p>
    </>
  );
}

function Terms({ local, phone, config }) {
  const anticipo = Number(config.antelacion_min_horas) || 0;
  const cancelar = Number(config.cancelacion_min_horas) || 0;
  return (
    <>
      <h2>El servicio</h2>
      <p>
        Esta web sirve para sacar, ver, cambiar y cancelar turnos en {local}.
        Sacar un turno es gratis, salvo los servicios que piden una seña.
      </p>

      <h2>Tu turno</h2>
      <ul>
        <li>
          Los turnos se toman con al menos{" "}
          {anticipo === 1 ? "1 hora" : `${anticipo} horas`} de anticipación.
        </li>
        <li>
          Te pedimos que llegues unos minutos antes. Si llegás muy tarde, puede
          que tengamos que reducir el servicio o pasarte a otro horario.
        </li>
        <li>Los precios de la web pueden cambiar sin aviso previo.</li>
        <li>
          Los datos que pongas tienen que ser tuyos y reales: con ellos te
          avisamos del turno.
        </li>
      </ul>

      <h2>Cambios y cancelaciones</h2>
      <p>
        Podés cambiar o cancelar tu turno desde &quot;Mis turnos&quot; hasta{" "}
        {cancelar === 1 ? "1 hora" : `${cancelar} horas`} antes. Después de ese
        plazo, escribinos por WhatsApp{phone ? ` al ${phone}` : ""}.
      </p>

      <h2>Señas</h2>
      <p>
        Algunos servicios largos piden una seña online con Mercado Pago para
        confirmar el turno. La seña se descuenta del precio final. Si cancelás
        dentro del plazo de cancelación, te la devolvemos. Si no venís o
        cancelás fuera de plazo, la seña queda para el local. Si el turno no se
        paga en unos minutos, el horario se libera.
      </p>

      <h2>Mensajes</h2>
      <p>
        Al sacar un turno aceptás que te mandemos por WhatsApp los mensajes del
        turno: el recordatorio y, a veces, el pedido de una reseña. Si no
        querés recibirlos, avisanos.
      </p>

      <h2>Uso de la web</h2>
      <p>
        No está permitido sacar turnos falsos, usar datos de otra persona ni
        intentar entrar a partes de la web que no son públicas. Podemos
        cancelar los turnos que no cumplan esto.
      </p>

      <h2>Defensa del consumidor</h2>
      <p>
        Estos términos se rigen por las leyes de la República Argentina,
        incluida la Ley 24.240 de Defensa del Consumidor. Ante cualquier
        problema, escribinos primero y lo resolvemos.
      </p>
    </>
  );
}
