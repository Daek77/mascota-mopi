// Cliente de la API. En local (localhost) usa wrangler dev; publicado, el Worker de Cloudflare.
const API = ['localhost', '127.0.0.1'].includes(location.hostname)
  ? 'http://localhost:8787'
  : 'https://mascota-mopi-api.pablo-urrialde.workers.dev';

const TIEMPO_MAX = 8000; // ms: con los bloqueos de los partidos la conexión se queda colgada

export class ErrorApi extends Error {
  constructor(mensaje, { status = 0, sinConexion = false } = {}) {
    super(mensaje);
    this.status = status;
    this.sinConexion = sinConexion;
  }
}

async function pedir(ruta, { metodo = 'GET', pin, cuerpo } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIEMPO_MAX);
  const headers = {};
  if (pin) headers['X-PIN'] = pin;
  if (cuerpo) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(API + ruta, { method: metodo, headers, body: cuerpo && JSON.stringify(cuerpo), signal: ctl.signal });
  } catch {
    throw new ErrorApi('No hay conexión con Mopi ahora mismo', { sinConexion: true });
  } finally {
    clearTimeout(t);
  }
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new ErrorApi(datos.error || `Error ${res.status}`, { status: res.status });
  return datos;
}

export const api = {
  estado: () => pedir('/estado'),
  rol: pin => pedir('/rol', { pin }),
  eventos: pin => pedir('/eventos', { pin }),
  accion: (pin, tipo, datos = {}, fecha) => pedir('/accion', { metodo: 'POST', pin, cuerpo: { tipo, datos, fecha } }),
};
