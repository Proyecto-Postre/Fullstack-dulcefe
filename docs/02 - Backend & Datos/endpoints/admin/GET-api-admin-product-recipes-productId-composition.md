---
tipo: api-endpoint
metodo: GET
ruta: /api/admin/product-recipes/:productId/composition
autenticacion: true
rol_requerido: ADMIN
modulo: tandas-maestras
fase: 8
---

# `GET` /api/admin/product-recipes/:productId/composition

## Propósito
Devuelve la composición Multi-Tanda completa de un producto comercial para alimentar la vista de costeo ([AdminRecipesTab.vue](file:///d:/Antigravity%20Proyects/ProyectoPostre/fullstack_dulcefe/app/components/admin/AdminRecipesTab.vue)) y el modal de configuración de tandas y empaques ([ProductBatchMappingModal.vue](file:///d:/Antigravity%20Proyects/ProyectoPostre/fullstack_dulcefe/app/components/admin/ProductBatchMappingModal.vue)). Incluye el arreglo `mappings[]` con todas las tandas/bases vinculadas, `prorated_ingredients[]` (insumos prorrateados y consolidados automáticamente según `units_contained / yield_units`, con sus bases de origen `sources[]`), `dough_total_cost`, `packaging_items[]` y `total_product_cost` (manteniendo `mapping` apuntando a `mappings[0] ?? null` por compatibilidad retroactiva).

## Requisitos de Seguridad
* **Auth:** `requireAdmin(event)`
* **Servicio:** `BatchRecipeService.getProductBatchComposition`

---

## Response

### `200 OK`
```json
{
  "success": true,
  "data": {
    "product_id": 56,
    "mapping": {
      "id": 101,
      "recipe_yield_id": 37,
      "size_name": "Mini 5cm",
      "yield_units": 30,
      "units_contained": 12,
      "unit_piece_cost": 0.15,
      "base_recipe_id": 31,
      "base_recipe_name": "Base: Masa Sablée Mini Tartaleta (5 cm)",
      "portion_fraction": 0.4,
      "dough_cost": 1.8
    },
    "mappings": [
      {
        "id": 101,
        "recipe_yield_id": 37,
        "size_name": "Mini 5cm",
        "yield_units": 30,
        "units_contained": 12,
        "unit_piece_cost": 0.15,
        "base_recipe_id": 31,
        "base_recipe_name": "Base: Masa Sablée Mini Tartaleta (5 cm)",
        "portion_fraction": 0.4,
        "dough_cost": 1.8
      }
    ],
    "dough_total_cost": 4.79,
    "prorated_ingredients": [
      {
        "raw_material_id": 10,
        "material_name": "Harina",
        "unit": "g",
        "quantity_used": 85.71,
        "cost_per_unit": 0.004,
        "total_cost": 0.34,
        "sources": ["Base: Masa Sablée Mini Tartaleta (5 cm)"]
      }
    ],
    "packaging_items": [
      {
        "id": 201,
        "raw_material_id": 42,
        "material_name": "Caja de bocaditos",
        "unit": "und",
        "quantity_used": 1,
        "unit_cost": 0.52,
        "total_cost": 0.52
      }
    ],
    "total_product_cost": 5.79
  }
}
```
