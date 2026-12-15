---
tipo: api-endpoint
metodo: POST
ruta: /api/products/upload
autenticacion: true
rol_requerido: ADMIN
estado: produccion
---

# ⚡ `POST` /api/products/upload

## 🎯 Propósito
Sube archivos de imagen validados por Magic Bytes directamente al bucket público `product_images` en Supabase Storage con nombre único UUIDv4 y retorna la URL pública permanente.

## 🔐 Requisitos de Seguridad
* **Auth:** 🔒 `requireAdmin(event)`.
* **Validación de contenido:** Inspección estricta por Magic Bytes (`server/utils/image-validator.ts`) y límite máximo de **2 MB** por imagen.

## 📥 Request (Payload)
* **Headers:** `Content-Type: multipart/form-data`, `Authorization: Bearer <TOKEN>`
* **Body:** Form data con campo `file` (Buffer de imagen JPEG, PNG o WEBP).

## 📤 Response
### ✅ `200 OK`
```json
{
  "success": true,
  "url": "https://[project].supabase.co/storage/v1/object/public/product_images/550e8400-e29b-41d4-a716-446655440000.jpg"
}
```

## ❌ Manejo de Errores Comunes
* `400 Bad Request`: Archivo no adjunto (`MISSING_FILE`), datos inválidos (`INVALID_FILE`), formato no permitido o imagen mayor a 2 MB (`INVALID_IMAGE`).
* `500 Internal Server Error`: Error de carga en Supabase Storage (`STORAGE_UPLOAD_ERROR`).
