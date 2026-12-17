# ADR-004: Desacoplamiento de `products.stock` e Inventario Real por Materias Primas (Deuda D4)

* **Estado:** Aceptado
* **Fecha:** 2026-09-06
* **Decisores:** Equipo de Arquitectura Dulce Fe
* **Referencia SSOT:** `docs/03 - Arquitectura & UI/architecture-refactor-plan.md` (§6.1, §7.3, §20.5 D4)

---

## 1. Contexto y Problema

En la tabla `products` existe una columna `stock integer`. Sin embargo, en el modelo de negocio de una pastelería artesanal fina bajo demanda, la mayoría de tortas y postres no existen en vitrina física terminada con anterioridad: se elaboran a partir de insumos crudos (`raw_materials`) conforme a fichas técnicas de escandallo (`recipe_items`).

Intentar sincronizar bidireccionalmente y en tiempo real el valor de `products.stock` con la disponibilidad calculada de docenas de insumos compartidos (ej. harina usada en 20 productos distintos) generaría condiciones de carrera extremas y bloqueos de base de datos.

---

## 2. Factores Decisivos (Decision Drivers)

1. **Naturaleza del Negocio:** Producción mixta (productos listos para entrega inmediata en mostrador vs tortas horneadas bajo pedido para fechas futuras).
2. **Desacoplamiento Operativo:** Las materias primas se descuentan únicamente al confirmar la producción (`order.status = 'processing'`).
3. **Claridad para el Cliente:** Evitar mostrar postres agotados cuando la cocina sí cuenta con los insumos para producirlos en la fecha solicitada.

---

## 3. Opciones Consideradas

* **Opción A:** Convertir `products.stock` en el único inventario del sistema y descontarlo al hacer checkout. *(Descartada: no modela la pastelería artesanal ni el consumo de insumos).*
* **Opción B (Adoptada):** Tratar `products.stock` como un indicador de disponibilidad inmediata de vitrina o cupo de producción diario, manteniendo el inventario estricto en `raw_materials` gobernado por la RPC `process_order_inventory`.

---

## 4. Decisión Adoptada

Se adopta la **Opción B**.
* `products.stock` opera como un control comercial para limitar ventas directas de mostrador o cupos máximos en catálogo.
* El inventario real y el control de quiebres físicos reside exclusivamente en `raw_materials.stock`.
* Al pasar un pedido a `processing`, se auditan las recetas (`recipe_items`) y se descuentan los insumos de forma atómica; si falta harina o chocolate, el sistema genera un error 409 `INSUFFICIENT_STOCK` y preserva la integridad del taller.

---

## 5. Consecuencias

### Positivas
* Flexibilidad para pasteles bajo pedido con entrega programada a días vista.
* Trazabilidad exacta de costos y existencias a nivel de gramo/mililitro.

### Negativas / Deuda Técnica
* Un producto podría mostrar disponibilidad comercial si el administrador no ajusta su cupo, aunque falten insumos específicos para su preparación (detectable al momento de procesar la orden).

---

## 6. Condiciones de Reapertura

Se reabrirá mediante un ADR de catálogo si el negocio decide implementar un motor de simulación de stock predictivo que oculte productos automáticamente en el menú según el stock de insumos críticos.

---

## 7. Adenda 2026-12-15: Evolución a Modelo 100% a Pedido y Eliminación de `products.stock`

Al consolidar la operación de Dulce Fe como pastelería **100% a pedido** antes del lanzamiento a producción, se determinó que mantener un campo numérico manual `products.stock` generaba fricción operativa y riesgo de mostrar productos como agotados por descuido sin reflejar el inventario real del taller.

### Cambios formalizados
1. **Control comercial explícito (Migración #22 `20261214195000_add_product_availability_and_visibility.sql`):**
   * `products.is_available` controla si un producto está disponible para pedidos o pausado temporalmente (`No disponible`).
   * `products.is_visible` controla si un producto se exhibe públicamente en el catálogo o se mantiene oculto solo en administración.
2. **Eliminación de `products.stock` (Migración #23 `20261215050000_drop_products_stock.sql`):**
   * Se elimina la columna `stock` de `public.products` mediante migración inmutable hacia adelante (`DROP COLUMN IF EXISTS stock`).
   * El inventario real permanece exclusivamente en `raw_materials.stock`.
3. **Motor de capacidad de producción por insumos (`server/utils/production-capacity.ts` y `GET /api/admin/products/production-capacity`):**
   * El panel administrativo calcula en lote cuántas unidades de cada producto se pueden elaborar según el stock real de `raw_materials` (`Sin insumos`, `Solo para 1–2`, `Para N`, `Sin receta`), sin bloquear automáticamente el storefront para permitir compras a pedido con fecha futura.
4. **Blindaje de Checkout y Carrito (`server/utils/checkout-product-guard.ts` y `useCartStore.reconcileWithCatalog`):**
   * El servidor rechaza con `422 PRODUCT_UNAVAILABLE` cualquier intento de compra de productos pausados (`is_available = false`) u ocultos (`is_visible = false`).
   * El checkout sincroniza el carrito local contra `/api/products` al cargar para retirar ítems deshabilitados y actualizar precios vigentes.

---

## 8. Adenda 2026-12-17: Inventario Flexible con Stock Negativo y `+ Compra` (ERP Opción 2)

En la operación diaria de una pastelería a pedido, los insumos se compran frecuentemente el mismo día o justo antes de hornear. Bloquear de forma rígida con `409 INSUFFICIENT_STOCK` impedía pasar pedidos a preparación cuando el stock físico ya estaba en cocina pero aún no se había cargado la boleta de compra en el sistema.

### Cambios formalizados
1. **Deducción configurable (`operations.strict_inventory_deduction` en `store_settings`, default `false`):**
   * **Modo Flexible (`false`, por defecto):** Al pasar una orden a `processing`, `OrderService.updateOrderStatus` descuenta los insumos en `raw_materials.stock` permitiendo saldos negativos (`stock_before - needed`), congela el `cost_snapshot` de costos de la orden y retorna `inventory_warnings` como advertencias no bloqueantes en el Kanban de Pedidos y en Cocina (KDS).
   * **Modo Estricto (`true`, opcional):** Activándolo en Configuración, el sistema vuelve a bloquear con `409 INSUFFICIENT_STOCK` cualquier pase a preparación sin stock suficiente.
2. **Reposición aditiva `+ Compra` (`POST /api/raw-materials/:id/restock`):**
   * En lugar de sobrescribir manualmente el saldo, suma la cantidad comprada sobre el stock actual (incluyendo saldos negativos: ej. `-500 g + 1000 g = +500 g`), actualiza opcionalmente `purchase_price` / `purchase_quantity` y registra trazabilidad en `inventory_movements` y `audit_events`.
3. **Motor de capacidad seguro con negativos (`server/utils/production-capacity.ts`):**
   * `computeProductCapacity` normaliza cualquier insumo con stock negativo a `0` (`Math.max(0, available)`) para reportar `out_of_materials` (`0` unidades producibles) sin generar capacidades negativas.
