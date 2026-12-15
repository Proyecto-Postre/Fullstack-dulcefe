---
tipo: informe-ejecucion
fase: 8
modulo: catalogo-admin-checkout
estado: completado
fecha: 2026-12-15
relacionado:
  - "[[Dashboard]]"
  - "[[esquema-base-datos]]"
  - "[[sql/README]]"
  - "[[ADR-004-catalog-display-stock]]"
  - "[[GET-api-admin-products-production-capacity]]"
  - "[[GET-api-admin-dashboard-at-risk-products]]"
  - "[[mejora-vistas-menu-y-variantes-presentacion-informe]]"
---

# Informe de Ejecución: Modelo 100% a Pedido, Capacidad por Insumos, Rediseño Admin y Blindaje de Checkout

## 1. Resumen Ejecutivo
Se completó la transición del catálogo comercial de Dulce Fe a un **modelo 100% a pedido**, eliminando la columna obsoleta `products.stock`, incorporando controles explícitos de disponibilidad (`is_available`) y visibilidad pública (`is_visible`), construyendo un **motor de capacidad de producción en lote** basado en el inventario real de `raw_materials`, rediseñando la Vitrina Comercial administrativa (filtros dinámicos, acordeón de variantes y modal de producto en 2 columnas) y blindando de extremo a extremo el flujo de carrito y checkout.

**Resultado de verificación:** 46 archivos de prueba, **320/320 tests pasando**, `npm run typecheck`, `npm run lint` y `npm run build` sin errores.

---

## 2. Base de Datos y Migraciones (GitOps)
Siguiendo estrictamente la regla de inmutabilidad de `supabase/migrations/`:

1. **Migración #22 (`20261214195000_add_product_availability_and_visibility.sql`):**
   * Agrega `is_available boolean NOT NULL DEFAULT true` e `is_visible boolean NOT NULL DEFAULT true` en `public.products` con índice compuesto para filtrado de catálogo.
2. **Migración #23 (`20261215050000_drop_products_stock.sql`):**
   * Elimina la columna obsoleta `stock` de `public.products` (`ALTER TABLE public.products DROP COLUMN IF EXISTS stock;`).
   * Mantiene intacto `raw_materials.stock` como única fuente de verdad del inventario físico.
3. **Catálogo Fotográfico en `dulcefe-dev` (`vsqmstoiexuqndunorio`):**
   * Subidas 13 nuevas fotografías al bucket público `product_images` (`catalog/<slug>.jpg`).
   * Creados 16 nuevos registros de producto y variantes en `dulcefe-dev`: **Mini Tartaletas** de Maracuyá, Fresa y Durazno (`Caja x12`, `Caja x25`, `Caja x50`), **Mini Milhojas de Manjar** (`Caja x12`, `Caja x25`) y 5 **Kekes** (`Molde 24 cm`: Zanahoria, Marmoleado, Chocolate, Vainilla y Naranja).

---

## 3. Motor de Capacidad de Producción por Insumos (Backend)
* **Helper puro (`server/utils/production-capacity.ts`):**
  * `computeProductCapacity(requirements)` calcula `producible_units = min(floor(available / required))` e identifica el `limiting_material`.
  * Clasifica cada producto en: `out_of_materials` (`0`), `low_materials` (`1–2` pedidos posibles), `ok` (`>= 3`) o `no_recipe` (sin escandallo configurado).
* **Consultas en lote (`server/services/batch-recipe.service.ts`):**
  * `BatchRecipeService.getProductsProductionCapacity()` reemplaza las consultas N+1 por 4 consultas en paralelo (`products`, `product_recipe_mappings`, `product_packaging_items`, `recipe_items`).
  * `BatchRecipeService.getAtRiskProducts()` devuelve tanto productos sin insumos (`0`) como alertas preventivas (`1–2`), ordenados por criticidad.
* **Nuevo endpoint:** `GET /api/admin/products/production-capacity` (`requireAdmin`).

---

## 4. Mejoras en Panel Administrativo y Storefront
* **Vitrina Comercial (`app/components/admin/AdminProductsTab.vue`):**
  * Barra de filtros dinámicos por secciones desde `/api/categories` con conteo por sección.
  * Agrupación en acordeón colapsado por producto base (sin cantidades en el título) desplegando presentaciones ordenadas por porciones (`Caja x12`, `Caja x25`, `Caja x50`, `Caja x100`).
  * Columna **Insumos** en reemplazo de `Stock`, mostrando `Sin insumos`, `Solo para 1–2`, `Para N` o `Sin receta` con tooltip del insumo limitante.
* **Modal de Producto (`app/components/admin/ProductModal.vue`):**
  * Layout horizontal de 2 columnas (`max-w-4xl`) con header y footer fijos.
  * Fotografía grande interactiva (`aspect-[4/3]`) en la columna derecha con soporte de clic, arrastrar y soltar (drag & drop) y botón `Quitar`.
* **Selector Universal (`app/components/ui/CustomSelect.vue`):**
  * Menú desplegable renderizado con `<Teleport to="body">` y posicionamiento `fixed` recalculado dinámicamente (auto-apertura hacia arriba cuando falta espacio inferior), eliminando recortes dentro de modales con `overflow`.
* **Dashboard Preventivo (`app/components/admin/AdminDashboardTab.vue`):**
  * Diferenciación visual entre productos **Sin insumos** (rojo) y **Por agotarse (`Solo para 1–2`)** (ámbar).
* **Storefront (`CatalogProductCard.vue`, `ProductDetailModal.vue`, `menu.vue`, `index.vue`):**
  * Desacoplado completamente de `products.stock`; la disponibilidad pública responde exclusivamente a `is_available !== false` y `price > 0`.

---

## 5. Blindaje de Carrito y Checkout (Pre-Lanzamiento)
* **Validación en servidor (`server/utils/checkout-product-guard.ts` + `server/services/order.service.ts`):**
  * `validateCheckoutProducts()` rechaza con `422 PRODUCT_UNAVAILABLE` cualquier intento de crear un pedido con productos pausados (`is_available === false`), ocultos (`is_visible === false`) o sin precio válido.
* **Carrito Pinia (`app/stores/cart.ts` + `app/composables/useCatalog.ts`):**
  * `addToCart()` retorna `boolean` y bloquea agregar productos pausados, ocultos o con precio `<= 0`.
  * `reconcileWithCatalog()` depura ítems obsoletos almacenados en `localStorage` y sincroniza precios y nombres vigentes.
* **Checkout (`app/pages/checkout.vue`):**
  * Al montar la página, reconcilia la bolsa contra `/api/products` y notifica al cliente mediante `toast` si algún ítem fue pausado, ocultado o cambió de precio antes del pago.

---

## 6. Pruebas Agregadas y Commits de Referencia
* `tests/unit/at-risk-dashboard.test.ts`: 4 pruebas nuevas para `computeProductCapacity` (`no_recipe`, `out_of_materials`, `low_materials`, `ok`).
* `tests/unit/checkout-availability-hardening.test.ts`: 9 pruebas nuevas cubriendo `validateCheckoutProducts`, bloqueo en `addToCart` y `reconcileWithCatalog`.
* Commits en `feat/mejora-vistas`:
  * `4b6cf3d` — `feat(admin): migrate products to on-demand capacity alerts, accordion filters, and 2-col modal`
  * `2c85836` — `feat(checkout): enforce product availability and visibility across cart, checkout sync, and server guard`
