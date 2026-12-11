---
tipo: api-endpoint
metodo: GET
ruta: /api/profile/orders
autenticacion: true
rol_requerido: USER
estado: produccion
---

# `GET` /api/profile/orders

## Propósito
Retorna el historial completo de pedidos del cliente autenticado, incluyendo los ítems y productos asociados. Además, ejecuta una **auto-vinculación segura de pedidos de invitado** si el teléfono registrado en `profiles.phone` (formato 9 dígitos Perú o `+51`) coincide con pedidos previos sin `profile_id`.

## Requisitos de Seguridad
* **Auth:** `requireUser(event)` (sesión activa de Supabase Auth con normalización de `id` / `sub`).
* **Aislamiento:** Solo consulta y vincula órdenes correspondientes al `userId` autenticado.

## Request
* **Headers:** `Authorization: Bearer <TOKEN>` o cookie de sesión Supabase.

## Response
### `200 OK`
```json
{
  "success": true,
  "data": [
    {
      "id": "b4840e11-...",
      "created_at": "2026-12-10T15:30:00.000Z",
      "status": "completed",
      "total_amount": 64.00,
      "delivery_date": "2026-12-11",
      "delivery_time": "08:00 - 10:00",
      "notes": null,
      "address": "Av. Ejemplo 123, Miraflores",
      "tracking_token": "a1b2c3d4...",
      "order_items": [
        {
          "id": 101,
          "product_id": 2,
          "quantity": 2,
          "price_at_time": 32.00,
          "products": {
            "id": 2,
            "name": "Mini Alfajores Clásicos (Caja x50)",
            "price": 32.00,
            "image_url": "https://[project].supabase.co/storage/v1/object/public/product_images/catalog/alfajores-clasicos.jpg"
          }
        }
      ]
    }
  ]
}
```

## Manejo de Errores Comunes
* `401 Unauthorized` (`UNAUTHORIZED`): Sesión inexistente o expirada.
* `500 Internal Server Error` (`ORDERS_FETCH_FAILED`): Error al consultar las órdenes en PostgreSQL.
