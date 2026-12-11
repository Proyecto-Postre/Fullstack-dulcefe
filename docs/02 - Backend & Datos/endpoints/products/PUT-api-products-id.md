---
tipo: api-endpoint
metodo: PUT
ruta: /api/products/:id
autenticacion: true
rol_requerido: ADMIN
estado: produccion
---

# ⚡ `PUT` /api/products/:id

## 🎯 Propósito
Actualiza los datos comerciales (nombre, precio, stock, imagen) de un postre existente.

## 🔐 Requisitos de Seguridad
* **Auth:** 🔒 `requireAdmin(event)`.

## 📥 Request (Payload)
* **Route Params:** `id` (number, requerido).
* **Headers:** `Content-Type: application/json`, `Authorization: Bearer <TOKEN>`
```json
{
  "name": "Mini Alfajores Clásicos (Caja x50)",
  "price": 34.00,
  "stock": 12,
  "image_url": "https://[project].supabase.co/storage/v1/object/public/product_images/catalog/alfajores-clasicos.jpg",
  "category_id": "bocaditos",
  "description": "Mini alfajores artesanales rellenos de manjar blanco.",
  "shelf_life": "5-7 días",
  "portions": 50,
  "parent_product_id": 1,
  "variant_label": "Caja x50",
  "is_featured": false
}
```

## 📤 Response
### ✅ `200 OK`
```json
{
  "success": true,
  "message": "Producto actualizado correctamente en Dulce Fe",
  "data": [
    {
      "id": 2,
      "name": "Mini Alfajores Clásicos (Caja x50)",
      "price": 34.00,
      "stock": 12,
      "image_url": "https://[project].supabase.co/storage/v1/object/public/product_images/catalog/alfajores-clasicos.jpg",
      "category_id": "bocaditos",
      "description": "Mini alfajores artesanales rellenos de manjar blanco.",
      "shelf_life": "5-7 días",
      "portions": 50,
      "parent_product_id": 1,
      "variant_label": "Caja x50",
      "is_featured": false,
      "created_at": "2026-12-09T18:00:00.000Z"
    }
  ]
}
```

## ❌ Manejo de Errores Comunes
* `401 Unauthorized` / `403 Forbidden`: Acceso no autorizado.
* `404 Not Found`: El producto a editar no existe.
