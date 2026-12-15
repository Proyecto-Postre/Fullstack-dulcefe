# Playbook de Operaciones, Resiliencia y Observabilidad — Dulce Fe

**Versión:** 1.0.0 (Enterprise)  
**Fecha de Emisión:** 2026-09-06  
**Referencia SSOT:** `docs/03 - Arquitectura & UI/architecture-refactor-plan.md` (§10.7, §10.8, §15, §20.4 V44)  
**Destino de Infraestructura:** Vercel (Frontend & Serverless Nitro) + Supabase (PostgreSQL 15, Auth, Storage)  

---

## 1. Matriz de Variables de Entorno y Configuración

Toda variable debe gestionarse a través del panel de configuración de Vercel y el archivo local `.env`. En el panel de Vercel, es **estrictamente obligatorio** habilitar cada variable para los 3 ámbitos: **Production**, **Preview** y **Development** (evita caídas en Pull Requests o ramas de desarrollo).

| Variable | Descripción | Ámbito / Nivel | Local | Preview / Staging | Producción |
|---|---|---|---|---|---|
| `SUPABASE_URL` | URL de la instancia Supabase | Público / Runtime | `http://127.0.0.1:54321` | `https://[staging].supabase.co` | `https://rklxfrwzuwjvnfcdhmei.supabase.co` |
| `SUPABASE_KEY` | Llave anónima (`anon_key`) con RLS | Público / Frontend | Token local generado | Token staging anon | Token producción anon |
| `SUPABASE_SERVICE_ROLE_KEY` | Llave de administración con bypass RLS | **Estrictamente Privado** | Token local service | Token staging service | Token producción service |
| `NUXT_PUBLIC_WHATSAPP_NUMBER` | Teléfono oficial de confirmación | Público / Cliente | `51998265700` | `51998265700` | `51998265700` |
| `NUXT_PUBLIC_SITE_URL` | Dominio base para Origin, CORS y correos | Público / Runtime | `http://localhost:3000` | Autodetectado por `VERCEL_URL` | `https://dulcefe.vercel.app` |
| `APP_ENV` | Entorno explícito de la aplicación | Privado / Server | `development` | `preview` | `production` |
| `RESEND_API_KEY` | Clave API para despacho de correos transaccionales vía Resend | **Estrictamente Privado** | Token de pruebas `re_...` | Token `re_...` | Token producción `re_...` |
| `ADMIN_NOTIFICATION_EMAIL` | Correo del administrador para recibir pedidos | Privado / Server | `jafethworren@gmail.com` | `jafethworren@gmail.com` | `jafethworren@gmail.com` |
| `EMAIL_FROM` | Remitente verificado en Resend | Privado / Server | `Dulce Fe Pedidos <onboarding@resend.dev>` | `Dulce Fe Pedidos <onboarding@resend.dev>` | `Dulce Fe Pedidos <onboarding@resend.dev>` |
| `CLOUDINARY_CLOUD_NAME` | Cloud Name de Cloudinary para imágenes | Público / Assets | `dwiogiyei` | `dwiogiyei` | `dwiogiyei` |
| `CLOUDINARY_API_KEY` | Llave de API para upload de fotos | Privado / Server | Token local | Token staging | Token producción |
| `CLOUDINARY_API_SECRET` | Secreto de API Cloudinary | **Estrictamente Privado** | Token local | Token staging | Token producción |

### 1.1 Configuración de Entornos en Vercel (Producción vs Preview)

El sistema cuenta con un motor unificado de detección de entornos en `server/utils/environment.ts` que previene confusiones entre pedidos reales de clientes y órdenes de prueba:

1. **En Vercel (Environment: Production):**
   - Configurar `APP_ENV = production`.
   - Vercel además inyecta automáticamente `VERCEL_ENV=production` y `VERCEL_PROJECT_PRODUCTION_URL=dulcefe.vercel.app`.
   - Los correos de notificación al administrador se envían con asunto formal y limpio (ej. `Nuevo Pedido #B4840E11 — Delivery a Domicilio`), **sin advertencias de prueba**.
   - Los enlaces canónicos de tracking apuntan a `https://dulcefe.vercel.app/pedido/<token>`.

2. **En Vercel (Environment: Preview):**
   - Vercel inyecta automáticamente `VERCEL_ENV=preview` y `VERCEL_URL=<hash>.vercel.app`.
   - Los correos de notificación llevarán el prefijo `[PREVIEW]` en el asunto y el banner superior destacado: `AVISO: PEDIDO DE PRUEBA (ENTORNO VERCEL PREVIEW) — NO DESPACHAR EN TALLER`.

3. **En Desarrollo Local (.env):**
   - Configurar `APP_ENV=development`.
   - Los correos llevarán el prefijo `[PRUEBA / DEV]` y el banner: `AVISO: PEDIDO DE PRUEBA (ENTORNO LOCAL / DEV) — NO DESPACHAR EN TALLER`.
   - Si no se cuenta con `RESEND_API_KEY` en local, el servicio simula el envío en los logs de consola sin interrumpir el flujo de checkout.

### 1.2 Secretos de CI/CD para Migraciones Automáticas (GitHub Actions)

Para que el pipeline de GitHub Actions (`.github/workflows/database-migrations.yml`) aplique automáticamente las migraciones SQL al hacer merge en `dev` o `main`, se deben configurar los siguientes **Repository Secrets** en GitHub (**Settings -> Secrets and variables -> Actions**):

| Secreto en GitHub | Descripción | Formato URI (Connection Pooler) | Entorno Destino |
|---|---|---|---|
| `SUPABASE_DB_URL_DEV` | Cadena de conexión vía Pooler a PostgreSQL de desarrollo | `postgresql://postgres.vsqmstoiexuqndunorio:[PASSWORD]@aws-0-sa-east-1.pooler.supabase.com:5432/postgres` | Rama `dev` (`dulcefe-dev`) |
| `SUPABASE_DB_URL_PROD` | Cadena de conexión vía Pooler a PostgreSQL de producción | `postgresql://postgres.rklxfrwzuwjvnfcdhmei:[PASSWORD]@aws-1-sa-east-1.pooler.supabase.com:5432/postgres` | Rama `main` (`dulcefe-prod`) |

> [!IMPORTANT]
> **Uso obligatorio de Connection Pooling (Session Mode, puerto 5432):**
> Los runners de GitHub Actions no soportan IPv6 directo y pueden experimentar errores `ECONNREFUSED` al intentar conectarse a `db.<ref>.supabase.co:5432`. Por ende, es mandatorio utilizar la URI del **Connection Pooler** en modo **Session** (puerto `5432`). Se copia en Supabase desde: **Project Settings -> Database -> Connection string -> Connection pooling (Session mode)**.
> 
> Si la contraseña de la base de datos contiene caracteres especiales (`#`, `@`, `%`, etc.), deben estar codificados en formato URL percent-encoding (ej. `#` -> `%23`, `@` -> `%40`).

> [!WARNING]
> **Prevención de Rate Limit y Desincronización de Historial en GitHub Actions (`database-migrations.yml`):**
> 1. **Rate Limit de CLI:** Nunca usar `version: latest` sin autenticación en `supabase/setup-cli@v1`, ya que consulta la API de GitHub Releases sin token desde IPs compartidas de runners y falla con `Error: Failed to resolve latest Supabase CLI release: rate limit exceeded`. Mantener siempre una versión fijada explícitamente (`v3.6.0`) junto con `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}`.
> 2. **Versiones Remotas Huérfanas (`Remote migration versions not found in local migrations directory`):** Ocurre cuando alguien ejecuta una migración o cambio desde el Dashboard/CLI contra Supabase sin commitear el archivo en `supabase/migrations/` (por ejemplo `20261209231539` en DEV). El workflow `database-migrations.yml` ahora **auto-repara automáticamente** las entradas huérfanas de historial en el entorno `development` (`dev`) y reintenta `supabase db push`. En `production` (`main`), el modo estricto se mantiene y, de requerirse reparación explícita, puede dispararse manualmente desde **Actions -> Supabase Database Migrations -> Run workflow** pasando los timestamps en el campo `repair_reverted`.

> [!IMPORTANT]
> **Seguridad y Cero Fallbacks:** En `nuxt.config.ts` se han erradicado los fallbacks quemados con credenciales de producción para evitar filtraciones y conexiones accidentales a bases de datos de clientes reales. Toda variable debe provenir de las *Environment Variables* de Vercel en la nube o del `.env` local en desarrollo. Para inicializar una base de datos de desarrollo o staging idéntica a producción, ejecute el script consolidado [`supabase/init_dev_database.sql`](file:///c:/Users/PRUEBA/Documents/Visual%20Proyects/Fullstack-dulcefe/supabase/init_dev_database.sql).

### 1.3 Buckets de Almacenamiento en Supabase Storage

Los entornos **DEV** (`vsqmstoiexuqndunorio.supabase.co`) y **PROD** (`rklxfrwzuwjvnfcdhmei.supabase.co`) requieren paridad en los siguientes buckets de Supabase Storage:

| Bucket | Visibilidad | Uso Principal | Convención de Rutas | Políticas RLS Recomendadas |
|---|---|---|---|---|
| `product_images` | Público (`public = true`) | Imágenes del catálogo comercial (`products.image_url`) y cargas desde `POST /api/products/upload` | `catalog/<slug>.jpg` (catálogo curado) y `<uuid>.<ext>` (subidas desde panel admin) | Escritura (`INSERT` / `UPDATE` / `DELETE`) restringida a administradores (`is_admin()`). No requiere política `SELECT` abierta en `storage.objects` porque la lectura pública por URL funciona de forma nativa al ser bucket público (una política `SELECT` amplia solo activa el aviso de listado completo de archivos). |
| `payment-receipts` | Público (`public = true`) | Comprobantes de pago Yape/Plin subidos desde checkout (`orders.payment_receipt_url`) | Gestionado por `POST /api/checkout/upload-receipt` | Definidas en migraciones `20260907000003` y `20260921000001`. |

---

## 2. Protocolo de Rotación de Credenciales (Zero-Downtime Key Rollover)

### 2.1 Rotación de `SUPABASE_SERVICE_ROLE_KEY`
1. **Paso 1 (Supabase):** Ingresar al Dashboard de Supabase en `Settings -> API`. Generar una llave secundaria (*Roll-over secret* si el plan lo soporta) o planificar ventana de baja actividad (ej. 03:00 AM UTC-5).
2. **Paso 2 (Vercel):** Actualizar la variable de entorno `SUPABASE_SERVICE_ROLE_KEY` en el proyecto Vercel para el entorno objetivo.
3. **Paso 3 (Redeploy):** Ejecutar un redespliegue atómico en Vercel (*Promote Deployment* o `git push`).
4. **Paso 4 (Verificación):** Comprobar que `/api/products` y `/api/checkout` respondan normalmente.
5. **Paso 5 (Revocación):** Revocar la llave antigua en Supabase una vez verificado el tráfico entrante sin errores 401.

---

## 3. Estrategia de Respaldo y Ensayo de Restauración (Runbook V44)

> [!IMPORTANT]
> **Regla de oro de ingeniería (§10.8):** Tener respaldos sin un procedimiento de restauración probado y ensayado en Staging es equivalente a no tener respaldos.

### 3.1 Política de Respaldos
* **PITR (Point-in-Time Recovery):** Habilitado en la base de datos de producción con retención mínima de 7 días.
* **Dumps Lógicos Semanales:** Ejecución programada los domingos a las 02:00 AM UTC-5 mediante Supabase CLI:
  ```bash
  supabase db dump --project-ref rklxfrwzuwjvnfcdhmei -f backup_dulcefe_$(date +%Y%m%d).sql
  ```

### 3.2 Procedimiento de Ensayo de Restauración en Staging (Paso a Paso)
1. **Descarga del Respaldo:**
   ```bash
   # Descarga del snapshot más reciente desde Supabase
   supabase db dump --project-ref rklxfrwzuwjvnfcdhmei --data-only > /tmp/prod_backup_data.sql
   ```
2. **Sanitización de PII (Privacidad de Datos):**
   Antes de importar en Staging, anonimizar teléfonos y nombres de clientes reales:
   ```sql
   -- Script de sanitización para Staging
   UPDATE orders SET 
     customer_name = 'Cliente Sanitize ' || substr(id::text, 1, 6),
     customer_phone = '999000000',
     address = 'Dirección de Prueba Staging';
   UPDATE profiles SET 
     phone = '999000000',
     full_name = 'Usuario Staging ' || substr(id::text, 1, 6);
   ```
3. **Limpieza e Importación en Staging:**
   ```bash
   # Aplicar sobre el proyecto de Staging
   psql "$STAGING_DATABASE_URL" -f /tmp/prod_backup_data.sql
   ```
4. **Comprobación de Integridad Post-Restauración:**
   - Ejecutar la suite de pruebas contra Staging: `npm test`.
   - Verificar integridad de claves foráneas entre `orders` y `order_items`.
   - Validar que los disparadores de inventario (`process_order_inventory`) y auditoría (`audit_events`) se encuentren activos y operativos.

---

## 4. Política de Despliegues y Procedimiento de Rollback en Vercel

### 4.1 Ciclo Git-Ops
* Rama `feat/*`: Ramas de desarrollo con previews automáticos efímeros en Vercel.
* Rama `dev`: Entorno de Integración y Staging. Despliegue automático tras aprobación de CI.
* Rama `main`: Entorno de Producción Oficial. Exige Pull Request aprobado y verificación de checklist §20.

### 4.2 Procedimiento de Rollback Inmediato (Instant Rollback)
En caso de fallo crítico en producción (error 5xx recurrente en checkout, corrupción de datos o problema de seguridad):
1. Ingresar al panel de **Vercel -> Deployments**.
2. Identificar el último despliegue estable previo al incidente.
3. Hacer clic en los tres puntos contextuales (`...`) y seleccionar **"Instant Rollback"** o **"Promote to Production"**.
4. Tiempo promedio de propagación: **< 15 segundos** a nivel global.
5. Iniciar investigación post-mortem en rama aislada sin presión de servicio caído.

---

## 5. Observabilidad, Telemetría y Alertas del Checkout (§10.7)

### 5.1 Estructura Estándar de Logs
Todos los endpoints críticos en `server/` emiten telemetría estructurada en formato JSON compatible con Vercel Log Drains y datadog/cloudwatch:
```json
{
  "timestamp": "2026-09-06T20:15:30.123Z",
  "level": "error",
  "request_id": "b9a341e0-6a1e-4581-9659-cb14777e4e42",
  "path": "/api/checkout",
  "method": "POST",
  "status_code": 409,
  "error_code": "INSUFFICIENT_STOCK",
  "duration_ms": 48
}
```

> [!CAUTION]
> **Minimización de PII:** Prohibido terminantemente registrar en los logs de producción contraseñas, tokens JWT, payloads íntegros de tarjeta o direcciones residenciales.

### 5.2 Catálogo de Alertas Críticas

| Alerta | Condición de Disparo | Severidad | Acción Inmediata |
|---|---|---|---|
| **Checkout 5xx Spike** | > 3 errores HTTP 500 en ventana de 5 minutos en `/api/checkout` | **P1 (Crítica)** | Revisar logs de Vercel por fallo de conexión a Supabase o error de sintaxis en `order.service.ts`. Rollback si persiste. |
| **Quiebre de Insumos (`INSUFFICIENT_STOCK`)** | > 2 órdenes rechazadas consecutivas por falta de insumos | **P2 (Alta)** | Notificar al administrador de taller para reabastecimiento urgente de almacén o congelar producto en catálogo. |
| **Idempotency Collisions** | Picos de errores 409 `IDEMPOTENCY_IN_PROGRESS` / `IDEMPOTENCY_KEY_REUSED` | **P3 (Media)** | Inspeccionar posible ataque de repetición o micro-desconexiones que provoquen doble submit desde el cliente móvil. |
| **Anomalía de Autorización Admin** | > 5 errores HTTP 401/403 en endpoints `/api/admin/*` en 1 minuto | **P3 (Media)** | Auditoría de IPs sospechosas; evaluar bloqueo temporal en firewall perimetral de Vercel. |

---

## 6. Plan de Respuesta a Incidentes (IRP) y Matriz RACI

### 6.1 Clasificación de Severidad

* **P1 — Crítica (SLA: < 15 min):** Checkout inaccesible, fallo en cobro monetario, base de datos caída o fuga de credenciales.
* **P2 — Alta (SLA: < 1 hora):** Fallo en panel de pedidos de administración, inventario bloqueado, o error de inicio de sesión de administradores.
* **P3 — Media (SLA: < 4 horas):** Problemas visuales no bloqueantes en catálogo, demoras en exportación Excel o errores menores de UI.
* **P4 — Baja (SLA: Siguiente Sprint):** Detalles cosméticos, mejoras de contraste o ajustes de documentación.

### 6.2 Matriz RACI Operativa

| Rol en Incidente | Responsabilidad Principal | Titular Designado |
|---|---|---|
| **Líder de Incidente (Tech Lead / DevOps)** | Diagnóstico técnico, toma de decisiones de Rollback y comunicación técnica. | Responsable Técnico Principal (`Jafeth-MV`) |
| **Ingeniero de Guardia (Fullstack)** | Mitigación de código, aplicación de hotfixes y pruebas de regresión. | Equipo de Desarrollo |
| **Dueño de Pastelería (Negocio)** | Comunicación con clientes afectados, coordinación comercial de pedidos. | Gerencia General Dulce Fe |
| **Atención a Clientes** | Soporte directo vía WhatsApp ante dudas de entrega o estado de compra. | Canal Oficial de WhatsApp |

---

## 7. Procedimiento de Cierre de Incidente y Post-Mortem

Tras la resolución de cualquier incidente clasificado como P1 o P2:
1. Redactar reporte post-mortem sin culpas (*Blameless Post-Mortem*) en `docs/04 - Informes de Ejecucion/`.
2. Registrar la causa raíz (5 Porqués), impacto económico/operativo y tiempo total de restablecimiento.
3. Abrir issues preventivos y tareas de mejora técnica para evitar la repetición del incidente.

---

## 8. Runbook de Incidencias Vercel SSR: Error 500 (Cadena Supabase / Pinia)

Para detalles técnicos exhaustivos sobre la resolución y blindaje del fallo de Serverless SSR en Vercel originado por dependencias entre Supabase y el hook `app:rendered` de Pinia:

* **Documento Maestro de Operaciones:** [`runbook-despliegue-vercel-troubleshooting.md`](./runbook-despliegue-vercel-troubleshooting.md)
* **Checklist Rápido:**
  1. Verificar que en **Vercel -> Settings -> Environment Variables** existan las 8 variables del sistema marcadas para **Production**, **Preview** y **Development**.
  2. Comprobar que `nuxt.config.ts` mantenga los fallbacks canónicos de Supabase en `runtimeConfig` y en el bloque `supabase: { url, key, serviceKey }`.
  3. Ejecutar simulación local sin `.env` con `$env:NITRO_PRESET="vercel"; npx nuxi build` antes de fusiones mayores.

