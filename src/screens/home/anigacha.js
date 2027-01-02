// PRUEBA TEMPORAL: muestra la guia de AniGacha dentro de la Activity para ver si es viable (falta pedirles permiso).
// Dentro de Discord necesita el URL Mapping  /anigacha -> anigacha.com . Para quitar la prueba: revertir este parche.
import { h, mount } from "../../ui/dom.js";
import { go } from "../../core/state.js";
import { inDiscord } from "../../core/remote.js";

const PAGE = "/kaiju8-thegame/";
const SITE = `https://anigacha.com${PAGE}`;

function openInBrowser() {
  const fallback = () => window.open(SITE, "_blank", "noopener,noreferrer");
  if (inDiscord()) import("../../core/discord.js").then(({ sdk }) => sdk.commands.openExternalLink({ url: SITE }).catch(fallback));
  else fallback();
}

export function anigachaScreen(app) {
  // Sin ``allow-same-origin``: por el proxy la pagina llegaria desde nuestro mismo dominio y sus scripts
  // (y los de sus anuncios) podrian leer los datos de la Activity y la sesion del usuario.
  const frame = h("iframe", { class: "guide-frame", sandbox: "allow-scripts", title: "AniGacha", referrerpolicy: "origin" });
  frame.src = inDiscord() ? `/.proxy/anigacha${PAGE}` : SITE;
  mount(app, h("div", { class: "screen guide" },
    h("header", {},
      h("button", { class: "btn back", title: "Back", onClick: () => go("home") }, "‹"),
      h("h1", {}, "ANIGACHA"),
      h("button", { class: "btn blue mini", onClick: openInBrowser }, "OPEN SITE")),
    h("p", { class: "hint guide-note" }, "Test view · Guide by anigacha.com"),
    frame));
}
