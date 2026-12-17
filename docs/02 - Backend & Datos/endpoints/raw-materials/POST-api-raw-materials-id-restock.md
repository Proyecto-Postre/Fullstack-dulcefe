---
tipo: api-endpoint
metodo: POST
ruta: /api/raw-materials/:id/restock
autenticacion: true
rol_requerido: ADMIN
estado: produccion
---

# `POST` /api/raw-materials/:id/restock

## Propósito
Registra una compra o reposición de almacén (`+ Compra`) sumando la cantidad comprada sobre el stock actual del insumo (ERP Opción 2). Si el insumo tenía saldo negativo por consumo en producción (ej. `-500 g`) y se registra una compra de `1000 g`, el nuevo saldo se compensa automáticamente a `+500 g`. Opcionalmente actualiza `purchase_price` si el precio de compra cambió, y registra trazabilidad en `inventory_movements` y `audit_events`.

## Requisitos de Seguridad
* **Auth:** `requireAdmin(event)`.
* **Cliente BD:** `getAdminSupabaseClient(event)` (Service Role).

## Request (Payload)
* **Route Params:** `id` (number, requerido).
```json
{
  "quantity_added": 1000,
  "purchase_price": 30.0,
  "notes": "Compra de reposición semanal"
}
```
* `quantity_added` (number, requerido, `> 0`): cantidad en la unidad base del insumo (`g`, `ml` o `und`).
* `purchase_price` (number, opcional, `>= 0`): nuevo precio de compra del paquete/formato si varió.
* `notes` (string, opcional): nota libre para la bitácora de Kárdex.

## Response
### `200 OK`
```json
{
  "success": true,
  "data": {
    "id": 12,
    "name": "Margarina",
    "unit": "g",
    "stock": 500,
    "purchase_price": 30.0
  },
  "restock": {
    "stock_before": -500,
    "quantity_delta": 1000,
    "stock_after": 500
  }
}
```

## Manejo de Errores Comunes
* `400 Bad Request`: ID inválido, `quantity_added <= 0` o `purchase_price < 0`.
* `401 Unauthorized` / `403 Forbidden`: Sesión ausente o sin rol administrador.
* `404 Not Found`: Insumo no encontrado en `raw_materials`.
