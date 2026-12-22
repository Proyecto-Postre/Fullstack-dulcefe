/**
 * DO NOT EDIT DIRECTLY — AUTOMATICALLY GENERATED FROM SUPABASE SCHEMA
 * Command: npm run db:types
 * SSOT: docs/03 - Arquitectura & UI/architecture-refactor-plan.md (§5.3 / V50)
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          address_line: string
          created_at: string
          id: string
          is_default: boolean | null
          label: string
          profile_id: string
        }
        Insert: {
          address_line: string
          created_at?: string
          id?: string
          is_default?: boolean | null
          label: string
          profile_id: string
        }
        Update: {
          address_line?: string
          created_at?: string
          id?: string
          is_default?: boolean | null
          label?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "addresses_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          request_id: string | null
          result: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          request_id?: string | null
          result: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          request_id?: string | null
          result?: string
        }
        Relationships: []
      }
      base_recipe_items: {
        Row: {
          base_recipe_id: number
          created_at: string
          id: number
          quantity_used: number
          raw_material_id: number
        }
        Insert: {
          base_recipe_id: number
          created_at?: string
          id?: number
          quantity_used: number
          raw_material_id: number
        }
        Update: {
          base_recipe_id?: number
          created_at?: string
          id?: number
          quantity_used?: number
          raw_material_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "base_recipe_items_base_recipe_id_fkey"
            columns: ["base_recipe_id"]
            isOneToOne: false
            referencedRelation: "base_recipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "base_recipe_items_raw_material_id_fkey"
            columns: ["raw_material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      base_recipes: {
        Row: {
          created_at: string
          description: string | null
          id: number
          labor_cost: number
          name: string
          updated_at: string
          utilities_cost: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: number
          labor_cost?: number
          name: string
          updated_at?: string
          utilities_cost?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: number
          labor_cost?: number
          name?: string
          updated_at?: string
          utilities_cost?: number
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          cart_id: string
          created_at: string
          id: string
          product_id: number
          quantity: number
        }
        Insert: {
          cart_id: string
          created_at?: string
          id?: string
          product_id: number
          quantity?: number
        }
        Update: {
          cart_id?: string
          created_at?: string
          id?: string
          product_id?: number
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "carts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          created_at: string
          id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          icon: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          icon?: string
          id: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          icon?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      checkout_idempotency_keys: {
        Row: {
          created_at: string
          expires_at: string
          key: string
          lifecycle: string
          operation: string
          order_id: string | null
          principal_scope: string
          request_hash: string
          response_payload: Json | null
          status_code: number
        }
        Insert: {
          created_at?: string
          expires_at: string
          key: string
          lifecycle: string
          operation: string
          order_id?: string | null
          principal_scope: string
          request_hash: string
          response_payload?: Json | null
          status_code?: number
        }
        Update: {
          created_at?: string
          expires_at?: string
          key?: string
          lifecycle?: string
          operation?: string
          order_id?: string | null
          principal_scope?: string
          request_hash?: string
          response_payload?: Json | null
          status_code?: number
        }
        Relationships: [
          {
            foreignKeyName: "checkout_idempotency_keys_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_rate_windows: {
        Row: {
          hit_count: number
          ip: unknown
          window_start: string
        }
        Insert: {
          hit_count?: number
          ip: unknown
          window_start: string
        }
        Update: {
          hit_count?: number
          ip?: unknown
          window_start?: string
        }
        Relationships: []
      }
      inventory_movements: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          order_id: string | null
          quantity_delta: number
          raw_material_id: number
          reason: string | null
          request_id: string | null
          stock_after: number
          stock_before: number
          type: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          order_id?: string | null
          quantity_delta: number
          raw_material_id: number
          reason?: string | null
          request_id?: string | null
          stock_after: number
          stock_before: number
          type: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          order_id?: string | null
          quantity_delta?: number
          raw_material_id?: number
          reason?: string | null
          request_id?: string | null
          stock_after?: number
          stock_before?: number
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_raw_material_id_fkey"
            columns: ["raw_material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          order_id: string
          price_at_time: number
          product_id: number | null
          quantity: number
        }
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          price_at_time: number
          product_id?: number | null
          quantity: number
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          price_at_time?: number
          product_id?: number | null
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address: string | null
          cancellation_reason: string | null
          cost_snapshot: Json | null
          created_at: string
          customer_name: string | null
          customer_phone: string | null
          delivery_date: string | null
          delivery_mode: string | null
          delivery_slot: string | null
          delivery_time: string | null
          gross_margin_cents: number | null
          id: string
          inventory_processed: boolean
          meeting_point_details: string | null
          notes: string | null
          payment_method: string | null
          payment_receipt_url: string | null
          payment_reference: string | null
          payment_status: string | null
          payment_verified_at: string | null
          payment_verified_by: string | null
          points_awarded: boolean | null
          profile_id: string | null
          status: string | null
          total_amount: number
          total_cost_cents: number | null
          tracking_token: string | null
        }
        Insert: {
          address?: string | null
          cancellation_reason?: string | null
          cost_snapshot?: Json | null
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          delivery_date?: string | null
          delivery_mode?: string | null
          delivery_slot?: string | null
          delivery_time?: string | null
          gross_margin_cents?: number | null
          id?: string
          inventory_processed?: boolean
          meeting_point_details?: string | null
          notes?: string | null
          payment_method?: string | null
          payment_receipt_url?: string | null
          payment_reference?: string | null
          payment_status?: string | null
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          points_awarded?: boolean | null
          profile_id?: string | null
          status?: string | null
          total_amount: number
          total_cost_cents?: number | null
          tracking_token?: string | null
        }
        Update: {
          address?: string | null
          cancellation_reason?: string | null
          cost_snapshot?: Json | null
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          delivery_date?: string | null
          delivery_mode?: string | null
          delivery_slot?: string | null
          delivery_time?: string | null
          gross_margin_cents?: number | null
          id?: string
          inventory_processed?: boolean
          meeting_point_details?: string | null
          notes?: string | null
          payment_method?: string | null
          payment_receipt_url?: string | null
          payment_reference?: string | null
          payment_status?: string | null
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          points_awarded?: boolean | null
          profile_id?: string | null
          status?: string | null
          total_amount?: number
          total_cost_cents?: number | null
          tracking_token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_payment_verified_by_fkey"
            columns: ["payment_verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_waste_logs: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          pieces_count: number
          profile_id: string | null
          reason: string
          recipe_yield_id: number
        }
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          pieces_count: number
          profile_id?: string | null
          reason: string
          recipe_yield_id: number
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          pieces_count?: number
          profile_id?: string | null
          reason?: string
          recipe_yield_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "piece_waste_logs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_waste_logs_recipe_yield_id_fkey"
            columns: ["recipe_yield_id"]
            isOneToOne: false
            referencedRelation: "recipe_yields"
            referencedColumns: ["id"]
          },
        ]
      }
      product_packaging_items: {
        Row: {
          created_at: string
          id: number
          product_id: number
          quantity_used: number
          raw_material_id: number
        }
        Insert: {
          created_at?: string
          id?: number
          product_id: number
          quantity_used: number
          raw_material_id: number
        }
        Update: {
          created_at?: string
          id?: number
          product_id?: number
          quantity_used?: number
          raw_material_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_packaging_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_packaging_items_raw_material_id_fkey"
            columns: ["raw_material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      product_recipe_mappings: {
        Row: {
          created_at: string
          id: number
          product_id: number
          recipe_yield_id: number
          units_contained: number
        }
        Insert: {
          created_at?: string
          id?: number
          product_id: number
          recipe_yield_id: number
          units_contained: number
        }
        Update: {
          created_at?: string
          id?: number
          product_id?: number
          recipe_yield_id?: number
          units_contained?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_recipe_mappings_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_recipe_mappings_recipe_yield_id_fkey"
            columns: ["recipe_yield_id"]
            isOneToOne: false
            referencedRelation: "recipe_yields"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category_id: string | null
          created_at: string | null
          description: string | null
          id: number
          image_url: string | null
          is_available: boolean | null
          is_featured: boolean | null
          is_visible: boolean | null
          labor_minutes?: number | null
          labor_rate_per_minute?: number | null
          name: string
          parent_product_id: number | null
          portions: number | null
          price: number | null
          shelf_life: string | null
          utilities_cost?: number | null
          variant_label: string | null
        }
        Insert: {
          category_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: number
          image_url?: string | null
          is_available?: boolean | null
          is_featured?: boolean | null
          is_visible?: boolean | null
          labor_minutes?: number | null
          labor_rate_per_minute?: number | null
          name: string
          parent_product_id?: number | null
          portions?: number | null
          price?: number | null
          shelf_life?: string | null
          utilities_cost?: number | null
          variant_label?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: number
          image_url?: string | null
          is_available?: boolean | null
          is_featured?: boolean | null
          is_visible?: boolean | null
          labor_minutes?: number | null
          labor_rate_per_minute?: number | null
          name?: string
          parent_product_id?: number | null
          portions?: number | null
          price?: number | null
          shelf_life?: string | null
          utilities_cost?: number | null
          variant_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          }
        ]
      }
      profiles: {
        Row: {
          birth_date: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_admin: boolean | null
          phone: string | null
          points: number | null
          updated_at: string
        }
        Insert: {
          birth_date?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          is_admin?: boolean | null
          phone?: string | null
          points?: number | null
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_admin?: boolean | null
          phone?: string | null
          points?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      raw_materials: {
        Row: {
          created_at: string
          id: number
          name: string | null
          purchase_price: number | null
          purchase_quantity: number | null
          stock: number | null
          type: string
          unit: string | null
        }
        Insert: {
          created_at?: string
          id?: number
          name?: string | null
          purchase_price?: number | null
          purchase_quantity?: number | null
          stock?: number | null
          type?: string
          unit?: string | null
        }
        Update: {
          created_at?: string
          id?: number
          name?: string | null
          purchase_price?: number | null
          purchase_quantity?: number | null
          stock?: number | null
          type?: string
          unit?: string | null
        }
        Relationships: []
      }
      recipe_items: {
        Row: {
          created_at: string
          id: number
          product_id: number
          quantity_used: number | null
          raw_material_id: number
        }
        Insert: {
          created_at?: string
          id?: number
          product_id: number
          quantity_used?: number | null
          raw_material_id: number
        }
        Update: {
          created_at?: string
          id?: number
          product_id?: number
          quantity_used?: number | null
          raw_material_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "recipe_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_items_raw_material_id_fkey"
            columns: ["raw_material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_yields: {
        Row: {
          base_recipe_id: number
          created_at: string
          id: number
          size_name: string
          yield_units: number
        }
        Insert: {
          base_recipe_id: number
          created_at?: string
          id?: number
          size_name: string
          yield_units: number
        }
        Update: {
          base_recipe_id?: number
          created_at?: string
          id?: number
          size_name?: string
          yield_units?: number
        }
        Relationships: [
          {
            foreignKeyName: "recipe_yields_base_recipe_id_fkey"
            columns: ["base_recipe_id"]
            isOneToOne: false
            referencedRelation: "base_recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      store_settings: {
        Row: {
          commerce: Json
          delivery: Json
          id: number
          operations: Json
          payments: Json
          store: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          commerce?: Json
          delivery?: Json
          id?: number
          operations?: Json
          payments?: Json
          store?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          commerce?: Json
          delivery?: Json
          id?: number
          operations?: Json
          payments?: Json
          store?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      award_loyalty_points: { Args: { order_uuid: string }; Returns: undefined }
      is_admin: { Args: never; Returns: boolean }
      process_order_inventory: {
        Args: { order_uuid: string }
        Returns: undefined
      }
      revert_order_inventory: {
        Args: {
          p_actor_id?: string
          p_order_id: string
          p_reason: string
          p_request_id?: string
          p_restore_stock: boolean
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
