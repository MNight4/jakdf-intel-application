// Icono de carga (public/img/loading_icon.webp): como fondo de las imagenes y videos que aun no llegaron,
// y suelto (``busy()``) junto a los textos de "Loading…".
export const LOADING_ICON = "/img/loading_icon.webp";
if (typeof Image === "function") new Image().src = LOADING_ICON;

/** Mientras ``el`` (<img> o <video>) no cargue, muestra el icono. Si falla del todo, se quita (el logo de fallo lo pone quien llama). */
export function trackLoading(el) {
  if (String(el.getAttribute("src") || "").startsWith("/img/")) return el;    // dibujos propios de la app
  el.classList.add("is-loading");
  const done = () => el.classList.remove("is-loading");
  el.addEventListener(el.tagName === "VIDEO" ? "loadeddata" : "load", done);
  el.addEventListener("error", () => setTimeout(() => {    // puede quedar otra fuente por probar: entonces ya no esta "complete"
    if (el.tagName === "VIDEO" || (el.complete && !el.naturalWidth)) done();
  }, 0));
  return el;
}

export function busy() {
  const img = document.createElement("img");
  img.src = LOADING_ICON; img.alt = ""; img.className = "busy";
  return img;
}
