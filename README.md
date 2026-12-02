# Gym Bro

**Registrá tus entrenamientos, importá rutinas escritas en WhatsApp y consultá a un agente que conoce tu historial.**

Gym Bro es una aplicación web personal para registrar sesiones de gimnasio sin fricción. Nació de un problema concreto: años de rutinas anotadas como texto suelto en WhatsApp, difíciles de consultar y sin una vista clara de la progresión. La app convierte ese formato libre en datos estructurados, permite editar cada sesión y usa ese historial como contexto para un entrenador con IA.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![TanStack Start](https://img.shields.io/badge/TanStack_Start-1-FF4154?logo=reactquery&logoColor=white)](https://tanstack.com/start)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_+_Auth-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

## Capturas

| Inicio                                                  | Historial                                                | Evolución por ejercicio                                  |
| ------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------- |
| ![Dashboard de Gym Bro](docs/screenshots/dashboard.png) | ![Historial de sesiones](docs/screenshots/historial.png) | ![Gráfico de evolución](docs/screenshots/ejercicios.png) |

| Importar desde WhatsApp                                 | Perfil y peso corporal                                     | Agente IA                                        |
| ------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------ |
| ![Importador de rutinas](docs/screenshots/importar.png) | ![Perfil y evolución de peso](docs/screenshots/perfil.png) | ![Chat del agente](docs/screenshots/chat-ia.png) |

<details>
<summary>Más capturas</summary>

| Acceso                                            | Nueva sesión                                                     |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| ![Pantalla de acceso](docs/screenshots/login.png) | ![Formulario de nueva sesión](docs/screenshots/nueva-sesion.png) |

</details>

## El problema

Registrar entrenamientos en el celular suele durar poco: las apps comerciales piden demasiados taps y las notas de WhatsApp terminan siendo un archivo imposible de analizar. Además, la información queda aislada: no hay forma de preguntar “¿qué peso usé la última vez en press banca?” o “¿qué ejercicios tenía pendientes de revisar?” sin leer todo el historial.

## La propuesta

Gym Bro combina tres piezas:

1. **Registro rápido y estructurado** de sesiones, ejercicios, series, repeticiones reales, notas y una acción sugerida para la próxima vez.
2. **Importación asistida por IA** de rutinas pegadas tal cual se escriben en WhatsApp, con revisión y edición antes de guardar.
3. **Un agente contextual** que recibe el perfil, el historial reciente de peso, las últimas sesiones y los ejercicios pendientes para responder sobre tus propios datos.

## Funcionalidades

- **Autenticación con email y contraseña** mediante Supabase Auth. Cada usuario accede únicamente a sus datos.
- **Dashboard** con el último entrenamiento y los ejercicios que tienen una acción pendiente.
- **Alta, edición y eliminación de sesiones** con día, fecha, título, notas y lista de ejercicios.
- **Detalle por ejercicio**: nombre, grupo muscular, series y repeticiones planificadas, peso, repeticiones reales por serie, notas y estado (`subir peso`, `bajar peso`, `mantener`, `cambiar ejercicio`, `revisar técnica`).
- **Importador de texto** estilo WhatsApp → JSON estructurado mediante IA. El resultado se muestra en el formulario para revisarlo antes de guardar.
- **Historial cronológico** con filtros por acción sugerida.
- **Evolución por ejercicio** con gráfico de peso planificado y promedio de repeticiones reales, más el detalle de cada registro.
- **Perfil** con peso, altura, edad, objetivo, nivel de experiencia, notas y modelo de IA configurable.
- **Historial de peso corporal** con gráfico de evolución.
- **Chat flotante con el agente** disponible en todas las pantallas autenticadas. El agente recibe perfil, últimos 10 registros de peso, últimas 8 sesiones y hasta 30 ejercicios con acción pendiente.
- **Diseño mobile-first** en modo oscuro, pensado para usarse con una mano en el gimnasio.
- **Row Level Security (RLS)** en todas las tablas: las políticas comparan `auth.uid()` con el dueño de cada fila.

## Stack

| Capa            | Tecnología                                                     |
| --------------- | -------------------------------------------------------------- |
| UI              | React 19, TypeScript, Tailwind CSS 4, shadcn/ui y Radix UI     |
| Routing y datos | TanStack Start, TanStack Router, TanStack Query                |
| Gráficos        | Recharts                                                       |
| Backend         | Supabase (Postgres, Auth y RLS)                                |
| IA              | Gateway compatible con OpenAI, invocado solo desde el servidor |
| Build           | Vite 8 + Nitro                                                 |
| Calidad         | ESLint y Prettier                                              |

## Arquitectura

```mermaid
flowchart LR
  U[Browser] -->|SSR + hydration| T[TanStack Start]
  U -->|CRUD con JWT| S[(Supabase Postgres + Auth)]
  T -->|server functions| S
  T -->|server functions| AI[Gateway de IA<br/>compatible con OpenAI]
```

- El **cliente** usa `@supabase/supabase-js` para autenticar y consultar datos. Las políticas RLS se aplican con el JWT del usuario.
- Las **server functions** de TanStack Start validan el token con `requireSupabaseAuth`, construyen el contexto del usuario y llaman al gateway de IA. La API key de IA nunca llega al navegador.
- La **importación** y el **chat** comparten el mismo gateway y el modelo configurado en el perfil.
- La base se versiona con **migraciones SQL** en `supabase/migrations/`.

```mermaid
erDiagram
  profiles ||--o{ body_weight_logs : registra
  profiles ||--o{ sessions : entrena
  sessions ||--o{ session_exercises : contiene

  profiles {
    uuid id PK
    text display_name
    numeric weight_kg
    numeric height_cm
    int age
    text goal
    text experience_level
    text notes
    text ai_model
  }
  body_weight_logs {
    uuid id PK
    uuid user_id FK
    date logged_on
    numeric weight_kg
    text note
  }
  sessions {
    uuid id PK
    uuid user_id FK
    int day_number
    date session_date
    text title
    text notes
  }
  session_exercises {
    uuid id PK
    uuid session_id FK
    uuid user_id FK
    int position
    text name
    text muscle_group
    int planned_sets
    text planned_reps
    numeric planned_weight_kg
    int[] actual_reps
    boolean performed
    text notes
    exercise_action action
  }
```

Más detalle en [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Estructura del proyecto

```text
.
├── docs/
│   ├── ARCHITECTURE.md
│   └── screenshots/
├── public/
├── src/
│   ├── components/          # UI, formulario de sesión y chat
│   ├── integrations/
│   │   └── supabase/        # cliente, middleware de auth y tipos
│   ├── lib/                 # IA, helpers de entrenamiento y errores
│   ├── routes/              # rutas file-based de TanStack Start
│   ├── router.tsx
│   ├── server.ts            # entrada SSR con manejo de errores
│   └── start.ts             # middlewares de CSRF y auth
├── supabase/
│   ├── config.toml
│   └── migrations/          # esquema, RLS y triggers
├── .env.example
├── package.json
└── vite.config.ts
```

## Puesta en marcha

### Requisitos

- Node.js 22 o superior
- npm 10 o superior
- Una cuenta de [Supabase](https://supabase.com) (o Supabase CLI + Docker para desarrollo local)
- Una API key de un gateway de IA compatible con OpenAI (opcional para levantar la app; necesaria para importar y chatear)

### 1. Clonar e instalar

```bash
git clone https://github.com/mati-cell/gym-bro.git
cd gym-bro
npm install
```

### 2. Configurar variables de entorno

```bash
cp .env.example .env.local
```

Completá `.env.local` con la URL y la publishable key de tu proyecto de Supabase. El archivo `.env.example` documenta todas las variables.

| Variable                        | Obligatoria | Descripción                                                                                                            |
| ------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`                  | Sí          | URL del proyecto de Supabase (server-side).                                                                            |
| `SUPABASE_PUBLISHABLE_KEY`      | Sí          | Publishable/anon key (server-side).                                                                                    |
| `VITE_SUPABASE_URL`             | Sí          | La misma URL para el cliente.                                                                                          |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Sí          | La misma publishable key para el cliente.                                                                              |
| `AI_GATEWAY_URL`                | No          | Endpoint `/chat/completions` compatible con OpenAI. Si se omite, se usa el gateway del entorno de despliegue original. |
| `AI_GATEWAY_API_KEY`            | Para IA     | API key del gateway. Solo se lee en el servidor.                                                                       |
| `AI_DEFAULT_MODEL`              | No          | Modelo por defecto cuando el perfil no tiene uno válido.                                                               |

> La publishable key de Supabase está diseñada para exponerse en el navegador; la seguridad real la aportan las políticas RLS. **Nunca** pongas una `service_role` key en variables `VITE_*` ni en el cliente.

### 3. Crear el esquema de la base

Con Supabase CLI:

```bash
supabase link --project-ref <tu-project-ref>
supabase db push
```

También podés ejecutar los archivos de `supabase/migrations/` en orden desde el SQL Editor de Supabase.

Las migraciones crean las tablas `profiles`, `body_weight_logs`, `sessions` y `session_exercises`, sus políticas RLS, índices y triggers. Al registrarse un usuario, un trigger crea su fila en `profiles`.

### 4. Configurar la IA (opcional)

Definí en `.env.local`:

```env
AI_GATEWAY_URL="https://tu-gateway.example.com/v1/chat/completions"
AI_GATEWAY_API_KEY="tu-api-key"
```

El modelo se elige desde **Perfil → Modelo de IA**. El nombre debe existir en el gateway configurado.

### 5. Ejecutar

```bash
npm run dev
```

La app queda disponible en `http://localhost:8080`.

### Scripts

| Comando           | Descripción                        |
| ----------------- | ---------------------------------- |
| `npm run dev`     | Servidor de desarrollo con HMR.    |
| `npm run build`   | Build de producción.               |
| `npm run preview` | Sirve el build generado.           |
| `npm run lint`    | ESLint + Prettier.                 |
| `npm run format`  | Formatea el proyecto con Prettier. |

## Seguridad

- Todas las tablas tienen **RLS habilitado** y políticas que limitan cada fila al usuario autenticado.
- Las server functions validan el JWT con `requireSupabaseAuth` antes de consultar datos o llamar a la IA.
- La API key del gateway de IA se lee solo en el servidor (`process.env`); no se incluye en el bundle del cliente.
- El middleware de CSRF de TanStack Start protege las server functions.
- `.env` y `.env.local` están fuera del repositorio; solo se versiona `.env.example` con placeholders.
- No se usa la `service_role` key en la aplicación.

## Estado del proyecto

Gym Bro es un **MVP funcional para uso personal**, probado manualmente en escritorio y en viewport móvil.

- ✅ Build de producción verificado con `npm run build`.
- ✅ Flujo de login, alta/edición de sesiones, historial, gráficos y perfil probado contra una instancia local de Supabase.
- ⚠️ No hay tests automatizados ni pipeline de CI todavía.
- ⚠️ La importación y el chat requieren un gateway de IA configurado; no se ejecutaron en la verificación local sin una API key.
- ⚠️ El proyecto no está preparado para multiusuario público: no hay roles, invitaciones ni moderación.

### Próximos pasos

- Tests unitarios para los helpers de entrenamiento y tests de integración para las server functions.
- CI con lint, typecheck y build.
- Exportación de historial (CSV/JSON) y backups.
- PWA/offline para registrar series sin conexión.
- Migración de datos históricos de WhatsApp en lote.

## Autor

**Matías Ribco** — [github.com/mati-cell](https://github.com/mati-cell)

Proyecto personal de entrenamiento y portfolio full-stack.
