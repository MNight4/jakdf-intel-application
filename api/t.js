// POST /api/t  { tool: "squad" | "profile" | "calendar" | "articles" }  -> 204
// Telemetria anonima: suma 1 al contador de esa herramienta en la hora actual (un solo comando Redis).
// Solo responde a usuarios autenticados con Discord (el mismo token que el resto de la API); el ID del usuario se usa
// unicamente para comprobar la sesion y frenar repeticiones en memoria: nunca se envia ni se guarda en Upstash.
//
// Variables de entorno (Vercel): UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN (token "Standard").
// Si falta alguna, la telemetria queda apagada.
import { requireUser } from "./_lib/auth.js";
import { hourKey, parseToolEvent } from "../shared/telemetryEvents.js";

const lastSeen = new Map();             // `${usuario}:${herramienta}` -> instante (solo en memoria, por instancia)
const MIN_GAP_MS = 2000;                // mas de un aviso por herramienta cada 2 s del mismo usuario no cuenta

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    console.error("telemetry off: faltan UPSTASH_REDIS_REST_URL o UPSTASH_REDIS_REST_TOKEN");
    res.setHeader("X-Telemetry", "off");
    return res.status(204).end();
  }

  const me = await requireUser(req, res);   // 401 si falta el token de Discord o no es valido
  if (!me) return;

  const event = parseToolEvent(req.body);
  if (!event) return res.status(400).end();

  const now = Date.now();
  const marker = `${me.id}:${event.tool}`;
  if (now - (lastSeen.get(marker) || 0) < MIN_GAP_MS) {
    res.setHeader("X-Telemetry", "throttled");
    return res.status(204).end();
  }
  if (lastSeen.size > 500) lastSeen.clear();
  lastSeen.set(marker, now);

  // X-Telemetry (solo diagnostico, sin datos): sent | off | throttled | up-<codigo> | error
  // Los fallos van al log del Worker (Observability). Nunca se registra la URL, el token ni el usuario.
  let state = "sent";
  try {
    if (!url.startsWith("https://")) throw new TypeError("UPSTASH_REDIS_REST_URL debe ser la URL REST https://, no rediss://");
    const reply = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["HINCRBY", hourKey(), event.tool, 1]),
      signal: AbortSignal.timeout(3000),
    });
    if (!reply.ok) {
      state = `up-${reply.status}`;
      console.error(`telemetry: Upstash respondio ${reply.status}`);
    }
  } catch (err) {
    state = "error";                         // la telemetria nunca debe afectar a la Activity
    // El mensaje de fetch puede incluir la URL con su contraseña: solo se registra el texto propio o el tipo de error.
    console.error("telemetry:", url.startsWith("https://") ? err?.name : err.message);
  }
  res.setHeader("X-Telemetry", state);
  return res.status(204).end();
}
