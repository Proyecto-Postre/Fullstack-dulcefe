---
tipo: informe-ejecucion
fase: 8
modulo: escandallo-inventario-flexible
fecha: 2026-12-17
estado: completado-dev
relacionado:
  - "[[formulas-costeo]]"
  - "[[plan-tandas-porcionamiento-recetas]]"
  - "[[POST-api-raw-materials-id-restock]]"
  - "[[PATCH-api-admin-orders-id-status]]"
---

# Informe de Ejecución: Escandallo Base en Dev e Inventario Flexible (ERP Opción 2)

## 1. Resumen Ejecutivo

Se implementó el modelo **ERP Opción 2 (Inventario Flexible con Saldo Negativo y `+ Compra`)** en backend y frontend, junto con la carga completa y calibrada de **48 insumos**, **19 tandas maestras (`base_recipes`)**, **137 ítems de receta en cantidades enteras**, **25 rendimientos (`recipe_yields`)**, **46 enlaces producto-receta (`product_recipe_mappings`)** y **46 enlaces de empaque (`product_packaging_items`)** en el entorno `dulcefe-dev` (`vsqmstoiexuqndunorio`).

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
6. **Ajustes de catálogo aplicados en `dulcefe-dev`:**
   - **Mini Milhojitas** movidas a `bocaditos-eventos` con presentaciones `x25`, `x50` y `x100` (sin `x12` y sin versión grande por el momento).
   - **Orejitas de Hojaldre (Caja x100)** agregada al catálogo.
   - **Domo Transparente Individual** eliminado de `raw_materials`.
   - Precios calibrados: `Limón 25 und = S/ 4.00`, `Leche en polvo 250 g = S/ 4.00`, `Aceite vegetal 900 ml = S/ 7.00`, `Hot dog (Pack Suiza 600 g) 15 und = S/ 13.00`, `Carne molida 400 g = S/ 10.00`.

---

## 4. Pendientes Explícitos (Próxima Iteración)

- **3 familias de recetas pendientes de entrega por negocio (22 productos) + 1 combo mixto (`Combo Bocaditos Surtidos`):** Mini Tartaletas (sabores), Kekes y Vasos Cuchareables 12 oz.
- **Replicación a Producción (`rklxfrwzuwjvnfcdhmei`):** Se ejecutará únicamente después de validar el funcionamiento completo en `dulcefe-dev` y completar las recetas pendientes.
