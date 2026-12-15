---
tipo: api-endpoint
metodo: GET
ruta: /api/admin/products/production-capacity
autenticacion: true
rol_requerido: ADMIN
modulo: dashboard-vitrina
fase: 8
ultima_actualizacion: 2026-12-15
---

# `GET` /api/admin/products/production-capacity

## Propósito
Calcula en lote (sin consultas N+1) la **capacidad estimada de producción** de todos los productos del catálogo a partir del inventario real de materias primas y empaques (`raw_materials.stock`), evaluando recetas de tanda (`product_recipe_mappings` + `base_recipe_items`), empaques directos (`product_packaging_items`) y recetas directas (`recipe_items`).

Alimenta la columna **Insumos** de la Vitrina Comercial administrativa (`AdminProductsTab.vue`) bajo el modelo 100% a pedido.

## Requisitos de Seguridad
* **Auth:** `requireAdmin(event)`

---

## Clasificación de Estados (`status`)
* `out_of_materials`: `producible_units === 0` (falta al menos un insumo o empaque para preparar 1 pedido).
* `low_materials`: `producible_units` entre `1` y `2` (alerta preventiva de insumo por agotarse).
* `ok`: `producible_units >= 3` (capacidad suficiente en almacén).
* `no_recipe`: `producible_units === null` (el producto aún no tiene receta ni empaque vinculado en Escandallo).

---

## Response

### `200 OK`
```json
{
  "success": true,
  "data": {
    "1": {
      "product_id": 1,
      "status": "low_materials",
      "producible_units": 1,
      "limiting_material": {
        "material_name": "Manjar blanco",
        "unit": "g",
        "required": 300,
        "available": 550
      },
      "critical_materials": [
        {
          "material_name": "Manjar blanco",
          "unit": "g",
          "required": 300,
          "available": 550
        }
      ]
    },
    "63": {
      "product_id": 63,
      "status": "no_recipe",
      "producible_units": null,
      "limiting_material": null,
      "critical_materials": []
    }
  },
  "items": [
    {
      "product_id": 1,
      "product_name": "Mini Alfajores Clásicos (Caja x25)",
      "price": 18,
      "image_url": "https://.../catalog/alfajores-clasicos.jpg",
      "status": "low_materials",
      "producible_units": 1,
      "limiting_material": {
        "material_name": "Manjar blanco",
        "unit": "g",
        "required": 300,
        "available": 550
      },
      "critical_materials": [
        {
          "material_name": "Manjar blanco",
          "unit": "g",
          "required": 300,
          "available": 550
        }
      ]
    }
  ]
}
```
