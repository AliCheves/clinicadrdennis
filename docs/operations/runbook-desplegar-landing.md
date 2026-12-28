---
title: Runbook — Desplegar la landing en Vercel
status: en-curso
scope: despliegue de la landing pública (Fase 0)
last_updated: 2026-12-28
---

# Runbook — Desplegar la landing en Vercel

Pasos para que Alí conecte el repositorio desde su cuenta de Vercel y obtenga la URL `*.vercel.app` para la revisión de Meta (decisión D6 de [[fase-0-auditoria]]). Ninguna sesión de Claude Code despliega.

> **Vercel Hobby es solo para uso no comercial.** Sirve como paso temporal para la revisión de Meta. **Antes de atender pacientes reales** hay que pasar a Vercel Pro u otro host. El código no depende de Vercel: es una app Next.js estándar (`npm run build` y `npm run start`) que corre en cualquier host con Node 24.

## Antes de desplegar

- [ ] El PR de la Fase 0 está fusionado en `main` y CI pasó.
- [ ] Revisaste `src/config/content/clinic.ts`. Lo normal es desplegar primero con todo en `confirmado: false`: la página muestra "Información en actualización" y lleva `noindex`.
- [ ] Si el doctor ya confirmó nombre, especialidad, dirección y horario, márcalos `confirmado: true` en un commit propio, por PR. Teléfono y WhatsApp siguen en `false` hasta resolver [[0011-numero-whatsapp-coexistencia]].

## Estado

Hecho el 2026-11-25:

- Proyecto `clinicadrdennis`, conectado a `AliCheves/clinicadrdennis`, rama `main`, Node 24.x.
- Variable en producción: `NEXT_PUBLIC_SITE_URL` (2026-12-28).
- URL de producción: `https://drdennisflores.com`. `https://clinicadrdennis.vercel.app` sigue funcionando.

Cada fusión a `main` despliega sola.

> **Cuidado al importar.** Si Vercel ofrece "Clone" o crear un repositorio nuevo, **no** lo aceptes: crea una copia del código en otro repositorio y los cambios de `clinicadrdennis` dejan de desplegarse. El 2026-11-25 pasó así: se creó `AliCheves/dashdrdennis` como copia. Se corrigió renombrando el proyecto y conectándolo al repositorio correcto. Si el repositorio no aparece al importar, dale acceso en GitHub → Settings → Applications → Vercel → **Configure** → Repository access.

## Dominio

`drdennisflores.com`, conectado el 2026-12-28. El DNS se administra en Porkbun:

| Nombre | Tipo | Valor |
|---|---|---|
| raíz | A | `216.198.79.1` |
| `www` | CNAME | `f106d81ce9664f36.vercel-dns-017.com` |

`www` redirige a la raíz (308). No borrar los MX ni el TXT de SPF de la raíz: son el reenvío de correo de Porkbun.

## Conectar el repositorio

1. En vercel.com, con tu cuenta: **Add New → Project → Import Git Repository** → `AliCheves/clinicadrdennis`.
2. Framework: Next.js (se detecta solo). Directorio raíz: `/`. Comandos por defecto (`npm install`, `npm run build`).
3. Node.js: 24.x en **Settings → General → Node.js Version**, igual que `.nvmrc`.
4. Variables de entorno: **ninguna**. La landing no usa variables; no copies `.env.example`.
5. Rama de producción: `main`. Las vistas previas de PR pueden quedar activas.
6. Deploy.

## Después de desplegar

- [ ] Abrir `https://<proyecto>.vercel.app/`, `/privacidad` y `/terminos` en el celular: cargan, no hay scroll horizontal y se ve el aviso de borrador.
- [ ] Ver el código fuente de la página y confirmar que tiene `<meta name="robots" content="noindex, nofollow">` mientras falten datos.
- [ ] En **Settings → Analytics / Speed Insights**: dejarlos **apagados** (la landing promete no usar analítica).
- [ ] Anotar la URL en [[environments-and-accounts]] (fila "Hosting de la aplicación") y en [[runbook-meta-whatsapp-setup]].
- [ ] **No sirve la URL `*.vercel.app` para verificar el negocio** (Meta la rechazó el 2026-12-28): hace falta dominio propio, [[runbook-activar-bot]] § 0. Con el dominio, usar la URL en Meta: "Editar información del negocio" → sitio web. La política de privacidad es `https://drdennisflores.com/privacidad`.
- [ ] Entrada en [[CHANGELOG]].

## Más adelante

- Confirmar a nombre de quién está registrado el dominio y renovarlo antes del 2027-12-28.
- Antes del piloto con pacientes reales ([[README-planes]], Fase 3): migrar a Pro u otro host y revisar [[0002-runtime-del-backend]].

## Conexiones

- [[landing]]
- [[environments-and-accounts]]
- [[runbook-meta-whatsapp-setup]]
- [[fase-0-cimientos]]
- [[0002-runtime-del-backend]]
