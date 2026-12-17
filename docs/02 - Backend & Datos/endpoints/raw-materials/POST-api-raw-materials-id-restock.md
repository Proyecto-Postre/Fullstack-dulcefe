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
Registra una compra o reposición de almacén (`+ Compra`) sumando la cantidad comprada sobre el stock actual del insumo (ERP Opción 2). Si el insumo tenía saldo negativo por consumo en producción (ej. `-500 g`) y se registra una compra de `1000 g`, el nuevo saldo se compensa automáticamente a `+500 g`. Opcionalmente actualiza `purchase_price` y `purchase_quantity` si el precio o tamaño del paquete cambió, y registra trazabilidad en `inventory_movements` (`type: 'manual_adjustment'`) y `audit_events` (`action: 'stock.adjust'`).

## Requisitos de Seguridad
* **Auth:** `requireAdmin(event)`.
* **Cliente BD:** `getAdminSupabaseClient(event)` (Service Role).

## Request (Payload)
* **Route Params:** `id` (number, requerido).
```json
{
  "quantity_added": 1000,
  "purchase_price": 30.0,
  "purchase_quantity": 2000,
  "reason": "Compra de reposición semanal"
}
```
* `quantity_added` (number, requerido, `> 0`): cantidad a sumar en la unidad base del insumo (`g`, `ml` o `und`).
* `purchase_price` (number, opcional, `>= 0`): nuevo precio de compra del paquete si varió.
* `purchase_quantity` (number, opcional, `> 0`): nuevo tamaño del paquete en unidad base si cambió el formato de compra.
* `reason` (string, opcional): motivo o nota para la bitácora de Kárdex (por defecto: `'Compra / Reposición de almacén'`).

## Response
### `200 OK`
```json
{
  "success": true,
  "message": "Compra registrada correctamente en almacén",
  "data": {
    "id": 12,
    "name": "Margarina",
    "unit": "g",
    "stock": 500,
    "purchase_price": 30.0,
    "purchase_quantity": 2000
  },
  "balance": {
    "stock_before": -500,
    "quantity_delta": 1000,
    "stock_after": 500
  }
}
```

## Manejo de Errores Comunes
* `400 Bad Request`: ID inválido o `quantity_added <= 0`.
* `401 Unauthorized` / `403 Forbidden`: Sesión ausente o sin rol administrador.
* `404 Not Found`: Insumo no encontrado en `raw_materials`.
