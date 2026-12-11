---
tipo: api-endpoint
metodo: POST
ruta: /api/products
autenticacion: true
rol_requerido: ADMIN
estado: produccion
---

# ⚡ `POST` /api/products

## 🎯 Propósito
Crea y publica un nuevo postre en el catálogo general.

## 🔐 Requisitos de Seguridad
* **Auth:** 🔒 `requireAdmin(event)` (JWT de Supabase con `is_admin: true`).

## 📥 Request (Payload)
* **Headers:** `Content-Type: application/json`, `Authorization: Bearer <TOKEN>`
```json
{
  "name": "Mini Alfajores Clásicos (Caja x50)",
  "price": 32.00,
  "stock": 8,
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
  "message": "Producto creado exitosamente en el catálogo de Dulce Fe",
  "data": [
    {
      "id": 2,
      "name": "Mini Alfajores Clásicos (Caja x50)",
      "price": 32.00,
      "stock": 8,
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
* `400 Bad Request`: `name` o `price` ausentes en el cuerpo.
* `401 Unauthorized`: Token no provisto o sesión expirada.
* `403 Forbidden`: Usuario autenticado no tiene privilegios de administrador.
