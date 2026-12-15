---
tipo: api-endpoint
metodo: GET
ruta: /api/admin/dashboard/at-risk-products
autenticacion: true
rol_requerido: ADMIN
modulo: dashboard-vitrina
fase: 7
ultima_actualizacion: 2026-12-15
---

# `GET` /api/admin/dashboard/at-risk-products

## Propósito
Evalúa en lote todos los productos del catálogo usando `BatchRecipeService.getProductsProductionCapacity` y devuelve aquellos que requieren atención inmediata en el Dashboard Administrativo:
* **Sin insumos (`out_of_materials`):** `producible_units === 0`.
* **Por agotarse (`low_materials`):** `producible_units` entre `1` y `2` pedidos posibles.

Los resultados se devuelven ordenados de mayor a menor criticidad (`producible_units` ascendente).

## Requisitos de Seguridad
* **Auth:** `requireAdmin(event)`

---

## Response

### `200 OK`
```json
{
  "success": true,
  "data": [
    {
      "product_id": 10,
      "product_name": "Caja x 6 Roles de Canela Clásicos",
      "price": 45,
      "image_url": "https://.../roles-canela.jpg",
      "status": "out_of_materials",
      "producible_units": 0,
      "limiting_material": {
        "material_name": "Caja Kraft para 6 roles",
        "unit": "und",
        "required": 1,
        "available": 0
      },
      "critical_materials": [
        {
          "material_name": "Caja Kraft para 6 roles",
          "unit": "und",
          "required": 1,
          "available": 0
        }
      ]
    },
    {
      "product_id": 1,
      "product_name": "Mini Alfajores Clásicos (Caja x25)",
      "price": 18,
      "image_url": "https://.../alfajores-clasicos.jpg",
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
