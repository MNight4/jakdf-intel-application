// Pantalla de carga: furgoneta que entra, espera y se va, con porcentaje y un mensaje que cambia solo; bloquea toda la interfaz mientras dura.
// Los estilos y animaciones estan en loading.css.
// Los mensajes salen de /loading-tips.json (editable sin tocar el codigo); si no se puede leer se usan los de abajo.
import { h } from "./dom.js";

const FALLBACK = ["Deploying units in affected areas...", "Scanning dimensional rifts...."];
let tips = FALLBACK;
let seconds = 10;
let pending = 0;
let overlay = null, tipEl = null, tipTimer = 0, showTimer = 0, hideTimer = 0, lastTip = -1;
const blocked = [];                                  // elementos a los que se les puso ``inert``

const FRAMES = ["/img/loading_van_1.png", "/img/loading_van_2.png"];
if (typeof Image === "function") for (const src of FRAMES) new Image().src = src;

const TICK_MS = 50;
const BOOST_MS = 1200;                               // igual que la animacion ``lboost``
const BOOST_COOLDOWN_MS = 2500;                      // desde que empieza un acelerón hasta que se puede pedir otro
const BOOST_RATE = 2.5;                              // cuanto mas rapido van la calle, las particulas y el vaiven
const ENTER_MS = 800;                                // igual que la animacion ``lenter``
const EXIT_MS = 250;                                 // la furgoneta llega al final de la calle
const FADE_MS = 150;                                 // igual que ``.loading.fade``
let pctEl = null, progressTimer = 0, leaveTimer = 0;
let shown = 0, goal = 0;                             // porcentaje en pantalla y el minimo confirmado por quien carga
let leaving = false;
let exitAnim = null;
let boostTimer = 0, boostReady = 0;
let enteredAt = 0;                                   // cuando termina de entrar la furgoneta

/** Lee los mensajes (una vez, sin bloquear nada). */
export async function loadTips() {
  try {
    const reply = await fetch("/loading-tips.json");
    const json = await reply.json();
    const list = (Array.isArray(json.tips) ? json.tips : []).map((t) => String(t).trim()).filter(Boolean);
    if (list.length) tips = list;
    if (Number(json.seconds) >= 2) seconds = Number(json.seconds);
  } catch { /* se quedan los de siempre */ }
}

function nextTip() {
  if (tips.length > 1) {                             // al azar, sin repetir el anterior
    let i;
    do { i = Math.floor(Math.random() * tips.length); } while (i === lastTip);
    lastTip = i;
  } else lastTip = 0;
  return tips[lastTip];
}

function build() {
  tipEl = h("p", { class: "ltip" });
  pctEl = h("p", { class: "lpct", "aria-hidden": "true" });
  overlay = h("div", { class: "loading", role: "status", "aria-live": "polite", "aria-label": "Loading" },
    pctEl,
    h("div", { class: "lscene" },
      h("div", { class: "lvan" }, h("div", { class: "lboost" }, h("div", { class: "lsway" }, FRAMES.map((src) => h("img", { src, alt: "", draggable: "false" }))))),
      h("div", { class: "lroad" })),
    tipEl);
  overlay.addEventListener("pointerdown", boost);
  document.body.append(overlay);
}

/** Cambia la velocidad de las animaciones en marcha sin que salten (la calle sigue desde donde estaba). */
function setSpeed(rate) {
  const names = ["lroad", "lsway", "lframe-a", "lframe-b"];
  for (const anim of overlay.getAnimations?.({ subtree: true }) || []) {
    if (names.includes(anim.animationName)) anim.updatePlaybackRate(rate);
  }
}

function endBoost() {
  clearTimeout(boostTimer);
  overlay.classList.remove("boost");
  setSpeed(1);
}

/** Easter egg: tocar la pantalla de carga. Solo con la furgoneta ya en el medio, y con enfriamiento. */
function boost() {
  const now = Date.now();
  if (leaving || now < enteredAt || now < boostReady) return;
  boostReady = now + BOOST_COOLDOWN_MS;
  overlay.classList.add("boost");
  setSpeed(BOOST_RATE);
  boostTimer = setTimeout(endBoost, BOOST_MS);
}

let opened = false;                                  // la pantalla esta (o esta a punto de estar) visible

const paint = () => { pctEl.textContent = `${Math.floor(shown)}%`; };

/** Mientras se carga: sigue a ``goal`` y, sin noticias, avanza solo cada vez mas despacio (nunca pasa de 95). */
function creep() {
  const next = shown + Math.max(0, 95 - shown) * 0.012;
  shown = Math.min(99, Math.max(next, shown + (goal - shown) * 0.2));
  paint();
}

function open() {
  opened = true;
  leaving = false;
  clearTimeout(hideTimer);
  clearTimeout(leaveTimer);
  if (!overlay) build();
  overlay.hidden = false;
  overlay.classList.remove("leave", "fade");
  exitAnim?.cancel();
  exitAnim = null;
  endBoost();
  boostReady = 0;
  enteredAt = Date.now() + ENTER_MS;
  shown = 0;
  paint();
  clearInterval(progressTimer);
  progressTimer = setInterval(creep, TICK_MS);
  tipEl.textContent = nextTip();
  clearInterval(tipTimer);
  tipTimer = setInterval(() => { tipEl.textContent = nextTip(); }, seconds * 1000);
  for (const child of document.body.children) {      // nada de lo de abajo se puede tocar ni enfocar
    if (child !== overlay && !child.inert && child.tagName !== "SCRIPT") { child.inert = true; blocked.push(child); }
  }
  requestAnimationFrame(() => { if (opened) overlay.classList.add("show"); });   // si se cerro antes del frame, no mostrarla
}

const release = () => { while (blocked.length) blocked.pop().inert = false; };

/** Quita la pantalla sin animacion de salida (errores). */
function close() {
  opened = false;
  leaving = false;
  clearInterval(tipTimer);
  clearInterval(progressTimer);
  clearTimeout(leaveTimer);
  overlay.classList.remove("show");
  release();
  hideTimer = setTimeout(() => { overlay.hidden = true; }, 220);
}

/** Todo listo: marca 100 y la furgoneta avanza desde donde este y se desvanece al final de la calle. No hace esperar: lo de abajo ya se puede usar. */
function leave() {
  leaving = true;
  clearInterval(progressTimer);
  clearInterval(tipTimer);
  shown = 100;
  paint();
  overlay.classList.add("show", "leave");
  release();
  const van = overlay.querySelector(".lvan");
  const style = getComputedStyle(van);
  const from = { transform: style.transform, opacity: style.opacity };          // puede estar todavia entrando
  const end = -van.parentElement.getBoundingClientRect().width / 2;            // el centro de la furgoneta llega al final de la calle
  if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) exitAnim = van.animate?.([from, { opacity: 1, offset: .45 }, { transform: `translateX(${end}px)`, opacity: 0 }], { duration: EXIT_MS, easing: "ease-in", fill: "forwards" });
  leaveTimer = setTimeout(() => {
    overlay.classList.add("fade");
    leaveTimer = setTimeout(close, FADE_MS);
  }, EXIT_MS);                                        // primero desaparece la furgoneta, despues la pantalla
}

/** Muestra la pantalla de carga. Devuelve la funcion que la quita (varias a la vez: se queda hasta que acaben todas).
 *  ``stop(false)`` = la carga fallo: se quita al momento, sin la salida de la furgoneta.
 *  ``stop.progress(n)`` = ya va al menos por el n %.
 *  ``delay``: ms de espera antes de mostrarla (evita un parpadeo si lo que se carga es instantaneo). */
export function startLoading({ delay = 140 } = {}) {
  let done = false;
  pending++;
  if (pending === 1) {
    clearTimeout(showTimer);
    goal = 0;
    if (delay > 0 && !leaving) showTimer = setTimeout(() => { if (pending > 0) open(); }, delay);
    else open();
  }
  const stop = (ok = true) => {
    if (done) return;
    done = true;
    pending = Math.max(0, pending - 1);
    if (pending === 0) {
      clearTimeout(showTimer);
      if (!opened) return;
      if (ok) leave(); else close();
    }
  };
  stop.progress = (value) => { if (!done) goal = Math.max(goal, Math.min(99, value)); };
  return stop;
}

/** Atajo: ``await withLoading(promesa)``. */
export async function withLoading(promise, options) {
  const stop = startLoading(options);
  try {
    const value = await promise;
    stop();
    return value;
  } catch (err) {
    stop(false);
    throw err;
  }
}

/** Quita la pantalla de carga pase lo que pase (para mostrar un error). */
export function stopAllLoading() {
  pending = 0;
  clearTimeout(showTimer);
  if (opened) close();
}
