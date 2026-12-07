-- Llamadas en frío con el agente de voz (ElevenLabs), desde el 6 dic 2026.
--
-- Ejecutar una sola vez en el SQL editor del dashboard de Supabase, ANTES de
-- desplegar el código que la usa (app/api/llamadas, app/admin/llamadas).
--
-- Dos tablas:
--  - prospectos_llamadas: un negocio por fila, con su estado y cuándo toca
--    volver a llamarlo. Es lo que antes era el Excel de Emiliano.
--  - llamadas: cada intento, con el resumen que deja ElevenLabs. Es el
--    historial: el prospecto guarda solo el último.
--
-- Los teléfonos son los PÚBLICOS del negocio en Google Maps, no de personas.
-- El resumen y la transcripción son datos de quien contestó: ver la política
-- de privacidad (ElevenLabs los borra a los 6 meses si así se configura).

create table prospectos_llamadas (
  id bigint generated always as identity primary key,
  negocio text not null,
  tipo text not null,            -- 'Restaurante', 'Barbería', 'Veterinaria'...
  ciudad text,
  direccion text,
  -- E.164, solo el que se marca: +573104317535 o +576063563258.
  telefono text not null unique check (telefono ~ '^\+57\d{10}$'),
  opiniones integer,
  calificacion numeric(2,1),
  oferta text,                   -- qué ofrecerle, como en el Excel
  nota_previa text,              -- lo que hay que saber antes de llamar
  estado text not null default 'pendiente' check (estado in (
    'pendiente',        -- nunca se ha llamado
    'en_cola',          -- va en una tanda que ElevenLabs todavía no termina
    'no_contesto',      -- no contestó / ocupado / buzón: se reintenta
    'volver_a_llamar',  -- contestaron pero no estaba el encargado
    'pidio_muestra',    -- hay que mandarle el WhatsApp con la muestra
    'interesado',       -- quiere hablar con una persona de CES
    'whatsapp_enviado', -- Samuel ya le mandó el WhatsApp desde el panel
    'no_interesado',    -- no se vuelve a llamar
    'sin_respuesta',    -- se agotaron los intentos: queda para WhatsApp a mano
    'numero_malo',      -- número equivocado o de otro negocio
    'pausado'           -- sacado de la cola a mano
  )),
  intentos integer not null default 0,
  proxima_llamada timestamptz,   -- null = no se llama sola
  ultima_llamada timestamptz,
  contacto text,                 -- con quién habló el agente
  whatsapp text,                 -- a dónde mandar la muestra (E.164 sin +)
  mejor_momento text,            -- "después de las 10", "el lunes"...
  ultimo_resumen text,
  tanda text,                    -- id de la tanda de ElevenLabs en curso
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table llamadas (
  id bigint generated always as identity primary key,
  prospecto_id bigint references prospectos_llamadas(id) on delete cascade,
  conversation_id text unique,   -- de ElevenLabs: el webhook puede llegar dos veces
  fecha timestamptz not null default now(),
  duracion_seg integer,
  resultado text,
  resumen text,
  datos jsonb                    -- lo que el agente recogió, tal cual
);

create index prospectos_llamadas_cola on prospectos_llamadas (estado, proxima_llamada);
create index llamadas_prospecto on llamadas (prospecto_id, fecha desc);

-- Igual que las demás tablas: solo la llave secreta (server-side), nunca la
-- publicable. Sin estos GRANT todo falla con "permission denied".
alter table prospectos_llamadas enable row level security;
alter table llamadas enable row level security;
grant select, insert, update, delete on table prospectos_llamadas to service_role;
grant select, insert, update, delete on table llamadas to service_role;
