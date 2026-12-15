# Informe de Ejecucion: Mejora de Vistas de Menu, Variantes de Presentacion y Storage de Catalogo

**Rama:** `feat/mejora-vistas`  
**Fecha:** 2026-12-11  
**Autor:** Equipo Dulce Fe  
**Estado:** COMPLETADO (45 archivos de prueba, 306 tests passing)

---

## 1. Resumen Ejecutivo y Objetivos

Para mejorar la experiencia de compra en el catálogo público y eliminar la repetición visual de productos con múltiples presentaciones (por ejemplo `Caja x25`, `Caja x50`, `Caja x100`), se rediseñó la vista de menú y se implementó un sistema relacional de agrupación de productos padre y variantes de presentación, complementado con la carga de fotografía editorial en el bucket `product_images` de Supabase Storage.

### Objetivos Clave Alcanzados
1. **Rediseño de la Pantalla de Menú (`menu.vue`):** Refinamiento visual de la carta, cabecera de catálogo (`CatalogHeader.vue`), barra de búsqueda y filtros (`CatalogSearchFilter.vue`), navegación principal (`AppHeader.vue`) y layout público (`default.vue`).
2. **Sistema de Variantes por Presentación y Cantidades Elegibles:** Agrupación de presentaciones bajo una sola tarjeta comercial con selector interactivo en `CatalogProductCard.vue` y `ProductDetailModal.vue`, preservando cada `product_id` independiente en base de datos para no romper recetas, empaques, kárdex ni KDS.
3. **Soporte Administrativo y API de Variantes:** Actualización de `ProductModal.vue`, `CatalogService`, `POST /api/products` y `PUT /api/products/:id` para gestionar `parent_product_id` y `variant_label`.
4. **Migración SQL Inmutable (#20):** Nueva migración `20261209172000_add_product_variants_grouping.sql` con índice parcial y backfill idempotente sobre el catálogo existente.
5. **Paridad de Bucket `product_images` y Carga de Fotos en DEV:** Configuración del bucket público `product_images` en Supabase DEV (`vsqmstoiexuqndunorio.supabase.co`), carga de 13 nuevas fotografías en `product_images/catalog/` y asociación de `image_url` en `products` (42 de 51 productos con imagen asignada).

---

## 2. Arquitectura y Cambios Implementados

### 2.1 Base de Datos Supabase (`supabase/migrations/`)
* **`20261209172000_add_product_variants_grouping.sql` (Migración #20):**
  - Agrega columnas `parent_product_id` (`BIGINT REFERENCES public.products(id) ON DELETE SET NULL`) y `variant_label` (`VARCHAR(80)`) a `public.products`.
  - Crea el índice parcial `idx_products_parent_product_id` donde `parent_product_id IS NOT NULL`.
  - Ejecuta un backfill seguro e idempotente para agrupar automáticamente presentaciones existentes con patrón `<Nombre Base> (<Presentación>)` (priorizando `Caja x25` o la variante de menor precio como producto base).

### 2.2 Backend Nitro y Servicios (`server/`)
* **`server/services/catalog.service.ts`:** Soporte completo de lectura/escritura para `parent_product_id` y `variant_label` en creación y edición de productos.
* **`server/api/products/index.post.ts` y `server/api/products/[id].put.ts`:** Aceptan y propagan `parent_product_id`, `variant_label`, `shelf_life` y `portions` hacia `CatalogService`.

### 2.3 Frontend y Composables (`app/`)
* **`app/types/catalog.ts`:** Incorpora `parent_product_id?: number | null` y `variant_label?: string | null` en los tipos del catálogo.
* **`app/composables/useCatalog.ts`:**
  - `extractVariantParts(name)`: Extrae nombre base y etiqueta de presentación (`Caja x25`, `x12`, porciones).
  - `groupCatalogProducts(products)`: Agrupa variantes por `parent_product_id` (con fallback por patrón de nombre y categoría) ordenándolas por precio ascendente.
  - `groupedProductList` y `groupedProductSections`: Exponen grupos listos para renderizar por sección de categoría en `menu.vue`.
* **Componentes de Catálogo y Admin:**
  - `app/pages/menu.vue`: Integración de secciones agrupadas por variantes y rediseño editorial completo de la vista de carta.
  - `app/components/catalog/CatalogProductCard.vue`: Selector de presentación directo en tarjeta con cambio reactivo de precio y agregado al carrito del `product_id` elegido.
  - `app/components/catalog/ProductDetailModal.vue`: Selector de presentación dentro del modal de detalle junto con control de cantidad.
  - `app/components/admin/ProductModal.vue`: Campos de vinculación a producto padre (`parent_product_id`) y etiqueta de presentación (`variant_label`).
  - `app/components/AppHeader.vue`, `app/components/catalog/CatalogHeader.vue`, `app/components/catalog/CatalogSearchFilter.vue`, `app/layouts/default.vue`: Ajustes de navegación, espaciado y responsividad.

### 2.4 Almacenamiento de Imágenes (`product_images/catalog/`)
* Se verificó la paridad del bucket público `product_images` en Supabase DEV y se subieron 13 fotografías adicionales en `product_images/catalog/`:
  - **Asignadas a 15 productos en `products`:** `galletas-avena-pasas.jpg` (30), `galletas-chocochip.jpg` (29), `galletas-limon.jpg` (31), `vaso-tres-leches.jpg` (47), `vaso-selva-negra.jpg` (48), `vaso-mokka.jpg` (49), `vaso-red-velvet.jpg` (50), `vaso-chocolate-humedo.jpg` (51), `empanaditas-carne.jpg` (7, 8), `empanaditas-pollo.jpg` (9, 10), `empanaditas-mixtas.jpg` (11, 12, 13).
  - **Disponibles en bucket sin producto asignado aún:** `empanaditas-carne-docena.jpg` y `tarta-durazno.jpg`.
  - **Cobertura actual en DEV:** 42 de 51 productos cuentan con `image_url` verificado; quedan 9 pendientes (Mini Triples Clásicos 14-16, Mini Triples Premium 17-19, Mini Galletas Surtidas 24-25 y Combo Bocaditos Surtidos 26).

---

## 3. Cobertura de Pruebas y Certificación de Calidad

* **`tests/unit/catalog-variants.test.ts` (3 tests):**
  - Extracción de nombre base y etiqueta de presentación (`extractVariantParts`).
  - Agrupación por `parent_product_id` preservando precios independientes.
  - Agrupación por patrón de nombre sin mezclar productos distintos.
* **Resultados Globales de la Suite:**
  - 45 archivos de prueba ejecutados.
  - 306 tests pasando limpiamente (100% Green).
