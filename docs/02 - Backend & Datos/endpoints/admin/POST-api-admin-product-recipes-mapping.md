---
tipo: api-endpoint
metodo: POST
ruta: /api/admin/product-recipes/mapping
autenticacion: true
rol_requerido: ADMIN
modulo: tandas-maestras
fase: 8
---

# `POST` /api/admin/product-recipes/mapping

## Propósito
Configura y guarda la composición Multi-Tanda de un postre del catálogo vinculando una o varias tandas/bases compartidas (`product_recipe_mappings`) y sus ítems de empaque directo (`product_packaging_items`). Acepta tanto el arreglo `mappings[]` (Multi-Tanda) como `mapping` individual por compatibilidad retroactiva, y deduplica filas repetidas por `recipe_yield_id`.

## Requisitos de Seguridad
* **Auth:** `requireAdmin(event)`
* **Servicio:** `BatchRecipeService.saveProductBatchMapping`

---

## Request Body
```json
{
  "product_id": 56,
  "mappings": [
    {
      "product_id": 56,
      "recipe_yield_id": 37,
      "units_contained": 12
    },
    {
      "product_id": 56,
      "recipe_yield_id": 38,
      "units_contained": 12
    },
    {
      "product_id": 56,
      "recipe_yield_id": 33,
      "units_contained": 12
    }
  ],
  "packaging_items": [
    {
      "product_id": 56,
      "raw_material_id": 42,
      "quantity_used": 1
    },
    {
      "product_id": 56,
      "raw_material_id": 43,
      "quantity_used": 12
    }
  ]
}
```

---

## Response

### `200 OK`
Retorna la composición recalculada (`ProductBatchComposition`), idéntica a `GET /api/admin/product-recipes/:productId/composition`:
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
