import type { Database } from './database.types'

export type ProductRow = Database['public']['Tables']['products']['Row']

export interface CatalogProduct {
  id: number
  name: string
  price: number
  image_url: string | null
  description?: string | null
  is_featured?: boolean | null
  category_id?: string | null
  shelf_life?: string | null
  portions?: number | null
  parent_product_id?: number | null
  variant_label?: string | null
  is_available?: boolean | null
  is_visible?: boolean | null
  utilities_cost?: number | null
  labor_minutes?: number | null
  labor_rate_per_minute?: number | null
  created_at?: string
  updated_at?: string
}

export type ProductionCapacityStatus = 'out_of_materials' | 'low_materials' | 'ok' | 'no_recipe'

export interface ProductLimitingMaterial {
  material_name: string
  unit: string
  required: number
  available: number
}

export interface ProductProductionCapacity {
  product_id: number
  status: ProductionCapacityStatus
  producible_units: number | null
  limiting_material: ProductLimitingMaterial | null
  critical_materials: ProductLimitingMaterial[]
}

export interface CatalogCategory {
  id: string
  name: string
  icon: string
  sort_order?: number
  is_active?: boolean
}

export interface CatalogApiResponse {
  success: boolean
  count: number
  data: CatalogProduct[]
}

export interface ProductFormData {
  id?: number | string
  name: string
  price: number | string
  image_url: string
  description?: string | null
  is_featured?: boolean | null
  category_id?: string | null
  shelf_life?: string | null
  portions?: number | string | null
  parent_product_id?: number | string | null
  variant_label?: string | null
  is_available?: boolean | null
  is_visible?: boolean | null
}

export interface ProductUploadResponse {
  success: boolean
  url: string
}
