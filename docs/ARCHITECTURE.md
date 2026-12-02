# Arquitectura

Este documento describe cómo está armada Gym Bro, qué decisiones técnicas hay detrás y cuáles son sus límites actuales.

## Vista general

Gym Bro es una aplicación **full-stack con renderizado del lado del servidor** construida sobre TanStack Start. El navegador habla directamente con Supabase para las operaciones CRUD autenticadas; las operaciones que necesitan secretos (la API key de IA) pasan por server functions.

```text
┌─────────────────────────────────────────────────────────────┐
│ Navegador                                                   │
│  React 19 + TanStack Router + TanStack Query + Recharts     │
│  Supabase JS (JWT del usuario)                              │
└───────────────┬─────────────────────────────┬───────────────┘
                │                             │
                │ HTTPS + JWT                 │ server functions
                ▼                             ▼
┌───────────────────────────┐   ┌─────────────────────────────┐
│ Supabase                  │   │ TanStack Start (SSR)        │
│  Auth                     │   │  requireSupabaseAuth        │
│  Postgres + RLS           │   │  buildUserContext           │
│  Migraciones SQL          │   │  gateway de IA              │
└───────────────────────────┘   └──────────────┬──────────────┘
                                               │ HTTPS
                                               ▼
                                  ┌─────────────────────────────┐
                                  │ Gateway compatible OpenAI   │
                                  │ /v1/chat/completions        │
                                  └─────────────────────────────┘
```

## Stack y por qué

| Decisión                      | Motivo                                                                                 |
| ----------------------------- | -------------------------------------------------------------------------------------- |
| **TanStack Start**            | SSR, server functions tipadas y routing file-based en un solo framework.               |
| **Supabase**                  | Postgres real, Auth lista para usar y RLS declarativa, sin mantener un backend propio. |
| **TanStack Query**            | Cache y estados de carga simples para las consultas del cliente.                       |
| **Tailwind + shadcn/ui**      | UI mobile-first consistente sin diseñar un sistema de componentes desde cero.          |
| **Recharts**                  | Gráficos declarativos livianos para peso y repeticiones.                               |
| **Gateway OpenAI-compatible** | Permite cambiar de proveedor o modelo sin tocar la lógica de la app.                   |

## Rutas

| Ruta          | Archivo                                    | Descripción                                     |
| ------------- | ------------------------------------------ | ----------------------------------------------- |
| `/auth`       | `src/routes/auth.tsx`                      | Login y registro con email/contraseña.          |
| `/`           | `src/routes/_authenticated/index.tsx`      | Dashboard: último entreno y pendientes.         |
| `/historial`  | `src/routes/_authenticated/historial.tsx`  | Timeline de sesiones con filtros por acción.    |
| `/ejercicios` | `src/routes/_authenticated/ejercicios.tsx` | Evolución de peso y repeticiones por ejercicio. |
| `/nueva`      | `src/routes/_authenticated/nueva.tsx`      | Alta de una sesión.                             |
| `/sesion/$id` | `src/routes/_authenticated/sesion.$id.tsx` | Edición y borrado de una sesión.                |
| `/importar`   | `src/routes/_authenticated/importar.tsx`   | Importación de texto libre con IA.              |
| `/perfil`     | `src/routes/_authenticated/perfil.tsx`     | Datos personales, peso corporal y modelo de IA. |

El layout `_authenticated/route.tsx` protege las rutas: `beforeLoad` llama a `supabase.auth.getUser()` y redirige a `/auth` si no hay sesión. Ese layout también monta la navegación inferior y el chat flotante.

## Autenticación y autorización

1. El usuario se registra o inicia sesión con Supabase Auth desde el cliente.
2. Supabase persiste la sesión en `localStorage` y renueva el token automáticamente.
3. `attachSupabaseAuth` (middleware cliente de TanStack Start) adjunta `Authorization: Bearer <jwt>` a cada server function.
4. `requireSupabaseAuth` (middleware servidor) valida el token con `supabase.auth.getClaims()` y expone `supabase`, `userId` y `claims` en el contexto.
5. Las consultas directas del cliente también llevan el JWT; Postgres aplica RLS.

Las policies comparan `auth.uid()` con el dueño de la fila:

- `profiles`: `id = auth.uid()`
- `body_weight_logs`: `user_id = auth.uid()`
- `sessions`: `user_id = auth.uid()`
- `session_exercises`: `user_id = auth.uid()`

El trigger `handle_new_user` crea la fila de `profiles` cuando se registra un usuario.

## Modelo de datos

### `profiles`

Datos usados como contexto por el agente y para personalizar la app. `ai_model` guarda el nombre del modelo elegido por el usuario.

### `body_weight_logs`

Un registro por medición, con `logged_on` y `weight_kg`. El perfil mantiene además el peso actual para mostrarlo sin consultar el último log.

### `sessions`

Una sesión de entrenamiento con `day_number`, `session_date`, `title` y `notes`.

### `session_exercises`

Los ejercicios de cada sesión, ordenados por `position`:

- Plan: `planned_sets`, `planned_reps`, `planned_weight_kg`.
- Real: `actual_reps` (`int[]`), `performed`, `notes`.
- Clasificación: `muscle_group` y `action` (enum `exercise_action`).

El enum `exercise_action` tiene cinco valores: `subir_peso`, `bajar_peso`, `mantener`, `cambiar_ejercicio`, `revisar_tecnica`.

## Flujo de IA

### Importación de rutinas

`parseWorkoutText` recibe el texto pegado, toma el modelo del perfil y envía un system prompt con un contrato JSON estricto. El modelo debe devolver solo JSON; el handler extrae el primer objeto con una expresión regular y lo parsea. Si falla, devuelve un error legible.

Luego el cliente convierte ese JSON en un borrador de `SessionForm`. **Nada se guarda hasta que el usuario revisa y confirma.**

### Chat contextual

`askAgent` arma un contexto con:

- Perfil completo.
- Últimos 10 registros de peso corporal.
- Últimas 8 sesiones con sus ejercicios.
- Hasta 30 ejercicios con `action` pendiente.

El system prompt pide respuestas breves en español rioplatense, usando solo los datos disponibles y sin inventar información. El historial de mensajes se recorta a los últimos 20 y cada mensaje a 6000 caracteres.

### Configuración del gateway

- `AI_GATEWAY_URL`: endpoint compatible con OpenAI. Si no se define, se usa un fallback para no romper el entorno de despliegue original.
- `AI_GATEWAY_API_KEY`: clave del gateway. También se acepta la variable histórica del entorno original como fallback.
- `AI_DEFAULT_MODEL`: modelo por defecto si el perfil no tiene uno válido.

La normalización de modelos acepta nombres con o sin prefijo de proveedor (`gemini-3.6-flash` → `google/gemini-3.6-flash`, `gpt-*` → `openai/gpt-*`). Si el nombre no se puede normalizar, se usa el modelo por defecto.

## Manejo de errores

- `src/server.ts` envuelve la entrada SSR y convierte errores catastróficos de h3 en una página HTML legible.
- `src/lib/error-capture.ts` conserva el error original fuera de banda para no perder el stack cuando h3 lo serializa como un 500 genérico.
- Las server functions devuelven mensajes en español para los casos de cuota, rate limit y respuestas inválidas del gateway.
- `src/lib/error-page.ts` renderiza una página de error estática sin depender de React.

## Decisiones y límites

- **Sin tests automatizados todavía.** La verificación actual es manual y con `npm run build`.
- **Sin service role en la app.** La única clave de Supabase que usa el código es la publishable/anon; las operaciones sensibles se apoyan en RLS.
- **Sin roles.** El modelo está pensado para uso personal: cada cuenta ve solo sus datos, pero no hay administración ni equipos.
- **Sin migración masiva de WhatsApp.** El importador procesa un texto por vez y requiere revisión humana.
- **Dependencias de build.** El wrapper de Vite integra TanStack Start, React, Tailwind y Nitro; si se reemplaza, hay que reproducir esa composición y verificar el deploy.
- **Auditoría de dependencias pendiente.** `npm audit` reporta vulnerabilidades en la cadena de TanStack Start y Vite que requieren actualizar versiones mayores; hacerlo implica probar el build y el deploy.

## Verificación local

```bash
npm install
npm run build
npm run dev
```

Para probar contra Supabase local:

```bash
supabase start
supabase db reset   # aplica las migraciones
npm run dev
```

Las variables de `.env.local` deben apuntar a `http://127.0.0.1:54321` y a la publishable key que imprime `supabase status`.
