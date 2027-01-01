import { DiscordSDK } from "@discord/embedded-app-sdk";
import { withTimeout } from "./timeout.js";

const clientId = import.meta.env.VITE_DISCORD_CLIENT_ID;
export const sdk = new DiscordSDK(clientId);

/** "Reload Activity" deja ``document.referrer`` en la propia Activity. El SDK lo usa como targetOrigin
 *  del handshake y el navegador tira el postMessage: ``ready()`` no contesta nunca. Si el referrer ya es
 *  Discord no se reenvia: un segundo handshake en un iframe sano lo rompe. */
function retargetHandshake() {
  const origin = sdk.sourceOrigin;
  if (typeof origin !== "string" || origin === "*") return;
  let host = "";
  try { host = new URL(origin).hostname; } catch { /* referrer que no es una URL: reintentar abierto */ }
  if (host === "discord.com" || host.endsWith(".discord.com") || host === "discordapp.com" || host.endsWith(".discordapp.com") || host === "staging.discord.co") return;
  sdk.sourceOrigin = "*";
  sdk.handshake();
}

/** Abre sesion con Discord. Devuelve { token, user } (user: id, username, global_name, avatar). */
export async function login() {
  retargetHandshake();
  await withTimeout(sdk.ready(), 20_000, "Discord");
  let code;
  try {
    ({ code } = await withTimeout(sdk.commands.authorize({
      client_id: clientId,
      response_type: "code",
      state: "",
      prompt: "none",
      scope: ["identify"],
    }), 60_000, "Discord authorize"));             // margen amplio: Discord puede pedir permiso al usuario
  } catch (err) {
    throw wrapped("Discord authorization failed", err);
  }
  const reply = await withTimeout(fetch("/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  }), 20_000, "The sign-in server");
  if (!reply.ok) {
    const body = await reply.json().catch(() => ({}));
    throw new Error(`Could not sign in (the server rejected the Discord code${body.detail ? `: ${body.detail}` : `, HTTP ${reply.status}`})`);
  }
  const { access_token } = await withTimeout(reply.json(), 20_000, "The sign-in server");
  let auth;
  try {
    auth = await withTimeout(sdk.commands.authenticate({ access_token }), 20_000, "Discord authenticate");
  } catch (err) {
    throw wrapped("Discord authentication failed", err);
  }
  if (!auth) throw new Error("Discord rejected the authentication");
  return { token: access_token, user: auth.user };
}

/** Error con contexto: el SDK de Discord suele lanzar objetos ({ code, message }) y no instancias de Error. */
function wrapped(context, err) {
  const detail = typeof err === "string" ? err : err?.message || err?.error || (err ? JSON.stringify(err) : "");
  const code = err && typeof err === "object" && err.code != null ? ` (code ${err.code})` : "";
  return new Error(`${context}${code}${detail ? `: ${detail}` : ""}`);
}

/** Avisa cuando Discord cambia el modo de la ventana: 0 = enfocada, 1 = minimizada (PiP), 2 = cuadricula. */
export async function watchLayoutMode(callback) {
  try {
    await sdk.subscribe("ACTIVITY_LAYOUT_MODE_UPDATE", (event) => callback(Number(event?.layout_mode)));
  } catch (err) {
    console.warn("No se pudo suscribir al modo de la ventana:", err);
  }
}
