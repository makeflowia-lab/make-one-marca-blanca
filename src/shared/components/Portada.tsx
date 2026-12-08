'use client';

// Portada de la casa (tu empresa): la misma en todos los productos, con el nombre de cada uno.
// Se muestra 6 segundos al abrir el sitio y se retira; debajo está la aplicación de siempre, intacta.
// Es una pieza suelta: trae sus propios estilos y tipografía y no depende del diseño del producto.
// Va en el acceso y en el panel, no en el informe público que se entrega al cliente.
// Para quitarla basta borrar su línea en esos dos layouts.
import { useCallback, useEffect, useState } from 'react';
import { IBM_Plex_Sans, IBM_Plex_Sans_Condensed } from 'next/font/google';
import { MARCA } from '@/config/marca';

const condensada = IBM_Plex_Sans_Condensed({ subsets: ['latin'], weight: ['600'], display: 'swap' });
const texto = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400'], display: 'swap' });

const SEGUNDOS = 6;
const SALIDA_MS = 450;
/** Una vez por pestaña: recargar o navegar dentro del sitio no la repite. */
const CLAVE = 'makeflow:portada';

const ESTILOS = `
.mf-portada{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:#f4f5f4;color:#16191a;cursor:pointer;transition:opacity ${SALIDA_MS}ms ease}
.mf-portada[data-fase="saliendo"]{opacity:0;pointer-events:none}
.mf-portada-cab{flex:none;display:flex;align-items:center;height:64px;padding:0 20px;border-bottom:1px solid #d0d2d1}
.mf-portada-rotulo{font-size:12.5px;line-height:16px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#595b5b}
.mf-portada-centro{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;width:100%;max-width:1120px;margin:0 auto;padding:clamp(20px,5vh,56px) 32px;box-sizing:border-box}
.mf-portada-marca{position:relative;align-self:flex-start}
.mf-portada-esq{position:absolute;width:20px;height:20px;border:0 solid #16191a;animation:mf-aparece .9s cubic-bezier(.16,1,.3,1) .5s both}
.mf-portada-esq-a{left:-20px;top:-16px;border-left-width:1px;border-top-width:1px}
.mf-portada-esq-b{right:-20px;bottom:-16px;border-right-width:1px;border-bottom-width:1px}
.mf-portada-titulo{display:flex;flex-wrap:wrap;column-gap:.3em;margin:0;font-size:clamp(44px,min(8.5vw,13vh),112px);font-weight:600;line-height:1;letter-spacing:.04em;text-transform:uppercase}
.mf-portada-palabra{display:inline-flex;overflow:hidden;white-space:nowrap}
.mf-portada-letra{display:inline-block;animation:mf-letra .9s cubic-bezier(.16,1,.3,1) both}
.mf-portada-lema{margin:clamp(14px,3vh,32px) 0 0;max-width:52ch;font-size:clamp(16px,2.3vh,20px);line-height:1.6;color:#47494a;animation:mf-sube .7s cubic-bezier(.16,1,.3,1) .45s both}
.mf-portada-avance{position:absolute;left:0;bottom:0;height:2px;width:100%;background:#1f6f6a;transform-origin:left;animation:mf-avanza ${SEGUNDOS}s linear both}
@keyframes mf-aparece{from{opacity:0}}
@keyframes mf-sube{from{opacity:0;transform:translateY(12px)}}
@keyframes mf-letra{from{transform:translateY(105%)}}
@keyframes mf-avanza{from{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.mf-portada,.mf-portada *{animation-duration:.001ms!important;transition-duration:.001ms!important}}
`;

// Antes de pintar: si esta pestaña ya la vio, no aparece ni un instante.
const YA_VISTA = `try{if(sessionStorage.getItem('${CLAVE}')==='1')document.currentScript.previousElementSibling.style.display='none'}catch(e){}`;

type Props = {
  /** Nombre del producto, sin guion: "Make Guard". */
  nombre: string;
  /** Qué es, en pocas palabras: va arriba, junto al nombre de la casa. */
  descriptor: string;
  /** Una o dos frases bajo el nombre. */
  lema: string;
};

export function Portada({ nombre, descriptor, lema }: Props) {
  const [fase, setFase] = useState<'visible' | 'saliendo' | 'fuera'>('visible');

  const salir = useCallback(() => {
    setFase(actual => (actual === 'visible' ? 'saliendo' : actual));
    try {
      sessionStorage.setItem(CLAVE, '1');
    } catch {
      // Sin almacenamiento (modo privado estricto): la próxima vez se vuelve a mostrar.
    }
  }, []);

  useEffect(() => {
    let vista = false;
    try {
      vista = sessionStorage.getItem(CLAVE) === '1';
    } catch {
      // Sin almacenamiento: se muestra y ya.
    }
    if (vista) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- depende de sessionStorage, que no existe en el servidor
      setFase('fuera');
      return;
    }
    const fin = setTimeout(salir, SEGUNDOS * 1000);
    // Quien no quiera esperar entra con una tecla o un clic.
    window.addEventListener('keydown', salir, { once: true });
    return () => {
      clearTimeout(fin);
      window.removeEventListener('keydown', salir);
    };
  }, [salir]);

  useEffect(() => {
    if (fase !== 'saliendo') return;
    const fuera = setTimeout(() => setFase('fuera'), SALIDA_MS);
    return () => clearTimeout(fuera);
  }, [fase]);

  if (fase === 'fuera') return null;

  const palabras = nombre.split(' ');
  /** Cuántas letras van antes de cada palabra: las letras entran una tras otra, de izquierda a derecha. */
  const antes = palabras.map((_, p) => palabras.slice(0, p).join('').length);
  return (
    <>
      <div className={`mf-portada ${texto.className}`} data-fase={fase} aria-hidden suppressHydrationWarning onClick={salir}>
        <style>{ESTILOS}</style>
        <div className="mf-portada-cab">
          <span className={`mf-portada-rotulo ${condensada.className}`}>{MARCA.empresa} · {descriptor}</span>
        </div>
        <div className="mf-portada-centro">
          <div className="mf-portada-marca">
            <span className="mf-portada-esq mf-portada-esq-a" />
            <span className="mf-portada-esq mf-portada-esq-b" />
            <p className={`mf-portada-titulo ${condensada.className}`}>
              {palabras.map((palabra, p) => (
                <span key={p} className="mf-portada-palabra">
                  {palabra.split('').map((caracter, i) => (
                    <span key={i} className="mf-portada-letra" style={{ animationDelay: `${60 * (antes[p] + i)}ms` }}>
                      {caracter}
                    </span>
                  ))}
                </span>
              ))}
            </p>
          </div>
          <p className="mf-portada-lema">{lema}</p>
        </div>
        <span className="mf-portada-avance" />
      </div>
      <script dangerouslySetInnerHTML={{ __html: YA_VISTA }} />
    </>
  );
}
