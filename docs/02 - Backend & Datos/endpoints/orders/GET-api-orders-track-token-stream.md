---
tipo: api-endpoint
metodo: GET
ruta: /api/orders/track/:token/stream
autenticacion: false
rol_requerido: PUBLIC
estado: produccion
---

# `GET` /api/orders/track/:token/stream

## Propósito
Abre un canal persistente **Server-Sent Events (SSE)** en tiempo real para el seguimiento de un pedido mediante su token criptográfico HMAC-SHA256, reemplazando el polling periódico por notificaciones inmediatas de cambio de estado (`pending` -> `processing` -> `ready` -> `completed` / `cancelled`).

## Requisitos de Seguridad
* **Auth:** Acceso público con token opaco (no requiere sesión ni JWT).
* **Validación:** Formato estricto de `token` validado con `isValidTrackingTokenFormat(token)` (64 caracteres hexadecimales en minúscula).

## Request
* **Route Params:** `token` (string, 64 hex lowercase, requerido).
* **Headers:** `Accept: text/event-stream`

## Response (`200 OK` — `text/event-stream`)
El servidor utiliza `createEventStream(event)` y emite eventos JSON por el stream:
1. **Conexión inicial:**
   ```json
   {
     "type": "connected",
     "token": "a1b2c3d4",
     "timestamp": "2026-12-11T12:00:00.000Z"
   }
   ```
2. **Actualización de estado (`order:token:<token>`):**
   ```json
   {
     "type": "order_updated",
     "status": "ready",
     "timestamp": "2026-12-11T12:15:00.000Z"
   }
   ```
3. **Heartbeat anti-timeout (cada 25 segundos):**
   ```json
   {
     "type": "ping"
   }
   ```

Al cerrarse la conexión del cliente (`eventStream.onClosed`), se limpia el temporizador de heartbeat y se desuscribe el listener del bus `orderEvents`.

## Manejo de Errores Comunes
* `400 Bad Request` (`INVALID_TRACKING_TOKEN`): El token proporcionado no cumple el formato HMAC-SHA256 de 64 caracteres hexadecimales.

## Referencias
* [[patron-tiempo-real-sse]]
* [[ADR-007-tiempo-real-server-sent-events]]
* [[GET-api-orders-track-token]]
