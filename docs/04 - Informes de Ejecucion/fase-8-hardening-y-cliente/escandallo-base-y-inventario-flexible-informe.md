---
tipo: informe-ejecucion
fase: 8
modulo: escandallo-inventario-flexible
fecha: 2026-12-21
estado: listo-pr-dev
relacionado:
  - "[[formulas-costeo]]"
  - "[[plan-tandas-porcionamiento-recetas]]"
  - "[[estandarizacion-gramajes-rendimientos-mermas]]"
  - "[[POST-api-raw-materials-id-restock]]"
  - "[[PATCH-api-admin-orders-id-status]]"
  - "[[GET-api-admin-product-recipes-productId-composition]]"
  - "[[PUT-api-products-id]]"
---

# Informe de Ejecución: Escandallo Base en Dev e Inventario Flexible (ERP Opción 2)

## 1. Resumen Ejecutivo

Se implementó el modelo **ERP Opción 2 (Inventario Flexible con Saldo Negativo y `+ Compra`)** y la arquitectura **Multi-Tanda (Bases Compartidas + Combos)** en backend y frontend, junto con la carga completa y calibrada de **57 insumos**, **34 tandas maestras (`base_recipes`, incluyendo 4 bases compartidas)**, **204 ítems de receta en cantidades enteras**, **40 rendimientos (`recipe_yields`)**, **102 filas en `product_recipe_mappings` cubriendo 65 productos únicos (25 Multi-Tanda)** y **84 enlaces de empaque (`product_packaging_items`)** en el entorno `dulcefe-dev` (`vsqmstoiexuqndunorio`).

---

## 2. Arquitectura ERP Opción 2 (Stock Negativo + Reposición `+ Compra`)

### 2.1 Comportamiento Configurable (`strict_inventory_deduction`)
- Se incorporó `operations.strict_inventory_deduction` (`boolean`, default `false`) en `store_settings` (JSONB, sin migración SQL destructiva), validado por Zod en `server/utils/schemas/settings.ts` y editable desde el panel de Configuración (`AdminSettingsTab.vue`).
- **Modo Flexible (`false`, por defecto):** Al pasar un pedido a `processing` (en preparación), `OrderService.updateOrderStatus` deduce los insumos de la receta en `raw_materials.stock` permitiendo saldos negativos (`stock_before - needed`), congela el `cost_snapshot` de la orden y retorna `inventory_warnings`. Tanto el Kanban de Pedidos (`useAdminOrders.ts`) como Cocina (`kds.vue`) muestran advertencias no bloqueantes (`toast.warning`).
- **Modo Estricto (`true`, opcional):** Si se activa en Configuración, bloquea el pase a preparación con `409 INSUFFICIENT_STOCK` cuando cualquier insumo no cubre el consumo requerido.
- La lógica pura se aisló en `server/utils/inventory-deduction.ts` (`evaluateInventoryDeduction` y `computeRestockBalance`).

### 2.2 Flujo `+ Compra` (`POST /api/raw-materials/:id/restock`)
- Se creó `InventoryService.restockMaterial` y el endpoint `POST /api/raw-materials/:id/restock` ([[POST-api-raw-materials-id-restock]]).
- En lugar de sobrescribir el stock manualmente, suma la cantidad comprada sobre el saldo actual (`-500 g + 1000 g = +500 g`), permite actualizar `purchase_price` y `purchase_quantity` si varió el empaque/precio y registra la operación en `inventory_movements` (`type: 'manual_adjustment'`) y `audit_events` (`action: 'stock.adjust'`).
- En `AdminMaterialsTab.vue` se añadió el botón `+ Compra` con modal de vista previa del nuevo saldo y alertas en rojo (`Pendiente de compra`) para insumos con `stock < 0`.
- En `AdminDashboardTab.vue` los insumos en saldo negativo muestran etiqueta `Negativo` y el déficit por comprar.

### 2.3 Arquitectura Multi-Tanda (Bases Compartidas y Combos)
- Sin migración SQL adicional (`product_recipe_mappings` ya admite múltiples filas por `product_id`), se actualizó `BatchRecipeService` (`getProductBatchComposition`, `saveProductBatchMapping` y `getProductsProductionCapacity` con `mergeMaterialRequirements`) y `ProductBatchMappingModal.vue` (`+ Agregar base`) para permitir que un producto se componga de varias tandas/bases simultáneas.
- En `dulcefe-dev` se consolidaron **4 bases compartidas** eliminando `41` filas duplicadas de ingredientes:
  1. `Base: Masa Sablée Mini Tartaleta (5 cm)` (`id: 31`, `30 und`).
  2. `Base: Crema Pastelera Universal` (`id: 32`, `30 und`).
  3. `Base: Masa Hojaldre Madre` (`id: 33`, `150 und`: Harina `700 g`, Sal `9 g`, Margarina para hojaldre `600 g`).
  4. `Base: Masa y Aderezo de Empanaditas` (`id: 34`, `35 und`).

---

## 3. Reglas Culinarias y de Costeo Registradas en `dulcefe-dev`

Todas las cantidades de ingredientes en `base_recipe_items` se registraron estrictamente como **números enteros** para uso directo en balanza de cocina (sin decimales), con unidades estandarizadas en `g`, `ml` y `und`.

1. **Grasas estandarizadas:** Se usa **Margarina** (`2000 g = S/ 30.00`) en todas las recetas generales y **Margarina para hojaldre** (`1000 g = S/ 22.00`) en la familia de hojaldre.
2. **Brownies (media receta para 1 molde):** Se registra exactamente la mitad de la receta completa (Harina `38 g`, Cacao `18 g`, Huevo `2 und`, Azúcar `100 g`, Margarina `75 g`, Chocolate bitter `100 g`, Vainilla `3 ml`) porque se hornea en un único molde manteniendo el sabor con menor altura.
3. **Alfajores (con y sin chispas / relleno variable):** Se registran dos tandas maestras: **Alfajores Clásicos** (sin chispas, relleno manjar blanco o fudge o mitad/mitad) y **Alfajores con Chispas de Chocolate** (misma base + `300 g` de chispas).
4. **Familia Hojaldre (base dividida en 3):** La receta madre de masa hojaldre rinde para 3 tipos de bocaditos; por ello cada producto de hojaldre incorpora **1/3 de la masa** redondeada a enteros (`Harina 233 g`, `Sal 3 g`, `Margarina para hojaldre 200 g`) más sus propios rellenos/acabados:
   - **Empanaditas Mixtas:** + jamón `250 g`, queso `250 g`, orégano `10 g`.
   - **Enrollados de Hot Dog:** + hot dog (`Pack Suiza 600 g`, `15 und = S/ 13.00`, cada unidad se corta longitudinalmente en 4 bastones largos).
   - **Orejitas de Hojaldre:** + azúcar adicional para laminado/caramelizado (`150 g`).
   - **Canastitas de Aceituna:** + aceituna estimada (`200 g`).
   - **Mini Milhojitas:** + relleno intercambiable (manjar blanco, fudge o crema pastelera).
5. **Empanaditas de Carne y Pollo (proteínas separadas):** Se registran como dos tandas maestras independientes compartiendo la misma masa y aderezo base, variando únicamente la proteína (`Carne molida 300 g` con costo calibrado `400 g = S/ 10.00` vs `Pollo en cubitos 300 g`). Sin presentación `x100` (pedidos de 100 se componen de 2 cajas `x50`).
6. **Familia de Kekes (7 tandas maestras — 100% cubierta):**
   - **Huevos calibrados (+1 huevo extra):** `Keke de Naranja`, `Keke de Vainilla` y `Keke de Chocolate` registrados con **`4 huevos`**.
   - **Proporciones de azúcar en enteros:** `Keke Marmoleado` (`125 g` blanca + `125 g` rubia), `Keke de Vainilla` (`150 g` blanca + `50 g` rubia, 3/4 y 1/4), `Keke de Chocolate` (`110 g` blanca + `110 g` rubia), `Keke de Plátano` (`150 g` blanca + `150 g` rubia).
   - **Keke de Zanahoria:** conversión de harina leudante a `250 g` harina + `15 g` polvo de hornear, `200 g` zanahoria, `5 g` bicarbonato y `5 g` canela.
   - **Keke de Plátano (`id: 70` y `id: 71`, visibles):** separado en dos tandas (`Keke de Plátano Clásico` y `Keke de Plátano con Chispas` `+ 160 g` de chispas) para molde #24.
   - **Empaque actual Kekes:** `1 und` `Bolsa Kraft Dulce Fe (Mediana)` + `1 und` `Base de cartón para keke` (`S/ 1.00`).
7. **Familia Mini Tartaletas (4 sabores / 12 presentaciones — molde 5 cm = `30 und` por tanda):**
   - **Masa sablée exclusiva para mini tartaletas:** `250 g` harina, `125 g` margarina, `150 g` azúcar en polvo, `5 ml` vainilla y `1 und` huevo (en cocina solo se usa la yema, pero almacén descuenta `1` huevo entero).
   - **Crema Pastelera Universal integrada:** `500 ml` leche, `125 g` azúcar blanca, `3 und` huevo (3 yemas en cocina), `50 g` maicena, `10 ml` vainilla, `60 g` margarina y `5 g` canela en rama.
   - **Coberturas calibradas:** Maracuyá (`150 g` + `10 g` maicena + `50 g` azúcar), Fresa (`150 g`), Durazno en conserva (`200 g`, lata `820 g = S/ 8.00`), Frutos Rojos (`100 g` fresa + `80 g` arándanos `250 g = S/ 10.00` + `50 g` azúcar + `15 g` maicena).
   - **Empaque Mini Tartaletas:** `Caja de bocaditos` (`1` para `x12`/`x25`, `2` para `x50`) + `Pirotines de repostería` (`12`/`25`/`50`).
8. **Ajustes de catálogo aplicados en `dulcefe-dev`:**
   - **Mini Milhojitas** movidas a `bocaditos-eventos` con presentaciones `x25`, `x50` y `x100` (sin `x12` y sin versión grande por el momento).
   - **Orejitas de Hojaldre (Caja x100)**, **Keke de Plátano** (`id: 70`) y **Keke de Plátano con Chispas** (`id: 71`) agregados al catálogo.
   - **Combo Bocaditos Surtidos (Pack x50)** (`id: 26`) ocultado temporalmente (`is_visible = false`) hasta definir lógica de combos surtidos.
   - **Domo Transparente Individual** eliminado de `raw_materials`.
   - Precios calibrados: `Limón 25 und = S/ 4.00`, `Leche en polvo 250 g = S/ 4.00`, `Aceite vegetal 900 ml = S/ 7.00`, `Hot dog (Pack Suiza 600 g) 15 und = S/ 13.00`, `Carne molida 400 g = S/ 10.00`, `Bicarbonato de sodio 100 g = S/ 5.90`, `Vinagre blanco 1000 ml = S/ 5.00`, `Naranja de jugo 5 und = S/ 3.00`, `Plátano maduro 1000 g = S/ 2.00`, `Durazno en conserva 820 g = S/ 8.00`, `Arándanos 250 g = S/ 10.00`.

---

## 4. Calibración Final, Insumos Porcionados y Persistencia de CIF (2026-12-21)

### 4.1 Calibración Culinaria Completa en `dulcefe-dev`
- **Totales verificados en `dulcefe-dev` (`vsqmstoiexuqndunorio`):** **57 insumos**, **36 tandas maestras** (incluyendo **6 bases compartidas** y `0` tandas huérfanas), **50 rendimientos (`recipe_yields`)** y **75 productos mapeados** (`66` productos visibles para lanzamiento + `15` ocultos de pos-lanzamiento).
- **Documentación maestra de gramajes y mermas:** se creó [[estandarizacion-gramajes-rendimientos-mermas]] como SSOT de pesos crudos, mermas operativas y gramaje exacto por pieza para cocina y futura ficha de recetas.
- **Nuevas bases compartidas y separaciones:**
  - `Base: Decoración Chantilly (Mini Tartaletas)` (`200 ml` -> `45 und`, `~4 ml/pieza`) enlazada a las 12 presentaciones de Mini Tartaletas.
  - Separación de `Base: Masa Empanaditas Tradicionales` (`65 und`) y `Base: Aderezo Empanaditas` (`100 und`) + proteínas `Carne`/`Pollo` (`100 und`).
  - Rendimientos por formato de corte en `Base: Masa Hojaldre Madre` (`200` Empanaditas Mixtas, `150` Mini Milhojitas, `175` Orejitas, `180` Enrolladitos de Hot Dog, `195` Canastillas de Aceituna).
- **Nuevos productos comerciales:**
  - `Brownie Clásico de Chocolate (Caja x12)` (corte 4x3, junto a `Caja x9` corte 3x3 y `Mini Brownies 6x6` de `36 und`).
  - `Piononitos` (`id` 73–75, visibles), `Enrolladitos de Hot Dog` (`id` 76–78, visibles) y `Canastillas de Aceituna` (`id` 79–81, ocultos).
  - Los 5 `Vasos Cuchareables` (`id` 47–51) ocultados (`is_visible = false`) para el lanzamiento.

### 4.2 Vista de Escandallo Porcionado y Persistencia de CIF (Migración #25)
- **Migración #25 (`20261222033548_add_product_cif_columns.sql`):** añade `utilities_cost`, `labor_minutes` y `labor_rate_per_minute` (`0.15` soles/min = `S/ 9.00/h`) a `public.products` con restricciones `CHECK >= 0`.
- **Insumos porcionados en API y UI:** `BatchRecipeService.getProductBatchComposition` (`GET /api/admin/product-recipes/:productId/composition`) ahora retorna `prorated_ingredients[]` consolidados por materia prima (y corrige el redondeo de `cost_per_unit` a 4 decimales para insumos en gramos).
- **Flujo unificado en `AdminRecipesTab.vue`:**
  - Desglose automático de `Insumos Porcionados por Tanda` + `Empaques Directos`, ocultando el formulario antiguo de insumo directo detrás de un toggle discreto cuando el producto usa tandas.
  - Indicador de rendimiento por tanda (`Rinde X u`) al lado de `Costo Tandas`.
  - Calculadora de Mano de Obra por minutos en tiempo real (`min × S/ 0.15/min`) + Servicios, persistidos junto con el precio al hacer clic en `Guardar Precio y CIF en Vitrina` (`PUT /api/products/:id`).
  - Tarjeta dedicada `Precio de Venta y Vitrina` con candado de costeo obligatorio, alerta de pérdida y atajos adaptativos (`20% / 25% / 30% / 35% neto` cuando incluye CIF; `50% x2 / 67% x3 / 75% x4 / 80% x5` cuando es solo costo directo).
  - Persistencia de sub-pestaña y producto seleccionado en la URL (`?tab=escandallo&subtab=products&productId=...`) para evitar perder contexto al recargar.

---

## 5. Pendientes Exactos para Lanzamiento en Producción (`dulcefe-prod`)

- **Ajustes manuales en `dulcefe-dev`:** calibrar `Servicios`, `Mano de Obra (min)` y `Precio en Vitrina` producto por producto, y subir fotos de `Piononitos` (`id` 73–75) y `Enrolladitos de Hot Dog` (`id` 76–78).
- **Pase GitOps (`dev` -> `main`):** aplicar automáticamente Migraciones #24 (`store_settings`) y #25 (`products` CIF) en `dulcefe-prod` y desplegar en Vercel.
- **Storage de `dulcefe-prod`:** copiar `catalog/keke-platano.jpg`, `catalog/keke-platano-chispas.jpg`, y las nuevas fotos de `Piononitos` y `Enrolladitos de Hot Dog` al bucket `product_images` de producción (`rklxfrwzuwjvnfcdhmei`).
- **Replicación de datos calibrados (`dev` -> `prod`):** sincronizar insumos, productos (reescribiendo URLs a `rklxfrwzuwjvnfcdhmei`), tandas, rendimientos, mapeos, empaques y `store_settings`.
- **Pos-lanzamiento:** `Vasos Cuchareables 12 oz` (5 productos), `Mini Triples` (6 productos), `Canastillas de Aceituna` (3 productos), `Combo Bocaditos Surtidos` (1 producto) y enlaces de redes sociales en `store_settings`.
