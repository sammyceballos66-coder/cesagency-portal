-- Bot de WhatsApp "Reservas CES": un solo número para todos los negocios de
-- CES. Ver lib/reservas/ y AGENTS.md ("Bot de reservas por WhatsApp").
--
-- Separado de whatsapp_conversations a propósito: esa es del agente que le
-- VENDE a CES; esta es de los clientes de nuestros clientes reservando cita.
-- Aquí CES es encargado de los datos, no responsable (ver /privacidad).

-- Una fila por número de WhatsApp: con qué negocio está hablando y lo último
-- que se dijo (solo texto, sin las herramientas: ver lib/reservas/agente.ts).
create table if not exists reservas_conversaciones (
  telefono text primary key,               -- como lo entrega Meta: 573001234567
  negocio text,                            -- slug de lib/reservas/negocios.ts; null = no sabemos aún
  nombre_whatsapp text,                    -- el nombre de perfil que muestra WhatsApp
  mensajes jsonb not null default '[]'::jsonb,
  actualizado_en timestamptz not null default now()
);

-- Meta reintenta el mismo aviso si no le contestamos a tiempo. El id del
-- mensaje es único: si el insert choca, ya se atendió y no se responde dos
-- veces (ni se reserva dos veces).
create table if not exists reservas_mensajes_vistos (
  id text primary key,
  recibido_en timestamptz not null default now()
);

alter table reservas_conversaciones enable row level security;
alter table reservas_mensajes_vistos enable row level security;

-- Sin esto la app recibe "permission denied" como un error vacío.
grant select, insert, update, delete on public.reservas_conversaciones to service_role;
grant select, insert, update, delete on public.reservas_mensajes_vistos to service_role;
