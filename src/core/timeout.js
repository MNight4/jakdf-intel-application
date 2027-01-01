// Ninguna espera es infinita: si ``promise`` no responde en ``ms``, falla con un error que dice que fue lo que se quedo colgado.
export function withTimeout(promise, ms, what) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} did not respond after ${Math.round(ms / 1000)} s. Close the Activity and open it again.`)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}
