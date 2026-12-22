---
tipo: api-endpoint
metodo: PUT
ruta: /api/products/:id
autenticacion: true
rol_requerido: ADMIN
estado: produccion
---

# `PUT` /api/products/:id

## Propósito
Actualiza los datos comerciales, disponibilidad, visibilidad y costos indirectos de fabricación (CIF: `utilities_cost`, `labor_minutes`, `labor_rate_per_minute`) de un producto existente.

## Requisitos de Seguridad
* **Auth:** `requireAdmin(event)`.
* **Servicio:** `CatalogService.updateProduct` (alias delegado también en `PUT /api/admin/products/:id`).

## Request (Payload)
* **Route Params:** `id` (number, requerido).
* **Headers:** `Content-Type: application/json`, `Authorization: Bearer <TOKEN>`
```json
{
  "name": "Mini Alfajores Clásicos (Caja x50)",
  "price": 34.00,
  "image_url": "https://[project].supabase.co/storage/v1/object/public/product_images/catalog/alfajores-clasicos.jpg",
  "category_id": "bocaditos-eventos",
  "description": "Mini alfajores artesanales rellenos de manjar blanco.",
  "shelf_life": "5-7 días",
  "portions": 50,
  "parent_product_id": 1,
  "variant_label": "Caja x50",
  "is_featured": false,
  "is_available": true,
  "is_visible": true,
  "utilities_cost": 2.00,
  "labor_minutes": 60,
  "labor_rate_per_minute": 0.15
}
```

## Response
### `200 OK`
```json
{
  "success": true,
  "message": "Producto actualizado correctamente en Dulce Fe",
  "data": [
    {
      "id": 2,
      "name": "Mini Alfajores Clásicos (Caja x50)",
      "price": 34.00,
      "image_url": "https://[project].supabase.co/storage/v1/object/public/product_images/catalog/alfajores-clasicos.jpg",
      "category_id": "bocaditos-eventos",
      "description": "Mini alfajores artesanales rellenos de manjar blanco.",
      "shelf_life": "5-7 días",
      "portions": 50,
      "parent_product_id": 1,
      "variant_label": "Caja x50",
      "is_featured": false,
      "is_available": true,
      "is_visible": true,
      "utilities_cost": 2.00,
      "labor_minutes": 60,
      "labor_rate_per_minute": 0.15,
      "created_at": "2026-12-09T18:00:00.000Z"
    }
  ]
}
```

## Manejo de Errores Comunes
* `401 Unauthorized` / `403 Forbidden`: Acceso no autorizado.
* `400 Bad Request`: Falta el ID del producto en la URL.
* `500 Internal Server Error`: Error de actualización en base de datos.
