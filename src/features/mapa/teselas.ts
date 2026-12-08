// Mapa estático con teselas raster de CARTO (Positron) para el informe: sin WebGL, se imprime y sale
// en el PDF. Todo se calcula en un lienzo de W×H unidades que la página escala al ancho disponible.
// No se guarda ninguna imagen: CARTO no permite guardar sus teselas más de 30 días.

const TESELA = 256; // píxeles lógicos por tesela en la proyección web Mercator
const M_POR_PX_Z0 = 156_543.033_92; // metros por píxel en el ecuador a zoom 0

export type PuntoMapa = { clave: string; nombre: string; detalle: string; lat: number; lng: number; mio?: boolean };
type Caja = { x0: number; y0: number; x1: number; y1: number };

export type MapaEstatico = {
  W: number;
  H: number;
  zoom: number;
  teselas: { z: number; x: number; y: number; left: number; top: number; lado: number }[];
  radio: { cx: number; cy: number; r: number };
  // Esquina superior izquierda del recuadro de cada etiqueta, en unidades del lienzo: una colocación
  // para la pantalla y otra para la hoja impresa (más angosta, letra más chica).
  puntos: (PuntoMapa & { x: number; y: number; etiqueta: { x: number; y: number }; etiquetaImpresion: { x: number; y: number } })[];
};

const mundoX = (lng: number, z: number) => ((lng + 180) / 360) * TESELA * 2 ** z;
const mundoY = (lat: number, z: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TESELA * 2 ** z;
};

// Medidas de las etiquetas en píxeles de pantalla. escala = píxeles por unidad del lienzo: en
// computadora el lienzo se ve a ~1,060 px (≈1); en la hoja A4 del PDF a ~640 px (0.64), y ahí la letra
// también es más chica (ver base.css, @media print).
type Medidas = { escala: number; nombre: number; detalle: number; alto: number; pin: number; tallo: number; lado: number };
export const PANTALLA: Medidas = { escala: 1, nombre: 7.4, detalle: 6.6, alto: 42, pin: 13, tallo: 22, lado: 16 };
export const IMPRESION: Medidas = { escala: 0.64, nombre: 6.2, detalle: 5.6, alto: 34, pin: 10, tallo: 16, lado: 12 };

export function mapaEstatico(centro: { lat: number; lng: number }, radioM: number, puntos: PuntoMapa[], W = 1000, H = 460): MapaEstatico {
  // Zoom con el que el anillo del radio ocupa el 80 % del alto del lienzo.
  const rDeseado = H * 0.4;
  const zoom = Math.log2((M_POR_PX_Z0 * Math.cos((centro.lat * Math.PI) / 180) * rDeseado) / radioM);
  const z = Math.max(0, Math.min(18, Math.floor(zoom)));
  const s = 2 ** (zoom - z); // escala de las teselas enteras al zoom fraccionario
  const cx = mundoX(centro.lng, z);
  const cy = mundoY(centro.lat, z);
  const aLienzo = (mx: number, my: number) => ({ x: W / 2 + (mx - cx) * s, y: H / 2 + (my - cy) * s });

  const max = 2 ** z;
  const x0 = Math.floor((cx - W / (2 * s)) / TESELA);
  const x1 = Math.floor((cx + W / (2 * s)) / TESELA);
  const y0 = Math.max(0, Math.floor((cy - H / (2 * s)) / TESELA));
  const y1 = Math.min(max - 1, Math.floor((cy + H / (2 * s)) / TESELA));
  const teselas: MapaEstatico["teselas"] = [];
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const p = aLienzo(tx * TESELA, ty * TESELA);
      teselas.push({ z, x: ((tx % max) + max) % max, y: ty, left: p.x, top: p.y, lado: TESELA * s });
    }
  }

  const r = (radioM / (M_POR_PX_Z0 * Math.cos((centro.lat * Math.PI) / 180) / 2 ** z)) * s;

  const ubicados = puntos.map((p) => ({ p, ...aLienzo(mundoX(p.lng, z), mundoY(p.lat, z)) }));
  const pantalla = colocarEtiquetas(ubicados, PANTALLA, W, H);
  const impresion = colocarEtiquetas(ubicados, IMPRESION, W, H);
  const colocados = ubicados.map(({ p, x, y }) => ({ ...p, x, y, etiqueta: pantalla.get(p.clave)!, etiquetaImpresion: impresion.get(p.clave)! }));
  return { W, H, zoom, teselas, radio: { cx: W / 2, cy: H / 2, r }, puntos: colocados };
}

// Caja de una etiqueta de dos líneas (nombre y detalle) en unidades del lienzo.
export function medidaEtiqueta(p: PuntoMapa, m: Medidas) {
  return { w: (Math.max(p.nombre.length * m.nombre, p.detalle.length * m.detalle) + 20) / m.escala, h: m.alto / m.escala };
}

// Etiquetas sin encimarse: primero se apartan todos los pines; luego cada etiqueta (el negocio
// primero) toma el primer lugar libre junto a su pin, y si no hay, más arriba o más abajo. Cada
// etiqueta lleva la letra de su pin, así que se reconoce aunque quede un poco más lejos.
function colocarEtiquetas(ubicados: { p: PuntoMapa; x: number; y: number }[], m: Medidas, W: number, H: number) {
  const u = (px: number) => px / m.escala;
  const ocupadas: Caja[] = ubicados.map(({ x, y }) => ({ x0: x - u(m.pin), y0: y - u(m.pin), x1: x + u(m.pin), y1: y + u(m.pin) }));
  const dentro = (b: Caja) => b.x0 >= u(4) && b.y0 >= u(4) && b.x1 <= W - u(4) && b.y1 <= H - u(20);
  const choca = (b: Caja) => ocupadas.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  const lugares = new Map<string, { x: number; y: number }>();
  for (const { p, x, y } of [...ubicados].sort((a, b) => Number(Boolean(b.p.mio)) - Number(Boolean(a.p.mio)))) {
    const { w, h } = medidaEtiqueta(p, m);
    const en = (x0: number, y0: number): Caja => ({ x0, y0, x1: x0 + w, y1: y0 + h });
    const t = u(m.tallo), l = u(m.lado);
    const opciones: Caja[] = [];
    for (let paso = 0; paso < 5; paso++) {
      const d = paso * (h + u(6));
      opciones.push(
        en(x - w / 2, y - t - h - d), // arriba, centrada
        en(x + l, y - h / 2 - d), // a la derecha
        en(x - l - w, y - h / 2 - d), // a la izquierda
        en(x - w / 2, y + l + d), // abajo, centrada
        en(x + l, y - h / 2 + d),
        en(x - l - w, y - h / 2 + d),
        en(x - u(10), y - t - h - d), // arriba, hacia la derecha
        en(x + u(10) - w, y - t - h - d), // arriba, hacia la izquierda
      );
    }
    const elegida = opciones.find((b) => dentro(b) && !choca(b)) ?? opciones.find(dentro) ?? opciones[0];
    ocupadas.push(elegida);
    lugares.set(p.clave, { x: elegida.x0, y: elegida.y0 });
  }
  return lugares;
}

// URL de una tesela Positron a doble resolución. Con llave solo en tu dominio de mapas (CARTO valida el
// dominio que la pide); sin llave CARTO responde con marca de agua.
export function urlTesela(t: { z: number; x: number; y: number }, llave: string | null) {
  const sub = "abcd"[(t.x + t.y) % 4];
  const base = `https://${sub}.basemaps.cartocdn.com/light_all/${t.z}/${t.x}/${t.y}@2x.png`;
  return llave ? `${base}?key=${encodeURIComponent(llave)}` : base;
}
