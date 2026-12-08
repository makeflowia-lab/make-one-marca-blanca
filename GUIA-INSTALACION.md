# Make One · marca blanca — Guía de instalación

Make One diagnostica **un negocio local a la vez** (consultorio, veterinaria, taller, tienda…) y arma un
informe web con evidencia: cómo se ve su sitio en el celular, si se le puede contactar con un toque, qué
tan rápido carga, cómo está frente a su competencia cercana y qué oportunidades tiene. El informe se
comparte por enlace o en PDF, y trae un plan de acción y una propuesta con **tu** marca.

Esta copia viene **sin datos de nadie**: tú pones tu marca, tus llaves y tu base de datos. Es libre: úsala,
cámbiala y adáptala como quieras.

---

## 1. Lo que necesitas

| Qué | Para qué | Costo |
|---|---|---|
| **Node.js 22** o más nuevo | Correr la app en tu computadora | Gratis |
| Cuenta en **GitHub** | Guardar tu copia | Gratis |
| Cuenta en **Neon** (neon.tech) | Base de datos Postgres | Plan gratis |
| Cuenta en **Clerk** (clerk.com) | Inicio de sesión | Plan gratis |
| Cuenta en **Cloudflare** | Publicar la app (Workers) y, si quieres, capturas y PDF | Plan Workers de pago (USD 5/mes) si usas la cola y el contenedor de zonas |
| Un **dominio** propio | Dirección pública de la app y llave de mapas | El de tu proveedor |

Opcionales (se activan desde la pantalla **Configuración** ya dentro de la app):

| Servicio | Qué agrega | Dónde se saca la llave |
|---|---|---|
| **Modelo de IA** (OpenRouter o Vercel AI Gateway) | Lee el texto del sitio y redacta hallazgos | openrouter.ai/keys — puedes elegir el modelo, p. ej. `openai/gpt-4.1-mini` o `google/gemini-2.5-flash` |
| **PageSpeed Insights** (Google) | Velocidad del sitio | developers.google.com/speed/docs/insights/v5/get-started |
| **Cloudflare Browser Run** | Captura del sitio como celular y PDF del informe | dash.cloudflare.com → API Tokens |
| **CARTO Basemaps** | Mapas con calles | carto.com/basemaps/apikey (registra tu dominio) |
| **INEGI · DENUE** | Directorio de negocios de México | inegi.org.mx/servicios/api_denue.html |
| **Correo de envío (Gmail)** | Mandar el informe por correo | myaccount.google.com/apppasswords (contraseña de aplicación) |

---

## 2. Pon tu marca (un solo archivo)

Abre **`src/config/marca.ts`** y cambia cada valor que dice «Tu …»:

| Campo | Ejemplo |
|---|---|
| `empresa` | `"Agencia Sol"` |
| `lema` | `"Marketing digital para negocios locales"` |
| `ciudad` | `"Guadalajara, Jalisco, México"` |
| `sitioWeb` | `"https://agenciasol.com"` |
| `urlApp` | `"https://diagnostico.agenciasol.com"` (sin `/` al final) |
| `dominioMapas` | `"agenciasol.com"` |
| `correoSoporte` | `"soporte@agenciasol.com"` |
| `jurisdiccion` | `"Guadalajara, Jalisco"` |
| `centroMapa` | coordenadas de tu ciudad (búscalas en Google Maps: clic derecho → coordenadas) |
| `ejemploNegocio`, `ejemploBusqueda` | ejemplos con tu ciudad |

Luego abre **`src/shared/lib/prestador.ts`** y pon tus datos legales (nombre o razón social, RFC,
domicilio fiscal y correo). Salen en el **aviso de privacidad** y en los **términos y condiciones**.

> ⚠️ Los textos legales (`src/app/(legal)/`) son un **modelo**. Si eres persona moral, cambia «persona
> física que actúa por su propio derecho». Revísalos con un abogado antes de ofrecer la app.

Por último, en **`wrangler.jsonc`**, cambia `"URL_APP"` por la misma dirección que pusiste en `urlApp`.

---

## 3. Llaves y base de datos (`.env.local`)

1. Copia `.env.example` y llámalo `.env.local`.
2. Llena cada valor:
   - **`DATABASE_URL`**: en Neon crea un proyecto → *Connection string* (la que empieza con `postgresql://`).
   - **`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`** y **`CLERK_SECRET_KEY`**: en Clerk crea una aplicación →
     *API Keys*. Activa el inicio con correo y verificación de correo.
   - **`LLAVE_CIFRADO`**: corre `npm run llave:nueva` y pega lo que salga. **Guárdala bien**: si la pierdes,
     no podrás leer las llaves que guardaste en Configuración.
   - **`FUNDADOR_CORREO`**: tu correo. El primero que entra con él crea tu empresa dentro de la app y queda
     como dueño.
   - **`CORREOS_DUENO`** (opcional): otros correos tuyos que también deben entrar como dueños.
   - **`CORREOS_PERMITIDOS`** (opcional): quién más puede crear su propia organización. Sin ella, solo tú.
     Con `*`, cualquiera con correo verificado (para cuando quieras abrirla a clientes).
   - **`CARTO_API_KEY`** (opcional): tu llave de mapas.

> 🔒 **Nunca subas `.env.local` a GitHub.** Ya está en `.gitignore`.

---

## 4. Correr en tu computadora

```bash
npm ci                # instala dependencias
npm run db:migrate    # crea las tablas en tu base de Neon (esquema make_one)
npm run dev           # abre http://localhost:3000
```

Entra con tu `FUNDADOR_CORREO`. Ve a **Configuración** y agrega los servicios opcionales que quieras
(modelo de IA, PageSpeed, Gmail…). Cada llave se guarda **cifrada** en tu base.

### Cargar negocios (datos abiertos)

La búsqueda de negocios y la competencia salen de datos abiertos:

- **Overture Maps** (todo el mundo): la app carga zonas nuevas sola desde el mapa (en Cloudflare usa el
  contenedor de `cloudflare/zonas/`). También puedes cargarlas a mano:
  `scripts/datos/extraer-overture.py` y luego
  `node --env-file=.env.local scripts/datos/importar-overture.mjs <extracto.json> "Overture <edición>" "<Ciudad>" minLng minLat maxLng maxLat`
- **DENUE de INEGI** (México): descarga el CSV de tu estado en inegi.org.mx/app/descarga y corre
  `node --env-file=.env.local scripts/datos/importar-denue.mjs <archivo.csv> "DENUE 05/2026"`

---

## 5. Publicar en Cloudflare Workers

1. Inicia sesión: `npx wrangler login`
2. Crea la cola de trabajos: `npx wrangler queues create make-one-trabajos`
3. Publica primero el contenedor de zonas (opcional, para cargar zonas desde el mapa):
   ```bash
   cd cloudflare/zonas
   npm ci
   npx wrangler deploy
   cd ../..
   ```
   Si no lo usarás, quita el enlace `ZONAS` de `wrangler.jsonc`.
4. Carga los secretos del Worker (te pide el valor de cada uno):
   ```bash
   npx wrangler secret put DATABASE_URL
   npx wrangler secret put CLERK_SECRET_KEY
   npx wrangler secret put LLAVE_CIFRADO
   npx wrangler secret put FUNDADOR_CORREO
   npx wrangler secret put CORREOS_DUENO
   npx wrangler secret put CARTO_API_KEY
   ```
5. Publica: `npm run cf:deploy` (las variables `NEXT_PUBLIC_*` se toman de tu `.env.local` al compilar).
6. En Cloudflare → Workers → `make-one` → *Settings → Domains & Routes*, agrega tu dominio personalizado
   (el de `urlApp`). En Clerk, agrega ese dominio a la instancia de producción.

---

## 6. Personalizar más (opcional)

- **Nombre del producto**: la app se llama «Make One» en pantallas y textos; cámbialo buscando «Make One»
  en `src/`. No cambies `make_one` (es el nombre del esquema de la base) ni `make-one-trabajos` (la cola)
  salvo que lo cambies en todos lados.
- **Colores y tipografía**: `tailwind.config.ts`, `src/app/globals.css` y `src/app/informe/`.
- **Portada de bienvenida** (animación de 6 s): `src/shared/components/Portada.tsx`. Para quitarla, borra su
  línea en los layouts de `(acceso)` y `(panel)`.
- **Reglas del diagnóstico**: `src/features/analisis/reglas.ts` y `src/features/seo/reglas.ts`.

## 7. Pruebas

```bash
npm run typecheck        # que el código compile
npm run prueba:servidor  # prueba de punta a punta con servicios simulados
```

---

## Licencia

Libre para usar, copiar, modificar y vender servicios con ella. Se entrega «tal cual», sin garantía.
Los datos de DENUE (INEGI) y Overture Maps tienen sus propias licencias: respeta sus citas en el informe.
