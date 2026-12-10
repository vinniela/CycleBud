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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      bike_components: {
        Row: {
          bike_id: string
          catalog_code: string | null
          check_interval_days: number | null
          check_interval_km: number | null
          component_item_id: string | null
          created_at: string
          custom_name: string | null
          id: string
          installed_activity_km: number | null
          installed_at: string | null
          interval_source: string
          is_active: boolean
          last_checked_activity_km: number | null
          last_checked_at: string | null
          notes: string | null
          removed_at: string | null
          mount_end?: string | null
          mount_side?: string | null
          reported_installed_on: string | null
          updated_at: string
        }
        Insert: {
          bike_id: string
          catalog_code?: string | null
          check_interval_days?: number | null
          check_interval_km?: number | null
          component_item_id?: string | null
          created_at?: string
          custom_name?: string | null
          id?: string
          installed_activity_km?: number | null
          installed_at?: string | null
          interval_source?: string
          is_active?: boolean
          last_checked_activity_km?: number | null
          last_checked_at?: string | null
          notes?: string | null
          removed_at?: string | null
          mount_end?: string | null
          mount_side?: string | null
          reported_installed_on?: string | null
          updated_at?: string
        }
        Update: {
          bike_id?: string
          catalog_code?: string | null
          check_interval_days?: number | null
          check_interval_km?: number | null
          component_item_id?: string | null
          created_at?: string
          custom_name?: string | null
          id?: string
          installed_activity_km?: number | null
          installed_at?: string | null
          interval_source?: string
          is_active?: boolean
          last_checked_activity_km?: number | null
          last_checked_at?: string | null
          notes?: string | null
          removed_at?: string | null
          mount_end?: string | null
          mount_side?: string | null
          reported_installed_on?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bike_components_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bike_activity_metrics"
            referencedColumns: ["bike_id"]
          },
          {
            foreignKeyName: "bike_components_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bike_components_catalog_code_fkey"
            columns: ["catalog_code"]
            isOneToOne: false
            referencedRelation: "component_catalog"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "bike_components_component_item_id_fkey"
            columns: ["component_item_id"]
            isOneToOne: false
            referencedRelation: "garage_component_items"
            referencedColumns: ["id"]
          },
        ]
      }
      bike_maintenance_logs: {
        Row: {
          action: string
          activity_km_at_action: number
          component_id: string
          cost_kes: number | null
          created_at: string
          id: string
          notes: string | null
          performed_at: string
          service_provider: string | null
        }
        Insert: {
          action: string
          activity_km_at_action?: number
          component_id: string
          cost_kes?: number | null
          created_at?: string
          id?: string
          notes?: string | null
          performed_at?: string
          service_provider?: string | null
        }
        Update: {
          action?: string
          activity_km_at_action?: number
          component_id?: string
          cost_kes?: number | null
          created_at?: string
          id?: string
          notes?: string | null
          performed_at?: string
          service_provider?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bike_maintenance_logs_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "bike_component_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bike_maintenance_logs_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "bike_components"
            referencedColumns: ["id"]
          },
        ]
      }
      bikes: {
        Row: {
          brake_type: string | null
          brand: string | null
          created_at: string
          drivetrain: string | null
          frame_identifier: string | null
          frame_size: string | null
          id: string
          image_url: string | null
          is_primary: boolean
          last_service_odometer_km: number
          model: string | null
          name: string
          notes: string | null
          odometer_km: number
          ownership_date: string | null
          retired_at: string | null
          service_interval_km: number
          type: string
          updated_at: string
          user_id: string
          wheel_size: string | null
        }
        Insert: {
          brake_type?: string | null
          brand?: string | null
          created_at?: string
          drivetrain?: string | null
          frame_identifier?: string | null
          frame_size?: string | null
          id?: string
          image_url?: string | null
          is_primary?: boolean
          last_service_odometer_km?: number
          model?: string | null
          name: string
          notes?: string | null
          odometer_km?: number
          ownership_date?: string | null
          retired_at?: string | null
          service_interval_km?: number
          type: string
          updated_at?: string
          user_id: string
          wheel_size?: string | null
        }
        Update: {
          brake_type?: string | null
          brand?: string | null
          created_at?: string
          drivetrain?: string | null
          frame_identifier?: string | null
          frame_size?: string | null
          id?: string
          image_url?: string | null
          is_primary?: boolean
          last_service_odometer_km?: number
          model?: string | null
          name?: string
          notes?: string | null
          odometer_km?: number
          ownership_date?: string | null
          retired_at?: string | null
          service_interval_km?: number
          type?: string
          updated_at?: string
          user_id?: string
          wheel_size?: string | null
        }
        Relationships: []
      }
      component_catalog: {
        Row: {
          category: string
          code: string
          created_at: string
          description: string | null
          label: string
          updated_at: string
        }
        Insert: {
          category: string
          code: string
          created_at?: string
          description?: string | null
          label: string
          updated_at?: string
        }
        Update: {
          category?: string
          code?: string
          created_at?: string
          description?: string | null
          label?: string
          updated_at?: string
        }
        Relationships: []
      }
      counties: {
        Row: {
          boundary: unknown
          boundary_imported_at: string | null
          boundary_source: string | null
          boundary_source_ref: string | null
          code: string
          created_at: string
          name: string
          updated_at: string
        }
        Insert: {
          boundary?: unknown
          boundary_imported_at?: string | null
          boundary_source?: string | null
          boundary_source_ref?: string | null
          code: string
          created_at?: string
          name: string
          updated_at?: string
        }
        Update: {
          boundary?: unknown
          boundary_imported_at?: string | null
          boundary_source?: string | null
          boundary_source_ref?: string | null
          code?: string
          created_at?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      county_passport: {
        Row: {
          county_code: string
          created_at: string
          first_qualifying_ride_id: string | null
          first_visited_at: string | null
          qualifying_ride_count: number
          total_distance_km: number
          updated_at: string
          user_id: string
          visited: boolean
        }
        Insert: {
          county_code: string
          created_at?: string
          first_qualifying_ride_id?: string | null
          first_visited_at?: string | null
          qualifying_ride_count?: number
          total_distance_km?: number
          updated_at?: string
          user_id: string
          visited?: boolean
        }
        Update: {
          county_code?: string
          created_at?: string
          first_qualifying_ride_id?: string | null
          first_visited_at?: string | null
          qualifying_ride_count?: number
          total_distance_km?: number
          updated_at?: string
          user_id?: string
          visited?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "county_passport_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "counties"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "county_passport_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "county_passport_api"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "county_passport_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "county_passport_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "county_passport_first_ride_fkey"
            columns: ["first_qualifying_ride_id"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["ride_id"]
          },
          {
            foreignKeyName: "county_passport_first_ride_fkey"
            columns: ["first_qualifying_ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "county_passport_first_ride_fkey"
            columns: ["first_qualifying_ride_id"]
            isOneToOne: false
            referencedRelation: "rides_api"
            referencedColumns: ["id"]
          },
        ]
      }
      event_participants: {
        Row: {
          created_at: string
          event_id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_participants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          county_code: string | null
          created_at: string
          created_by: string | null
          description: string | null
          difficulty: string | null
          distance_km: number | null
          ends_at: string | null
          id: string
          image_url: string | null
          is_public: boolean
          participant_count: number
          starts_at: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          county_code?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty?: string | null
          distance_km?: number | null
          ends_at?: string | null
          id?: string
          image_url?: string | null
          is_public?: boolean
          participant_count?: number
          starts_at: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          county_code?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty?: string | null
          distance_km?: number | null
          ends_at?: string | null
          id?: string
          image_url?: string | null
          is_public?: boolean
          participant_count?: number
          starts_at?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "counties"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "events_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "county_passport_api"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "events_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "events_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["county_code"]
          },
        ]
      }
      explore_content: {
        Row: {
          body: string
          content_kind: string
          created_at: string
          duration_days: number | null
          duration_min: number | null
          featured: boolean
          goal: string | null
          id: string
          published: boolean
          sort_priority: number
          summary: string
          tags: string[]
          title: string
          updated_at: string
        }
        Insert: {
          body: string
          content_kind: string
          created_at?: string
          duration_days?: number | null
          duration_min?: number | null
          featured?: boolean
          goal?: string | null
          id?: string
          published?: boolean
          sort_priority?: number
          summary: string
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          content_kind?: string
          created_at?: string
          duration_days?: number | null
          duration_min?: number | null
          featured?: boolean
          goal?: string | null
          id?: string
          published?: boolean
          sort_priority?: number
          summary?: string
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      garage_component_items: {
        Row: {
          brand: string | null
          category: string
          condition_observation: string | null
          cost_kes: number | null
          created_at: string
          id: string
          model: string | null
          notes: string | null
          user_id: string
        }
        Insert: {
          brand?: string | null
          category: string
          condition_observation?: string | null
          cost_kes?: number | null
          created_at?: string
          id: string
          model?: string | null
          notes?: string | null
          user_id: string
        }
        Update: {
          brand?: string | null
          category?: string
          condition_observation?: string | null
          cost_kes?: number | null
          created_at?: string
          id?: string
          model?: string | null
          notes?: string | null
          user_id?: string
        }
        Relationships: []
      }
      garage_maintenance_records: {
        Row: {
          bike_id: string
          component_id: string | null
          cost_kes: number | null
          created_at: string
          due_on: string | null
          findings: string | null
          id: string
          last_mutation_id: string
          notes: string | null
          parts: string | null
          performed_on: string | null
          reason: string | null
          revision: number
          status: string
          title: string
          updated_at: string
          user_id: string
          work_done: string | null
        }
        Insert: {
          bike_id: string
          component_id?: string | null
          cost_kes?: number | null
          created_at?: string
          due_on?: string | null
          findings?: string | null
          id: string
          last_mutation_id: string
          notes?: string | null
          parts?: string | null
          performed_on?: string | null
          reason?: string | null
          revision: number
          status: string
          title: string
          updated_at?: string
          user_id: string
          work_done?: string | null
        }
        Update: {
          bike_id?: string
          component_id?: string | null
          cost_kes?: number | null
          created_at?: string
          due_on?: string | null
          findings?: string | null
          id?: string
          last_mutation_id?: string
          notes?: string | null
          parts?: string | null
          performed_on?: string | null
          reason?: string | null
          revision?: number
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
          work_done?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "garage_maintenance_records_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bike_activity_metrics"
            referencedColumns: ["bike_id"]
          },
          {
            foreignKeyName: "garage_maintenance_records_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "garage_maintenance_records_component_id_bike_id_fkey"
            columns: ["component_id", "bike_id"]
            isOneToOne: false
            referencedRelation: "bike_component_status"
            referencedColumns: ["id", "bike_id"]
          },
          {
            foreignKeyName: "garage_maintenance_records_component_id_bike_id_fkey"
            columns: ["component_id", "bike_id"]
            isOneToOne: false
            referencedRelation: "bike_components"
            referencedColumns: ["id", "bike_id"]
          },
        ]
      }
      post_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          post_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          post_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          post_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          comment_count: number
          content: string | null
          created_at: string
          id: string
          image_url: string | null
          like_count: number
          ride_distance_km: number | null
          ride_duration_sec: number | null
          ride_id: string | null
          type: string
          updated_at: string
          user_id: string
          visibility: string
        }
        Insert: {
          comment_count?: number
          content?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          like_count?: number
          ride_distance_km?: number | null
          ride_duration_sec?: number | null
          ride_id?: string | null
          type: string
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          comment_count?: number
          content?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          like_count?: number
          ride_distance_km?: number | null
          ride_duration_sec?: number | null
          ride_id?: string | null
          type?: string
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["ride_id"]
          },
          {
            foreignKeyName: "posts_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides_api"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          brand: string | null
          category: string
          compatibility: string
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          name: string
          price_kes: number
          updated_at: string
          verified: boolean
        }
        Insert: {
          active?: boolean
          brand?: string | null
          category: string
          compatibility?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name: string
          price_kes: number
          updated_at?: string
          verified?: boolean
        }
        Update: {
          active?: boolean
          brand?: string | null
          category?: string
          compatibility?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name?: string
          price_kes?: number
          updated_at?: string
          verified?: boolean
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          username: string | null
          display_name: string
          home_county_code: string | null
          id: string
          is_public: boolean
          riding_types: string[]
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          username?: string | null
          display_name: string
          home_county_code?: string | null
          id: string
          is_public?: boolean
          riding_types?: string[]
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          username?: string | null
          display_name?: string
          home_county_code?: string | null
          id?: string
          is_public?: boolean
          riding_types?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_home_county_fk"
            columns: ["home_county_code"]
            isOneToOne: false
            referencedRelation: "counties"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "profiles_home_county_fk"
            columns: ["home_county_code"]
            isOneToOne: false
            referencedRelation: "county_passport_api"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "profiles_home_county_fk"
            columns: ["home_county_code"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "profiles_home_county_fk"
            columns: ["home_county_code"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["county_code"]
          },
        ]
      }
      ride_counties: {
        Row: {
          county_code: string
          distance_km: number | null
          first_seen_at: string | null
          ride_id: string
        }
        Insert: {
          county_code: string
          distance_km?: number | null
          first_seen_at?: string | null
          ride_id: string
        }
        Update: {
          county_code?: string
          distance_km?: number | null
          first_seen_at?: string | null
          ride_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ride_counties_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "counties"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "ride_counties_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "county_passport_api"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "ride_counties_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "ride_counties_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "ride_counties_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["ride_id"]
          },
          {
            foreignKeyName: "ride_counties_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_counties_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides_api"
            referencedColumns: ["id"]
          },
        ]
      }
      ride_recording_details: {
        Row: {
          payload: Json
          ride_id: string
          updated_at: string
          user_id: string
          version: number
        }
        Insert: {
          payload: Json
          ride_id: string
          updated_at?: string
          user_id: string
          version?: number
        }
        Update: {
          payload?: Json
          ride_id?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ride_recording_details_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: true
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["ride_id"]
          },
          {
            foreignKeyName: "ride_recording_details_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: true
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_recording_details_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: true
            referencedRelation: "rides_api"
            referencedColumns: ["id"]
          },
        ]
      }
      ride_shares: {
        Row: {
          contact_channel: string
          contact_name: string | null
          created_at: string
          expires_at: string
          id: string
          ride_id: string
          share_token_hash: string
          started_at: string
          status: string
          stopped_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          contact_channel: string
          contact_name?: string | null
          created_at?: string
          expires_at: string
          id?: string
          ride_id: string
          share_token_hash: string
          started_at?: string
          status?: string
          stopped_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          contact_channel?: string
          contact_name?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          ride_id?: string
          share_token_hash?: string
          started_at?: string
          status?: string
          stopped_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ride_shares_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["ride_id"]
          },
          {
            foreignKeyName: "ride_shares_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_shares_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides_api"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_goals: {
        Row: {
          active: boolean
          created_at: string
          goal_type: string
          id: string
          period_end: string
          period_start: string
          target_value: number
          updated_at: string
          user_id: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          goal_type: string
          id?: string
          period_end: string
          period_start: string
          target_value: number
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          goal_type?: string
          id?: string
          period_end?: string
          period_start?: string
          target_value?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rider_progress: {
        Row: {
          last_ride_at: string | null
          longest_weekly_ride_streak: number
          total_distance_km: number
          total_elevation_m: number
          total_ride_count: number
          updated_at: string
          user_id: string
          weekly_ride_streak: number
        }
        Insert: {
          last_ride_at?: string | null
          longest_weekly_ride_streak?: number
          total_distance_km?: number
          total_elevation_m?: number
          total_ride_count?: number
          updated_at?: string
          user_id: string
          weekly_ride_streak?: number
        }
        Update: {
          last_ride_at?: string | null
          longest_weekly_ride_streak?: number
          total_distance_km?: number
          total_elevation_m?: number
          total_ride_count?: number
          updated_at?: string
          user_id?: string
          weekly_ride_streak?: number
        }
        Relationships: []
      }
      rides: {
        Row: {
          avg_speed_kmh: number
          bike_id: string | null
          created_at: string
          distance_km: number
          duration_sec: number
          elevation_gain_m: number
          end_point: unknown
          ended_at: string | null
          event_id: string | null
          geometry_point_count: number
          gps_accuracy_avg_m: number | null
          gps_sample_count: number
          id: string
          max_speed_kmh: number
          measurement_version: string
          moving_time_sec: number
          notes: string | null
          paused_time_sec: number
          planned_route_id: string | null
          private_geometry: unknown
          raw_distance_km: number | null
          recorded_geometry: unknown
          recording_meta: Json | null
          start_point: unknown
          started_at: string
          status: string
          title: string | null
          unassigned_distance_km: number | null
          updated_at: string
          user_id: string
          visibility: string
        }
        Insert: {
          avg_speed_kmh?: number
          bike_id?: string | null
          created_at?: string
          distance_km?: number
          duration_sec?: number
          elevation_gain_m?: number
          end_point?: unknown
          ended_at?: string | null
          event_id?: string | null
          geometry_point_count?: number
          gps_accuracy_avg_m?: number | null
          gps_sample_count?: number
          id?: string
          max_speed_kmh?: number
          measurement_version?: string
          moving_time_sec?: number
          notes?: string | null
          paused_time_sec?: number
          planned_route_id?: string | null
          private_geometry?: unknown
          raw_distance_km?: number | null
          recorded_geometry?: unknown
          recording_meta?: Json | null
          start_point?: unknown
          started_at: string
          status?: string
          title?: string | null
          unassigned_distance_km?: number | null
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          avg_speed_kmh?: number
          bike_id?: string | null
          created_at?: string
          distance_km?: number
          duration_sec?: number
          elevation_gain_m?: number
          end_point?: unknown
          ended_at?: string | null
          event_id?: string | null
          geometry_point_count?: number
          gps_accuracy_avg_m?: number | null
          gps_sample_count?: number
          id?: string
          max_speed_kmh?: number
          measurement_version?: string
          moving_time_sec?: number
          notes?: string | null
          paused_time_sec?: number
          planned_route_id?: string | null
          private_geometry?: unknown
          raw_distance_km?: number | null
          recorded_geometry?: unknown
          recording_meta?: Json | null
          start_point?: unknown
          started_at?: string
          status?: string
          title?: string | null
          unassigned_distance_km?: number | null
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "rides_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bike_activity_metrics"
            referencedColumns: ["bike_id"]
          },
          {
            foreignKeyName: "rides_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rides_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rides_planned_route_fk"
            columns: ["planned_route_id"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["route_id"]
          },
          {
            foreignKeyName: "rides_planned_route_fk"
            columns: ["planned_route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rides_planned_route_fk"
            columns: ["planned_route_id"]
            isOneToOne: false
            referencedRelation: "routes_api"
            referencedColumns: ["id"]
          },
        ]
      }
      road_classifications: {
        Row: {
          authority_note: string
          class_code: string
          created_at: string
          description: string
          label: string
        }
        Insert: {
          authority_note: string
          class_code: string
          created_at?: string
          description: string
          label: string
        }
        Update: {
          authority_note?: string
          class_code?: string
          created_at?: string
          description?: string
          label?: string
        }
        Relationships: []
      }
      road_reports: {
        Row: {
          condition: string
          created_at: string
          id: string
          note: string | null
          reported_at: string
          route_id: string
          surface: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          condition: string
          created_at?: string
          id?: string
          note?: string | null
          reported_at?: string
          route_id: string
          surface?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          condition?: string
          created_at?: string
          id?: string
          note?: string | null
          reported_at?: string
          route_id?: string
          surface?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "road_reports_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["route_id"]
          },
          {
            foreignKeyName: "road_reports_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "road_reports_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes_api"
            referencedColumns: ["id"]
          },
        ]
      }
      road_segments: {
        Row: {
          geometry: unknown
          highway: string | null
          imported_at: string
          name: string | null
          oneway: boolean | null
          osm_way_id: number
          road_class: string
          road_ref: string
          road_refs: string[]
          source: string
          source_ref: string | null
          source_updated_at: string | null
          surface: string | null
          tags: Json
          updated_at: string
        }
        Insert: {
          geometry: unknown
          highway?: string | null
          imported_at?: string
          name?: string | null
          oneway?: boolean | null
          osm_way_id: number
          road_class: string
          road_ref: string
          road_refs?: string[]
          source?: string
          source_ref?: string | null
          source_updated_at?: string | null
          surface?: string | null
          tags?: Json
          updated_at?: string
        }
        Update: {
          geometry?: unknown
          highway?: string | null
          imported_at?: string
          name?: string | null
          oneway?: boolean | null
          osm_way_id?: number
          road_class?: string
          road_ref?: string
          road_refs?: string[]
          source?: string
          source_ref?: string | null
          source_updated_at?: string | null
          surface?: string | null
          tags?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "road_segments_road_class_fkey"
            columns: ["road_class"]
            isOneToOne: false
            referencedRelation: "road_classifications"
            referencedColumns: ["class_code"]
          },
        ]
      }
      route_counties: {
        Row: {
          county_code: string
          distance_km: number | null
          route_id: string
        }
        Insert: {
          county_code: string
          distance_km?: number | null
          route_id: string
        }
        Update: {
          county_code?: string
          distance_km?: number | null
          route_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_counties_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "counties"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "route_counties_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "county_passport_api"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "route_counties_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "route_counties_county_code_fkey"
            columns: ["county_code"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "route_counties_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["route_id"]
          },
          {
            foreignKeyName: "route_counties_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_counties_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes_api"
            referencedColumns: ["id"]
          },
        ]
      }
      route_ratings: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          overall_rating: number
          perceived_difficulty: string | null
          route_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          overall_rating: number
          perceived_difficulty?: string | null
          route_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          overall_rating?: number
          perceived_difficulty?: string | null
          route_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_ratings_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["route_id"]
          },
          {
            foreignKeyName: "route_ratings_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_ratings_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes_api"
            referencedColumns: ["id"]
          },
        ]
      }
      route_saves: {
        Row: {
          created_at: string
          route_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          route_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          route_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_saves_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["route_id"]
          },
          {
            foreignKeyName: "route_saves_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_saves_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes_api"
            referencedColumns: ["id"]
          },
        ]
      }
      routes: {
        Row: {
          completed_rides: number
          confidence: string
          created_at: string
          description: string | null
          difficulty: string
          distance_km: number
          elevation_gain_m: number
          geometry_public: unknown
          id: string
          image_url: string | null
          last_reported_at: string | null
          name: string
          overall_rating: number
          owner_id: string | null
          popularity_score: number
          published: boolean
          rating_count: number
          road_condition: string
          saves_count: number
          source_ride_id: string | null
          source_type: string
          start_end_protected: boolean
          surface: string
          updated_at: string
        }
        Insert: {
          completed_rides?: number
          confidence?: string
          created_at?: string
          description?: string | null
          difficulty?: string
          distance_km?: number
          elevation_gain_m?: number
          geometry_public?: unknown
          id?: string
          image_url?: string | null
          last_reported_at?: string | null
          name: string
          overall_rating?: number
          owner_id?: string | null
          popularity_score?: number
          published?: boolean
          rating_count?: number
          road_condition?: string
          saves_count?: number
          source_ride_id?: string | null
          source_type?: string
          start_end_protected?: boolean
          surface?: string
          updated_at?: string
        }
        Update: {
          completed_rides?: number
          confidence?: string
          created_at?: string
          description?: string | null
          difficulty?: string
          distance_km?: number
          elevation_gain_m?: number
          geometry_public?: unknown
          id?: string
          image_url?: string | null
          last_reported_at?: string | null
          name?: string
          overall_rating?: number
          owner_id?: string | null
          popularity_score?: number
          published?: boolean
          rating_count?: number
          road_condition?: string
          saves_count?: number
          source_ride_id?: string | null
          source_type?: string
          start_end_protected?: boolean
          surface?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "routes_source_ride_id_fkey"
            columns: ["source_ride_id"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["ride_id"]
          },
          {
            foreignKeyName: "routes_source_ride_id_fkey"
            columns: ["source_ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_source_ride_id_fkey"
            columns: ["source_ride_id"]
            isOneToOne: false
            referencedRelation: "rides_api"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          created_at: string
          home_county_code: string | null
          preferred_difficulty: string[]
          preferred_ride_days: number[]
          preferred_ride_time: string | null
          preferred_surfaces: string[]
          riding_types: string[]
          typical_distance_max_km: number | null
          typical_distance_min_km: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          home_county_code?: string | null
          preferred_difficulty?: string[]
          preferred_ride_days?: number[]
          preferred_ride_time?: string | null
          preferred_surfaces?: string[]
          riding_types?: string[]
          typical_distance_max_km?: number | null
          typical_distance_min_km?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          home_county_code?: string | null
          preferred_difficulty?: string[]
          preferred_ride_days?: number[]
          preferred_ride_time?: string | null
          preferred_surfaces?: string[]
          riding_types?: string[]
          typical_distance_max_km?: number | null
          typical_distance_min_km?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_preferences_home_county_code_fkey"
            columns: ["home_county_code"]
            isOneToOne: false
            referencedRelation: "counties"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "user_preferences_home_county_code_fkey"
            columns: ["home_county_code"]
            isOneToOne: false
            referencedRelation: "county_passport_api"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "user_preferences_home_county_code_fkey"
            columns: ["home_county_code"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["county_code"]
          },
          {
            foreignKeyName: "user_preferences_home_county_code_fkey"
            columns: ["home_county_code"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["county_code"]
          },
        ]
      }
    }
    Views: {
      bike_activity_metrics: {
        Row: {
          bike_id: string | null
          completed_ride_count: number | null
          last_ride_at: string | null
          recorded_activity_km: number | null
          user_id: string | null
        }
        Relationships: []
      }
      bike_component_status: {
        Row: {
          activity_km_since_check: number | null
          activity_km_since_install: number | null
          bike_id: string | null
          catalog_code: string | null
          category: string | null
          check_interval_days: number | null
          check_interval_km: number | null
          component_name: string | null
          created_at: string | null
          custom_name: string | null
          estimated_km_to_check: number | null
          id: string | null
          installed_activity_km: number | null
          installed_at: string | null
          interval_source: string | null
          is_active: boolean | null
          last_checked_activity_km: number | null
          last_checked_at: string | null
          maintenance_status: string | null
          next_check_at: string | null
          notes: string | null
          recorded_activity_km: number | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bike_components_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bike_activity_metrics"
            referencedColumns: ["bike_id"]
          },
          {
            foreignKeyName: "bike_components_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bike_components_catalog_code_fkey"
            columns: ["catalog_code"]
            isOneToOne: false
            referencedRelation: "component_catalog"
            referencedColumns: ["code"]
          },
        ]
      }
      community_feed: {
        Row: {
          author_avatar_url: string | null
          author_name: string | null
          comment_count: number | null
          content: string | null
          created_at: string | null
          id: string | null
          image_url: string | null
          like_count: number | null
          liked_by_me: boolean | null
          ride_distance_km: number | null
          ride_duration_sec: number | null
          ride_id: string | null
          type: string | null
          updated_at: string | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "posts_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["ride_id"]
          },
          {
            foreignKeyName: "posts_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_ride_id_fkey"
            columns: ["ride_id"]
            isOneToOne: false
            referencedRelation: "rides_api"
            referencedColumns: ["id"]
          },
        ]
      }
      county_passport_api: {
        Row: {
          county_code: string | null
          county_name: string | null
          first_qualifying_ride_id: string | null
          first_visited_at: string | null
          qualifying_ride_count: number | null
          status: string | null
          total_distance_km: number | null
          visited: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "county_passport_first_ride_fkey"
            columns: ["first_qualifying_ride_id"]
            isOneToOne: false
            referencedRelation: "ride_county_coverage"
            referencedColumns: ["ride_id"]
          },
          {
            foreignKeyName: "county_passport_first_ride_fkey"
            columns: ["first_qualifying_ride_id"]
            isOneToOne: false
            referencedRelation: "rides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "county_passport_first_ride_fkey"
            columns: ["first_qualifying_ride_id"]
            isOneToOne: false
            referencedRelation: "rides_api"
            referencedColumns: ["id"]
          },
        ]
      }
      ride_county_coverage: {
        Row: {
          county_code: string | null
          county_name: string | null
          ride_id: string | null
          ride_km_in_county: number | null
          user_id: string | null
        }
        Relationships: []
      }
      rides_api: {
        Row: {
          avg_speed_kmh: number | null
          bike_id: string | null
          created_at: string | null
          distance_km: number | null
          duration_sec: number | null
          elevation_gain_m: number | null
          ended_at: string | null
          event_id: string | null
          geometry_geojson: Json | null
          geometry_point_count: number | null
          gps_accuracy_avg_m: number | null
          gps_sample_count: number | null
          id: string | null
          max_speed_kmh: number | null
          measurement_version: string | null
          moving_time_sec: number | null
          notes: string | null
          paused_time_sec: number | null
          planned_route_id: string | null
          raw_distance_km: number | null
          recorded_geometry_geojson: Json | null
          started_at: string | null
          status: string | null
          title: string | null
          unassigned_distance_km: number | null
          updated_at: string | null
          user_id: string | null
          visibility: string | null
        }
        Insert: {
          avg_speed_kmh?: number | null
          bike_id?: string | null
          created_at?: string | null
          distance_km?: number | null
          duration_sec?: number | null
          elevation_gain_m?: number | null
          ended_at?: string | null
          event_id?: string | null
          geometry_geojson?: never
          geometry_point_count?: number | null
          gps_accuracy_avg_m?: number | null
          gps_sample_count?: number | null
          id?: string | null
          max_speed_kmh?: number | null
          measurement_version?: string | null
          moving_time_sec?: number | null
          notes?: string | null
          paused_time_sec?: number | null
          planned_route_id?: string | null
          raw_distance_km?: number | null
          recorded_geometry_geojson?: never
          started_at?: string | null
          status?: string | null
          title?: string | null
          unassigned_distance_km?: number | null
          updated_at?: string | null
          user_id?: string | null
          visibility?: string | null
        }
        Update: {
          avg_speed_kmh?: number | null
          bike_id?: string | null
          created_at?: string | null
          distance_km?: number | null
          duration_sec?: number | null
          elevation_gain_m?: number | null
          ended_at?: string | null
          event_id?: string | null
          geometry_geojson?: never
          geometry_point_count?: number | null
          gps_accuracy_avg_m?: number | null
          gps_sample_count?: number | null
          id?: string | null
          max_speed_kmh?: number | null
          measurement_version?: string | null
          moving_time_sec?: number | null
          notes?: string | null
          paused_time_sec?: number | null
          planned_route_id?: string | null
          raw_distance_km?: number | null
          recorded_geometry_geojson?: never
          started_at?: string | null
          status?: string | null
          title?: string | null
          unassigned_distance_km?: number | null
          updated_at?: string | null
          user_id?: string | null
          visibility?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rides_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bike_activity_metrics"
            referencedColumns: ["bike_id"]
          },
          {
            foreignKeyName: "rides_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rides_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rides_planned_route_fk"
            columns: ["planned_route_id"]
            isOneToOne: false
            referencedRelation: "route_county_coverage"
            referencedColumns: ["route_id"]
          },
          {
            foreignKeyName: "rides_planned_route_fk"
            columns: ["planned_route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rides_planned_route_fk"
            columns: ["planned_route_id"]
            isOneToOne: false
            referencedRelation: "routes_api"
            referencedColumns: ["id"]
          },
        ]
      }
      route_county_coverage: {
        Row: {
          county_code: string | null
          county_name: string | null
          owner_id: string | null
          route_id: string | null
          route_km_in_county: number | null
        }
        Relationships: []
      }
      routes_api: {
        Row: {
          completed_rides: number | null
          confidence: string | null
          created_at: string | null
          description: string | null
          difficulty: string | null
          distance_km: number | null
          elevation_gain_m: number | null
          geometry_geojson: Json | null
          id: string | null
          image_url: string | null
          last_reported_at: string | null
          name: string | null
          overall_rating: number | null
          popularity_score: number | null
          published: boolean | null
          rating_count: number | null
          road_condition: string | null
          saves_count: number | null
          source_type: string | null
          start_end_protected: boolean | null
          surface: string | null
          updated_at: string | null
        }
        Insert: {
          completed_rides?: number | null
          confidence?: string | null
          created_at?: string | null
          description?: string | null
          difficulty?: string | null
          distance_km?: number | null
          elevation_gain_m?: number | null
          geometry_geojson?: never
          id?: string | null
          image_url?: string | null
          last_reported_at?: string | null
          name?: string | null
          overall_rating?: number | null
          popularity_score?: number | null
          published?: boolean | null
          rating_count?: number | null
          road_condition?: string | null
          saves_count?: number | null
          source_type?: string | null
          start_end_protected?: boolean | null
          surface?: string | null
          updated_at?: string | null
        }
        Update: {
          completed_rides?: number | null
          confidence?: string | null
          created_at?: string | null
          description?: string | null
          difficulty?: string | null
          distance_km?: number | null
          elevation_gain_m?: number | null
          geometry_geojson?: never
          id?: string | null
          image_url?: string | null
          last_reported_at?: string | null
          name?: string | null
          overall_rating?: number | null
          popularity_score?: number | null
          published?: boolean | null
          rating_count?: number | null
          road_condition?: string | null
          saves_count?: number | null
          source_type?: string | null
          start_end_protected?: boolean | null
          surface?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      destination_review_page:{Args:{p_owner:string;p_view:string;p_after?:string;p_search?:string};Returns:Json}
      decide_destination:{Args:{p_owner:string;p_id:string;p_action:string;p_target?:string;p_reason?:string};Returns:string}
      submit_destination_suggestion: { Args: {p_owner:string;p_name:string;p_county:string;p_category:string;p_lat:number;p_lng:number}; Returns:string }
      backfill_ride_route_counties: { Args: never; Returns: Json }
      county_exploration_v1: {
        Args: { p_after?: string; p_county_code: string }
        Returns: Json
      }
      create_route_from_ride: {
        Args: {
          p_description: string
          p_difficulty: string
          p_mask_end_m?: number
          p_mask_start_m?: number
          p_name: string
          p_published?: boolean
          p_ride_id: string
          p_surface: string
        }
        Returns: string
      }
      cyclebud_county_lengths_v2: {
        Args: { p_geometry: unknown }
        Returns: {
          county_code: string
          distance_km: number
        }[]
      }
      detect_counties_for_geometry: {
        Args: { p_geometry: unknown }
        Returns: {
          code: string
          name: string
          overlap_km2: number
        }[]
      }
      detect_county: {
        Args: { p_latitude: number; p_longitude: number }
        Returns: {
          code: string
          name: string
        }[]
      }
      import_county_boundary: {
        Args: {
          p_code: string
          p_geojson: Json
          p_name: string
          p_source: string
          p_source_ref: string
        }
        Returns: undefined
      }
      import_road_segment: {
        Args: {
          p_geojson: Json
          p_highway: string
          p_name: string
          p_oneway: boolean
          p_osm_way_id: number
          p_road_class: string
          p_road_ref: string
          p_road_refs: string[]
          p_source_ref: string
          p_source_updated_at?: string
          p_surface: string
          p_tags: Json
        }
        Returns: undefined
      }
      materialize_ride_counties: {
        Args: { p_ride_id: string }
        Returns: number
      }
      materialize_route_counties: {
        Args: { p_route_id: string }
        Returns: number
      }
      remove_garage_component: {
        Args: { p_install_id: string }
        Returns: string
      }
      roads_in_bbox: {
        Args: {
          p_classes?: string[]
          p_east: number
          p_limit?: number
          p_north: number
          p_south: number
          p_west: number
        }
        Returns: {
          geometry_geojson: Json
          highway: string
          name: string
          osm_way_id: number
          road_class: string
          road_ref: string
          surface: string
        }[]
      }
      save_positioned_component: {
        Args: {
          p_end?: string
          p_side?: string
          p_bike_id: string
          p_brand: string
          p_category: string
          p_condition: string
          p_cost: number
          p_install_id: string
          p_installed_on: string
          p_item_id: string
          p_model: string
          p_notes: string
        }
        Returns: string
      }
      save_garage_component: {
        Args: {
          p_bike_id: string
          p_brand: string
          p_category: string
          p_condition: string
          p_cost: number
          p_install_id: string
          p_installed_on: string
          p_item_id: string
          p_model: string
          p_notes: string
        }
        Returns: string
      }
      save_garage_maintenance: {
        Args: {
          p_expected_revision: number
          p_mutation_id: string
          p_record: Json
        }
        Returns: Json
      }
      set_bike_retired: {
        Args: { p_bike_id: string; p_retired: boolean }
        Returns: {
          brake_type: string | null
          brand: string | null
          created_at: string
          drivetrain: string | null
          frame_identifier: string | null
          frame_size: string | null
          id: string
          image_url: string | null
          is_primary: boolean
          last_service_odometer_km: number
          model: string | null
          name: string
          notes: string | null
          odometer_km: number
          ownership_date: string | null
          retired_at: string | null
          service_interval_km: number
          type: string
          updated_at: string
          user_id: string
          wheel_size: string | null
        }
        SetofOptions: {
          from: "*"
          to: "bikes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_ride_geometry: {
        Args: {
          p_geojson: Json
          p_gps_accuracy_avg_m?: number
          p_gps_sample_count?: number
          p_ride_id: string
        }
        Returns: Json
      }
      set_ride_geometry_v2: {
        Args: {
          p_break_indices: number[]
          p_geojson: Json
          p_gps_accuracy_avg_m?: number
          p_ride_id: string
          p_timestamps: number[]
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

