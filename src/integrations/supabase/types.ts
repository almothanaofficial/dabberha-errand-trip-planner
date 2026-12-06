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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      expenses: {
        Row: {
          amount_sar: number
          category: string
          id: string
          merchant: string | null
          source: string
          spent_at: string
          trip_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_sar: number
          category: string
          id?: string
          merchant?: string | null
          source?: string
          spent_at?: string
          trip_id?: string | null
          user_id?: string
        }
        Update: {
          amount_sar?: number
          category?: string
          id?: string
          merchant?: string | null
          source?: string
          spent_at?: string
          trip_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          category: string
          created_at: string
          id: string
          name: string
          place_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          name: string
          place_id: string
          user_id?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          name?: string
          place_id?: string
          user_id?: string
        }
        Relationships: []
      }
      postponed: {
        Row: {
          category: string
          created_at: string
          from_trip_id: string | null
          id: string
          label: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          from_trip_id?: string | null
          id?: string
          label: string
          user_id?: string
        }
        Update: {
          category?: string
          created_at?: string
          from_trip_id?: string | null
          id?: string
          label?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "postponed_from_trip_id_fkey"
            columns: ["from_trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      prices: {
        Row: {
          price_sar: number
          product_id: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          price_sar: number
          product_id: string
          store_id: string
          updated_at?: string
        }
        Update: {
          price_sar?: number
          product_id?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prices_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          aliases: string[]
          id: string
          name_ar: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          id?: string
          name_ar: string
          unit?: string | null
        }
        Update: {
          aliases?: string[]
          id?: string
          name_ar?: string
          unit?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          city: string | null
          created_at: string
          default_radius_km: number
          home_label: string | null
          home_lat: number | null
          home_lng: number | null
          id: string
          name: string | null
          role: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          default_radius_km?: number
          home_label?: string | null
          home_lat?: number | null
          home_lng?: number | null
          id: string
          name?: string | null
          role?: string | null
        }
        Update: {
          city?: string | null
          created_at?: string
          default_radius_km?: number
          home_label?: string | null
          home_lat?: number | null
          home_lng?: number | null
          id?: string
          name?: string | null
          role?: string | null
        }
        Relationships: []
      }
      stores: {
        Row: {
          category: string
          chain: string | null
          id: string
          lat: number
          lng: number
          name: string
          place_id: string | null
          price_level: number
        }
        ComputedFields: never
        Insert: {
          category: string
          chain?: string | null
          id?: string
          lat: number
          lng: number
          name: string
          place_id?: string | null
          price_level: number
        }
        Update: {
          category?: string
          chain?: string | null
          id?: string
          lat?: number
          lng?: number
          name?: string
          place_id?: string | null
          price_level?: number
        }
        Relationships: []
      }
      trip_items: {
        Row: {
          brand: string | null
          category: string
          id: string
          label: string
          max_price: number | null
          place_hint: string | null
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category: string
          id?: string
          label: string
          max_price?: number | null
          place_hint?: string | null
          trip_id: string
        }
        Update: {
          brand?: string | null
          category?: string
          id?: string
          label?: string
          max_price?: number | null
          place_hint?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_stops: {
        Row: {
          arrived_at: string | null
          category: string
          covers: string[]
          drive_km: number
          drive_min: number
          est_cost_sar: number
          id: string
          is_approx: boolean
          lat: number | null
          lng: number | null
          name: string
          note: string | null
          order_index: number
          place_id: string | null
          price_level: number | null
          rating: number | null
          trip_id: string
          visit_min: number
          why: string | null
        }
        ComputedFields: never
        Insert: {
          arrived_at?: string | null
          category: string
          covers?: string[]
          drive_km?: number
          drive_min?: number
          est_cost_sar?: number
          id?: string
          is_approx?: boolean
          lat?: number | null
          lng?: number | null
          name: string
          note?: string | null
          order_index: number
          place_id?: string | null
          price_level?: number | null
          rating?: number | null
          trip_id: string
          visit_min?: number
          why?: string | null
        }
        Update: {
          arrived_at?: string | null
          category?: string
          covers?: string[]
          drive_km?: number
          drive_min?: number
          est_cost_sar?: number
          id?: string
          is_approx?: boolean
          lat?: number | null
          lng?: number | null
          name?: string
          note?: string | null
          order_index?: number
          place_id?: string | null
          price_level?: number | null
          rating?: number | null
          trip_id?: string
          visit_min?: number
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_stops_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          actual_cost_sar: number | null
          budget_sar: number
          created_at: string
          current_step: number
          distance_km: number
          est_cost_sar: number
          id: string
          origin_label: string | null
          origin_lat: number | null
          origin_lng: number | null
          plan: Json | null
          priority: string
          raw_text: string
          return_min: number
          saved_min: number
          saved_sar: number
          status: string
          time_min: number
          total_minutes: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actual_cost_sar?: number | null
          budget_sar?: number
          created_at?: string
          current_step?: number
          distance_km?: number
          est_cost_sar?: number
          id?: string
          origin_label?: string | null
          origin_lat?: number | null
          origin_lng?: number | null
          plan?: Json | null
          priority?: string
          raw_text?: string
          return_min?: number
          saved_min?: number
          saved_sar?: number
          status?: string
          time_min?: number
          total_minutes?: number
          user_id?: string
        }
        Update: {
          actual_cost_sar?: number | null
          budget_sar?: number
          created_at?: string
          current_step?: number
          distance_km?: number
          est_cost_sar?: number
          id?: string
          origin_label?: string | null
          origin_lat?: number | null
          origin_lng?: number | null
          plan?: Json | null
          priority?: string
          raw_text?: string
          return_min?: number
          saved_min?: number
          saved_sar?: number
          status?: string
          time_min?: number
          total_minutes?: number
          user_id?: string
        }
        Relationships: []
      }
      weekly_offers: {
        Row: {
          discount_pct: number | null
          id: string
          offer_price_sar: number | null
          product_id: string | null
          source_note: string | null
          store_id: string
          title_ar: string
          valid_from: string
          valid_to: string
        }
        ComputedFields: never
        Insert: {
          discount_pct?: number | null
          id?: string
          offer_price_sar?: number | null
          product_id?: string | null
          source_note?: string | null
          store_id: string
          title_ar: string
          valid_from: string
          valid_to: string
        }
        Update: {
          discount_pct?: number | null
          id?: string
          offer_price_sar?: number | null
          product_id?: string | null
          source_note?: string | null
          store_id?: string
          title_ar?: string
          valid_from?: string
          valid_to?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_offers_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
