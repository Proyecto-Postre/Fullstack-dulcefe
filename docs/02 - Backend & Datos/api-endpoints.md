---
tipo: api-catalog
modulo: backend-nitro
framework: Nuxt 4 (Nitro Server Engine)
seguridad: Supabase Auth / JWT + RLS + Rate Limiting
relacionado:
  - "[[esquema-base-datos]]"
  - "[[arquitectura-patrones]]"
  - "[[formulas-costeo]]"
  - "[[ADR-002-guest-order-tracking]]"
  - "[[ADR-003-seguridad-rls-supabase-hardening]]"
  - "[[ADR-004-motor-escandallos-exportacion-exceljs]]"
  - "[[ADR-005-payment-gateways]]"
  - "[[ADR-008-recipe-versioning]]"
ultima_actualizacion: 2026-12-11
---

# ⚡ Catálogo Maestro de Endpoints API — Backend Nitro

Este documento centraliza todas las rutas oficiales del backend en `server/api/`. Cada endpoint cuenta con su ficha técnica individual detallada en la carpeta `endpoints/`.

---

## 🔐 Seguridad & Guardianes de Acceso
* **`requireUser(event)`:** Valida sesión activa con token JWT de Supabase Auth.
* **`requireAdmin(event)`:** Valida permisos estrictos de administrador (`is_admin = true`). Protegido a nivel de base de datos según [[ADR-003-seguridad-rls-supabase-hardening]].
* **`getAdminSupabaseClient(event)`:** Inicializa cliente con credenciales de Service Role en servidor para operaciones con auditoría y bypass controlado de RLS.
* **`validateImageBuffer(data, length)`:** Validación de Magic Bytes en uploads binarios contra inyecciones de archivos.
* **`isValidTrackingTokenFormat(token)`:** Validación de formato SHA-256 (64 hex) para consulta pública sin sesión.

---

## 🍰 1. Módulo: Catálogo de Productos (`/api/products`)
* [[GET-api-products|GET /api/products]] — 🌐 Catálogo público de postres y tortas con stock disponible.
* [[POST-api-products|POST /api/products]] — 🔒 Creación de nuevo postre (Solo Admin).
* [[GET-api-products-id|GET /api/products/:id]] — 🌐 Ficha detallada de un postre por ID.
* [[PUT-api-products-id|PUT /api/products/:id]] — 🔒 Actualización de nombre, precio o stock (Solo Admin).
* [[DELETE-api-products-id|DELETE /api/products/:id]] — 🔒 Eliminación de un postre (Solo Admin).
* [[POST-api-products-upload|POST /api/products/upload]] — 🔒 Subida segura de imágenes a Supabase Storage con Magic Bytes (Solo Admin).

---

## 🏷️ 2. Módulo: Categorías de Vitrina (`/api/categories` y `/api/admin/categories`)
* [[GET-api-categories|GET /api/categories]] — 🌐 Listado público de categorías activas para filtros dinámicos en vitrina.
* [[GET-api-admin-categories|GET /api/admin/categories]] — 🔒 Listado administrativo completo de categorías ordenadas por `sort_order` (Solo Admin).
* [[POST-api-admin-categories|POST /api/admin/categories]] — 🔒 Creación de nueva categoría de catálogo (Solo Admin).
* [[PUT-api-admin-categories-id|PUT /api/admin/categories/:id]] — 🔒 Actualización de nombre, icono, orden o visibilidad de categoría (Solo Admin).
* [[DELETE-api-admin-categories-id|DELETE /api/admin/categories/:id]] — 🔒 Eliminación controlada de categoría (Solo Admin).

---

## 👤 3. Módulo: Autenticación & Perfil (`/api/auth` y `/api/profile`)
* [[GET-api-auth-profile|GET /api/auth/profile]] — 👤 Consulta del perfil autenticado en `public.profiles` con normalización de ID/sub.
* [[GET-api-profile-orders|GET /api/profile/orders]] — 👤 Historial de pedidos del cliente autenticado con auto-vinculación de órdenes de invitado por teléfono.

---

## 🌾 4. Módulo: Materias Primas & Almacén (`/api/raw-materials`)
Alimenta el cerebro financiero de escandallos ([[formulas-costeo]]).
* [[GET-api-raw-materials|GET /api/raw-materials]] — 🔒 Inventario de insumos con costo unitario en gramos/ml.
* [[POST-api-raw-materials|POST /api/raw-materials]] — 🔒 Registro de compras por volumen (sacos, litros, cajas).
* [[PUT-api-raw-materials-id|PUT /api/raw-materials/:id]] — 🔒 Ajustes de inventario y actualización de costos de compra.
* [[POST-api-raw-materials-id-restock|POST /api/raw-materials/:id/restock]] — Reposición aditiva de stock (`+ Compra`) con compensación de saldo negativo y registro en Kárdex (Solo Admin).
* [[DELETE-api-raw-materials-id|DELETE /api/raw-materials/:id]] — 🔒 Baja de materias primas.

---

## 🧾 5. Módulo: Fichas Técnicas & Escandallos (`/api/recipes`)
* [[GET-api-recipes-productId|GET /api/recipes/:productId]] — 🔒 Ficha técnica de un postre con insumos y gramos usados.
* [[POST-api-recipes|POST /api/recipes]] — 🔒 Guardar o actualizar la receta de un postre.
* [[DELETE-api-recipes-id|DELETE /api/recipes/:id]] — 🔒 Remover ingrediente de una receta.
* [[GET-api-recipes-export|GET /api/recipes/export]] — 🔒 Generación en streaming de libro Excel (`.xlsx`) con fórmulas vivas según [[ADR-004-motor-escandallos-exportacion-exceljs]].

---

## 🛒 6. Módulo: Carrito de Compras (`/api/cart`) [DESACTIVADO 410 GONE]
* [[GET-api-cart|GET /api/cart]] — ⛔ Desactivado (410 GONE). Carrito gestionado 100% en cliente con Pinia según [[ADR-006-carrito-cliente-pinia-cookies]].
* [[POST-api-cart|POST /api/cart]] — ⛔ Desactivado (410 GONE).
* [[DELETE-api-cart-productId|DELETE /api/cart/:productId]] — ⛔ Desactivado (410 GONE).

---

## 💳 7. Módulo: Checkout, Pagos & Comprobantes (`/api/checkout`)
* [[POST-api-checkout|POST /api/checkout]] — 🌐 Checkout transaccional con precios oficiales de servidor en céntimos, soporte de invitados y usuarios registrados, control de idempotencia de 24h y rate limit por IP.
* [[POST-api-checkout-upload-receipt|POST /api/checkout/upload-receipt]] — 🌐 Subida segura de comprobantes de pago (Yape/Plin) con validación Magic Bytes y límite de 2 MB en bucket `payment-receipts` ([[ADR-005-payment-gateways]]).

---

## 📍 8. Módulo: Seguimiento de Invitados (`/api/orders/track`)
* [[GET-api-orders-track-token|GET /api/orders/track/:token]] — 🌐 Consulta pública de estado de pedido en tiempo real mediante token HMAC-SHA256, con anonimización y protección de datos según Ley 29733 ([[ADR-002-guest-order-tracking]]).
* [[GET-api-orders-track-token-stream|GET /api/orders/track/:token/stream]] — 🌐 Transmisión continua Server-Sent Events (SSE) en tiempo real con `createEventStream`, eliminando el polling periódico y notificando cambios de estado inmediatamente ([[patron-tiempo-real-sse]]).

---

## 📋 9. Módulo: Pedidos & Operaciones Admin (`/api/admin/orders`)
* [[GET-api-admin-orders|GET /api/admin/orders]] — 🔒 Listado completo de órdenes para el tablero Kanban con relaciones (Solo Admin).
* [[GET-api-admin-orders-id|GET /api/admin/orders/:id]] — 🔒 Detalle exhaustivo de una orden específica (Solo Admin).
* [[PATCH-api-admin-orders-id|PATCH /api/admin/orders/:id]] — 🔒 Actualización de datos del cliente, fecha, hora de entrega y notas (Solo Admin).
* [[PATCH-api-admin-orders-id-status|PATCH /api/admin/orders/:id/status]] — 🔒 Transición de estado de pedidos en Kanban KDS, quiebre atómico de insumos y otorgamiento de puntos (Solo Admin).
* [[POST-api-admin-orders|POST /api/admin/orders]] — 🔒 Creación de pedidos manuales de mostrador con precios de servidor y cero perfiles fantasma (Solo Admin).
* [[POST-api-admin-orders-id-verify-payment|POST /api/admin/orders/:id/verify-payment]] — 🔒 Validación o rechazo en 1-click de comprobantes de pago y emisión de evento auditable `payment.verified` ([[ADR-005-payment-gateways]]).
* [[GET-api-admin-orders-id-cost-snapshot|GET /api/admin/orders/:id/cost-snapshot]] — 🔒 Congelamiento inmutable de escandallo de costos (COGS) y margen bruto al entrar a producción ([[ADR-008-recipe-versioning]]).

---

## 👨‍🍳 10. Módulo: Kitchen Display System (`/api/admin/kds`)
* [[GET-api-admin-kds-orders|GET /api/admin/kds/orders]] — 🔒 Comandas de cocina activas (`pending`, `processing`, `ready`) con receta detallada para agregación de lotes mise en place.

---

## 🛠️ 11. Módulo: Servicios Delegados Namespace (`/api/admin/*`)
Rutas con namespace dedicado que delegan a `CatalogService`, `InventoryService` y `RecipeService`:
* `/api/admin/products` — Endpoints POST, PUT, DELETE delegados a `CatalogService`.
* `/api/admin/materials` — Endpoints GET, POST, PUT, DELETE con kardex delegados a `InventoryService`.
* `/api/admin/recipes` — Endpoints GET, POST, DELETE delegados a `RecipeService`.

---

## 🥣 12. Módulo: Tandas Maestras, Porcionamiento & Empaques (`/api/admin/batch-recipes` & `/api/admin/product-recipes`) [Fase 7 / ADR-008]
* [[GET-api-admin-batch-recipes|GET /api/admin/batch-recipes]] — 🔒 Listado completo de tandas maestras con insumos, rendimientos, CIF, mano de obra y productos enlazados.
* [[POST-api-admin-batch-recipes|POST /api/admin/batch-recipes]] — 🔒 Creación atómica de tanda maestra con ingredientes base y rendimientos físicos.
* [[GET-api-admin-batch-recipes-id|GET /api/admin/batch-recipes/:id]] — 🔒 Detalle exhaustivo de una tanda maestra por ID.
* [[PUT-api-admin-batch-recipes-id|PUT /api/admin/batch-recipes/:id]] — 🔒 Actualización atómica de tanda maestra, insumos y rendimientos.
* [[DELETE-api-admin-batch-recipes-id|DELETE /api/admin/batch-recipes/:id]] — 🔒 Baja controlada de tanda maestra en cascada.
* [[POST-api-admin-batch-recipes-quick-deduction|POST /api/admin/batch-recipes/quick-deduction]] — 🔒 Descargo rápido de piezas rotas o quemadas en taller con deducción proporcional en kardex contable (`waste_declaration`).
* [[POST-api-admin-product-recipes-mapping|POST /api/admin/product-recipes/mapping]] — 🔒 Asignación de porciones de tanda y materiales de empaque desacoplados a productos del catálogo.
* [[GET-api-admin-product-recipes-productId-composition|GET /api/admin/product-recipes/:productId/composition]] — 🔒 Estructura y composición de tandas y empaque para un producto de vitrina.

---

## 📈 13. Módulo: Monitoreo & Dashboard Vitrina (`/api/admin/dashboard` y `/api/admin/products/production-capacity`) [Fases 7–8]
* [[GET-api-admin-dashboard-at-risk-products|GET /api/admin/dashboard/at-risk-products]] — Análisis predictivo de productos sin insumos (`0`) o por agotarse (`1–2` pedidos posibles) para prevención de quiebres en vitrina.
* [[GET-api-admin-products-production-capacity|GET /api/admin/products/production-capacity]] — Mapa en lote de capacidad estimada de producción por producto (`out_of_materials`, `low_materials`, `ok`, `no_recipe`) consumido por la Vitrina Comercial administrativa.

---

## 🔍 14. Módulo: Auditoría, Kardex & Trazabilidad (`/api/admin/audit`) [Fase 8]
* [[GET-api-admin-audit-kardex|GET /api/admin/audit/kardex]] — 🔒 Movimientos de almacén de insumos y materias primas (compras, horneado, ajustes, mermas) con exportación Excel.
* [[GET-api-admin-audit-events|GET /api/admin/audit/events]] — 🔒 Bitácora inmutable de eventos de auditoría y acciones administrativas en el sistema.
* [[GET-api-admin-audit-waste|GET /api/admin/audit/waste]] — 🔒 Registro histórico de mermas y desperdicios físicos de piezas en taller.
* [[GET-api-admin-audit-financial|GET /api/admin/audit/financial]] — 🔒 Auditoría financiera de órdenes con escandallo congelado (COGS, CIF, mano de obra y margen bruto).

---

## 📬 15. Servicios Transaccionales del Servidor (`server/services` & `server/utils`)
* **`AuditService` (`server/services/audit.service.ts`):** Servicio centralizado de consultas para movimientos de kárdex, eventos inmutables, mermas y auditoría financiera con paginación y filtros ISO.
* **`EmailNotificationService.sendNewOrderNotification(data)`:** Despacho de notificaciones de correo vía Resend API al recibir un pedido. Tolerante a fallos (no bloquea checkout). Incluye diseño responsive con paleta Dulce Fe, badges de modalidad y enlace directo a WhatsApp.
* **`server/utils/environment.ts`:** Motor unificado de detección de entornos (`production`, `preview`, `development`, `test`) y resolución de URLs canónicas (`https://dulcefe.vercel.app` para producción en Vercel, `http://localhost:3000` en local).
* **`WebhookService.dispatch(eventName, data, requestId)`:** Despacho seguro de webhooks firmados con HMAC-SHA256 con enriquecimiento de entorno (`environment` y cabecera `X-DulceFe-Environment`) y URL canónica absoluta de seguimiento.
