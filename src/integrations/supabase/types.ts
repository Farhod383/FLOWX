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
      attendance: {
        Row: {
          check_in: string | null
          check_out: string | null
          created_at: string
          created_by: string | null
          date: string
          employee_id: string
          id: string
          note: string | null
          shift_end: string
          shift_start: string
          status: string
          updated_at: string
        }
        Insert: {
          check_in?: string | null
          check_out?: string | null
          created_at?: string
          created_by?: string | null
          date: string
          employee_id: string
          id?: string
          note?: string | null
          shift_end?: string
          shift_start?: string
          status?: string
          updated_at?: string
        }
        Update: {
          check_in?: string | null
          check_out?: string | null
          created_at?: string
          created_by?: string | null
          date?: string
          employee_id?: string
          id?: string
          note?: string | null
          shift_end?: string
          shift_start?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          created_at: string
          details: string | null
          entity: string | null
          id: string
          order_id: string | null
          stage_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          details?: string | null
          entity?: string | null
          id?: string
          order_id?: string | null
          stage_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          details?: string | null
          entity?: string | null
          id?: string
          order_id?: string | null
          stage_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "order_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      body_types: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          mxik_code: string | null
          name: string
          order_prefix: string | null
          requires_test: boolean
          short_name: string
          unit: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          mxik_code?: string | null
          name: string
          order_prefix?: string | null
          requires_test?: boolean
          short_name: string
          unit?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          mxik_code?: string | null
          name?: string
          order_prefix?: string | null
          requires_test?: boolean
          short_name?: string
          unit?: string
        }
        Relationships: []
      }
      business_trip_expenses: {
        Row: {
          amount: number
          comment: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          item_name: string
          receipt_url: string | null
          spent_at: string
          trip_id: string
        }
        Insert: {
          amount?: number
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          item_name: string
          receipt_url?: string | null
          spent_at?: string
          trip_id: string
        }
        Update: {
          amount?: number
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          item_name?: string
          receipt_url?: string | null
          spent_at?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_trip_expenses_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "business_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      business_trips: {
        Row: {
          assignee_user_id: string | null
          cash_expense_id: string | null
          comment: string | null
          created_at: string
          created_by: string | null
          currency: string
          destination: string
          distance_km: number
          employee_id: string | null
          employee_name: string
          end_date: string | null
          given_amount: number
          id: string
          purpose: string | null
          returned_amount: number
          start_date: string
          status: string
          updated_at: string
        }
        Insert: {
          assignee_user_id?: string | null
          cash_expense_id?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          destination: string
          distance_km?: number
          employee_id?: string | null
          employee_name: string
          end_date?: string | null
          given_amount?: number
          id?: string
          purpose?: string | null
          returned_amount?: number
          start_date?: string
          status?: string
          updated_at?: string
        }
        Update: {
          assignee_user_id?: string | null
          cash_expense_id?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          destination?: string
          distance_km?: number
          employee_id?: string | null
          employee_name?: string
          end_date?: string | null
          given_amount?: number
          id?: string
          purpose?: string | null
          returned_amount?: number
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_trips_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_expense_reasons: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      cash_expenses: {
        Row: {
          amount: number
          comment: string | null
          created_at: string
          created_by: string | null
          currency: string
          debt_id: string | null
          exchange_rate: number
          expense_date: string
          id: string
          payment_type: string
          purpose: string | null
          reason: string
          recipient_id: string | null
          recipient_name: string | null
          salary_kind: string | null
          salary_period: string | null
          total_uzs: number
        }
        Insert: {
          amount?: number
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          debt_id?: string | null
          exchange_rate?: number
          expense_date?: string
          id?: string
          payment_type?: string
          purpose?: string | null
          reason?: string
          recipient_id?: string | null
          recipient_name?: string | null
          salary_kind?: string | null
          salary_period?: string | null
          total_uzs?: number
        }
        Update: {
          amount?: number
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          debt_id?: string | null
          exchange_rate?: number
          expense_date?: string
          id?: string
          payment_type?: string
          purpose?: string | null
          reason?: string
          recipient_id?: string | null
          recipient_name?: string | null
          salary_kind?: string | null
          salary_period?: string | null
          total_uzs?: number
        }
        Relationships: [
          {
            foreignKeyName: "cash_expenses_debt_id_fkey"
            columns: ["debt_id"]
            isOneToOne: false
            referencedRelation: "debts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_expenses_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_incomes: {
        Row: {
          amount: number
          comment: string | null
          created_at: string
          created_by: string | null
          currency: string
          exchange_rate: number
          id: string
          income_date: string
          payment_type: string | null
          receipt_url: string | null
          source: string
          total_uzs: number
        }
        Insert: {
          amount?: number
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          exchange_rate?: number
          id?: string
          income_date?: string
          payment_type?: string | null
          receipt_url?: string | null
          source?: string
          total_uzs?: number
        }
        Update: {
          amount?: number
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          exchange_rate?: number
          id?: string
          income_date?: string
          payment_type?: string | null
          receipt_url?: string | null
          source?: string
          total_uzs?: number
        }
        Relationships: []
      }
      cash_resets: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          id: string
          kassa: string
          opening: Json
          reset_at: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kassa: string
          opening?: Json
          reset_at?: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kassa?: string
          opening?: Json
          reset_at?: string
        }
        Relationships: []
      }
      catalog_import_runs: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          results: Json
          source_key: string
          summary: Json
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          results?: Json
          source_key: string
          summary?: Json
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          results?: Json
          source_key?: string
          summary?: Json
        }
        Relationships: []
      }
      catalog_product_backups: {
        Row: {
          created_at: string
          id: string
          product_id: string
          run_id: string
          snapshot: Json
        }
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          run_id: string
          snapshot: Json
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          run_id?: string
          snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "catalog_product_backups_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "catalog_import_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      chassis: {
        Row: {
          body_type_id: string | null
          client_id: string
          created_at: string
          defects: string | null
          engine_no: string | null
          id: string
          inbound_proxy: string | null
          intake_act_no: string | null
          kit: Json
          mileage_km: number | null
          model: string
          onec_intake_ref: string | null
          order_id: string | null
          photo_paths: string[]
          received_at: string | null
          received_by: string | null
          spec_line_id: string | null
          status: Database["public"]["Enums"]["chassis_status"]
          test_passed_at: string | null
          updated_at: string
          vin: string
          warning: string | null
        }
        Insert: {
          body_type_id?: string | null
          client_id: string
          created_at?: string
          defects?: string | null
          engine_no?: string | null
          id?: string
          inbound_proxy?: string | null
          intake_act_no?: string | null
          kit?: Json
          mileage_km?: number | null
          model?: string
          onec_intake_ref?: string | null
          order_id?: string | null
          photo_paths?: string[]
          received_at?: string | null
          received_by?: string | null
          spec_line_id?: string | null
          status?: Database["public"]["Enums"]["chassis_status"]
          test_passed_at?: string | null
          updated_at?: string
          vin: string
          warning?: string | null
        }
        Update: {
          body_type_id?: string | null
          client_id?: string
          created_at?: string
          defects?: string | null
          engine_no?: string | null
          id?: string
          inbound_proxy?: string | null
          intake_act_no?: string | null
          kit?: Json
          mileage_km?: number | null
          model?: string
          onec_intake_ref?: string | null
          order_id?: string | null
          photo_paths?: string[]
          received_at?: string | null
          received_by?: string | null
          spec_line_id?: string | null
          status?: Database["public"]["Enums"]["chassis_status"]
          test_passed_at?: string | null
          updated_at?: string
          vin?: string
          warning?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chassis_body_type_id_fkey"
            columns: ["body_type_id"]
            isOneToOne: false
            referencedRelation: "body_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_spec_line_id_fkey"
            columns: ["spec_line_id"]
            isOneToOne: false
            referencedRelation: "chassis_spec_balance"
            referencedColumns: ["spec_line_id"]
          },
          {
            foreignKeyName: "chassis_spec_line_id_fkey"
            columns: ["spec_line_id"]
            isOneToOne: false
            referencedRelation: "chassis_spec_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      chassis_act_counters: {
        Row: {
          last_no: number
          year: number
        }
        Insert: {
          last_no?: number
          year: number
        }
        Update: {
          last_no?: number
          year?: number
        }
        Relationships: []
      }
      chassis_act_items: {
        Row: {
          act_id: string
          chassis_id: string
          price_gross: number
          spec_line_id: string
        }
        Insert: {
          act_id: string
          chassis_id: string
          price_gross: number
          spec_line_id: string
        }
        Update: {
          act_id?: string
          chassis_id?: string
          price_gross?: number
          spec_line_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chassis_act_items_act_id_fkey"
            columns: ["act_id"]
            isOneToOne: false
            referencedRelation: "chassis_acts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_act_items_act_id_fkey"
            columns: ["act_id"]
            isOneToOne: false
            referencedRelation: "chassis_overview"
            referencedColumns: ["act_id"]
          },
          {
            foreignKeyName: "chassis_act_items_chassis_id_fkey"
            columns: ["chassis_id"]
            isOneToOne: false
            referencedRelation: "chassis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_act_items_chassis_id_fkey"
            columns: ["chassis_id"]
            isOneToOne: false
            referencedRelation: "chassis_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_act_items_spec_line_id_fkey"
            columns: ["spec_line_id"]
            isOneToOne: false
            referencedRelation: "chassis_spec_balance"
            referencedColumns: ["spec_line_id"]
          },
          {
            foreignKeyName: "chassis_act_items_spec_line_id_fkey"
            columns: ["spec_line_id"]
            isOneToOne: false
            referencedRelation: "chassis_spec_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      chassis_acts: {
        Row: {
          act_date: string
          act_no: string | null
          body_type_id: string
          client_id: string
          created_at: string
          created_by: string | null
          esf_amount: number | null
          esf_date: string | null
          esf_number: string | null
          id: string
          onec_ref: string | null
          price_gross: number
          qty: number
          recipient_name: string | null
          recipient_proxy: string | null
          replaces_act_id: string | null
          shipped_at: string | null
          status: Database["public"]["Enums"]["chassis_act_status"]
          total_gross: number
          total_net: number | null
          total_vat: number | null
          updated_at: string
          void_reason: string | null
        }
        Insert: {
          act_date: string
          act_no?: string | null
          body_type_id: string
          client_id: string
          created_at?: string
          created_by?: string | null
          esf_amount?: number | null
          esf_date?: string | null
          esf_number?: string | null
          id?: string
          onec_ref?: string | null
          price_gross: number
          qty: number
          recipient_name?: string | null
          recipient_proxy?: string | null
          replaces_act_id?: string | null
          shipped_at?: string | null
          status?: Database["public"]["Enums"]["chassis_act_status"]
          total_gross: number
          total_net?: number | null
          total_vat?: number | null
          updated_at?: string
          void_reason?: string | null
        }
        Update: {
          act_date?: string
          act_no?: string | null
          body_type_id?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          esf_amount?: number | null
          esf_date?: string | null
          esf_number?: string | null
          id?: string
          onec_ref?: string | null
          price_gross?: number
          qty?: number
          recipient_name?: string | null
          recipient_proxy?: string | null
          replaces_act_id?: string | null
          shipped_at?: string | null
          status?: Database["public"]["Enums"]["chassis_act_status"]
          total_gross?: number
          total_net?: number | null
          total_vat?: number | null
          updated_at?: string
          void_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chassis_acts_body_type_id_fkey"
            columns: ["body_type_id"]
            isOneToOne: false
            referencedRelation: "body_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_acts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_acts_replaces_act_id_fkey"
            columns: ["replaces_act_id"]
            isOneToOne: false
            referencedRelation: "chassis_acts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_acts_replaces_act_id_fkey"
            columns: ["replaces_act_id"]
            isOneToOne: false
            referencedRelation: "chassis_overview"
            referencedColumns: ["act_id"]
          },
        ]
      }
      chassis_events: {
        Row: {
          act_id: string | null
          actor_id: string | null
          actor_role: string | null
          chassis_id: string
          comment: string | null
          created_at: string
          from_status: string | null
          id: string
          to_status: string | null
        }
        Insert: {
          act_id?: string | null
          actor_id?: string | null
          actor_role?: string | null
          chassis_id: string
          comment?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          to_status?: string | null
        }
        Update: {
          act_id?: string | null
          actor_id?: string | null
          actor_role?: string | null
          chassis_id?: string
          comment?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chassis_events_act_id_fkey"
            columns: ["act_id"]
            isOneToOne: false
            referencedRelation: "chassis_acts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_events_act_id_fkey"
            columns: ["act_id"]
            isOneToOne: false
            referencedRelation: "chassis_overview"
            referencedColumns: ["act_id"]
          },
          {
            foreignKeyName: "chassis_events_chassis_id_fkey"
            columns: ["chassis_id"]
            isOneToOne: false
            referencedRelation: "chassis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_events_chassis_id_fkey"
            columns: ["chassis_id"]
            isOneToOne: false
            referencedRelation: "chassis_overview"
            referencedColumns: ["id"]
          },
        ]
      }
      chassis_spec_lines: {
        Row: {
          body_type_id: string
          created_at: string
          id: string
          price_gross: number
          qty: number | null
          spec_id: string
        }
        Insert: {
          body_type_id: string
          created_at?: string
          id?: string
          price_gross: number
          qty?: number | null
          spec_id: string
        }
        Update: {
          body_type_id?: string
          created_at?: string
          id?: string
          price_gross?: number
          qty?: number | null
          spec_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chassis_spec_lines_body_type_id_fkey"
            columns: ["body_type_id"]
            isOneToOne: false
            referencedRelation: "body_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_spec_lines_spec_id_fkey"
            columns: ["spec_id"]
            isOneToOne: false
            referencedRelation: "chassis_spec_balance"
            referencedColumns: ["spec_id"]
          },
          {
            foreignKeyName: "chassis_spec_lines_spec_id_fkey"
            columns: ["spec_id"]
            isOneToOne: false
            referencedRelation: "chassis_specs"
            referencedColumns: ["id"]
          },
        ]
      }
      chassis_specs: {
        Row: {
          client_id: string
          contract_no: string
          created_at: string
          created_by: string | null
          id: string
          spec_date: string
          spec_no: string
        }
        Insert: {
          client_id: string
          contract_no: string
          created_at?: string
          created_by?: string | null
          id?: string
          spec_date: string
          spec_no: string
        }
        Update: {
          client_id?: string
          contract_no?: string
          created_at?: string
          created_by?: string | null
          id?: string
          spec_date?: string
          spec_no?: string
        }
        Relationships: [
          {
            foreignKeyName: "chassis_specs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_conversations: {
        Row: {
          created_at: string
          id: string
          is_global: boolean
          title: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_global?: boolean
          title?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_global?: boolean
          title?: string | null
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          body: string | null
          conversation_id: string
          created_at: string
          id: string
          media_type: string | null
          media_url: string | null
          sender_id: string
          sender_name: string | null
        }
        Insert: {
          body?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          sender_id: string
          sender_name?: string | null
        }
        Update: {
          body?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          sender_id?: string
          sender_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_participants: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_documents: {
        Row: {
          client_id: string
          comment: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          doc_type: string | null
          file_url: string | null
          id: string
          issued_at: string | null
          name: string
          order_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          client_id: string
          comment?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          doc_type?: string | null
          file_url?: string | null
          id?: string
          issued_at?: string | null
          name: string
          order_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          comment?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          doc_type?: string | null
          file_url?: string | null
          id?: string
          issued_at?: string | null
          name?: string
          order_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_documents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      client_interactions: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          client_id: string
          comment: string | null
          content: string
          created_at: string
          id: string
          kind: string
          next_contact_date: string | null
          occurred_at: string
        }
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          client_id: string
          comment?: string | null
          content: string
          created_at?: string
          id?: string
          kind?: string
          next_contact_date?: string | null
          occurred_at?: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          client_id?: string
          comment?: string | null
          content?: string
          created_at?: string
          id?: string
          kind?: string
          next_contact_date?: string | null
          occurred_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_interactions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          client_type: string | null
          contact_person: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          inn: string | null
          name: string
          note: string | null
          partnership_start: string | null
          phone: string | null
          phone2: string | null
          responsible_employee_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          client_type?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          inn?: string | null
          name: string
          note?: string | null
          partnership_start?: string | null
          phone?: string | null
          phone2?: string | null
          responsible_employee_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          client_type?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          inn?: string | null
          name?: string
          note?: string | null
          partnership_start?: string | null
          phone?: string | null
          phone2?: string | null
          responsible_employee_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_responsible_employee_id_fkey"
            columns: ["responsible_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_task_employee_aliases: {
        Row: {
          alias_id: string
          canonical_id: string
          created_at: string
          reason: string | null
        }
        Insert: {
          alias_id: string
          canonical_id: string
          created_at?: string
          reason?: string | null
        }
        Update: {
          alias_id?: string
          canonical_id?: string
          created_at?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_task_employee_aliases_alias_id_fkey"
            columns: ["alias_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_task_employee_aliases_canonical_id_fkey"
            columns: ["canonical_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_task_history: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          new_progress: number | null
          new_status: string | null
          old_progress: number | null
          old_status: string | null
          task_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_progress?: number | null
          new_status?: string | null
          old_progress?: number | null
          old_status?: string | null
          task_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_progress?: number | null
          new_status?: string | null
          old_progress?: number | null
          old_status?: string | null
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_task_history_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "daily_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_tasks: {
        Row: {
          assigned_by: string | null
          assigned_by_name: string | null
          closed_at: string | null
          created_at: string
          description: string | null
          employee_id: string
          id: string
          order_id: string | null
          progress: number
          stage_id: string | null
          status: string
          task_date: string
          task_title: string
          updated_at: string
          work_type: string | null
        }
        Insert: {
          assigned_by?: string | null
          assigned_by_name?: string | null
          closed_at?: string | null
          created_at?: string
          description?: string | null
          employee_id: string
          id?: string
          order_id?: string | null
          progress?: number
          stage_id?: string | null
          status?: string
          task_date?: string
          task_title: string
          updated_at?: string
        }
        Update: {
          assigned_by?: string | null
          assigned_by_name?: string | null
          closed_at?: string | null
          created_at?: string
          description?: string | null
          employee_id?: string
          id?: string
          order_id?: string
          progress?: number
          stage_id?: string | null
          status?: string
          task_date?: string
          task_title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_tasks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_tasks_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      debt_items: {
        Row: {
          created_at: string
          currency: string
          debt_id: string
          id: string
          intake_item_id: string | null
          item_name: string
          quantity: number
          sort_order: number
          unit: string | null
          unit_price: number
        }
        Insert: {
          created_at?: string
          currency?: string
          debt_id: string
          id?: string
          intake_item_id?: string | null
          item_name: string
          quantity?: number
          sort_order?: number
          unit?: string | null
          unit_price?: number
        }
        Update: {
          created_at?: string
          currency?: string
          debt_id?: string
          id?: string
          intake_item_id?: string | null
          item_name?: string
          quantity?: number
          sort_order?: number
          unit?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "debt_items_debt_id_fkey"
            columns: ["debt_id"]
            isOneToOne: false
            referencedRelation: "debts"
            referencedColumns: ["id"]
          },
        ]
      }
      debts: {
        Row: {
          amount: number
          amount_usd: number
          comment: string | null
          counterparty: string
          created_at: string
          created_by: string | null
          currency: string
          due_date: string | null
          id: string
          intake_date: string | null
          intake_session_id: string | null
          invoice_number: string | null
          paid_amount: number
          purpose: string
          source: string | null
          status: string
          supplier: string | null
          updated_at: string
        }
        Insert: {
          amount?: number
          amount_usd?: number
          comment?: string | null
          counterparty: string
          created_at?: string
          created_by?: string | null
          currency?: string
          due_date?: string | null
          id?: string
          intake_date?: string | null
          intake_session_id?: string | null
          invoice_number?: string | null
          paid_amount?: number
          purpose: string
          source?: string | null
          status?: string
          supplier?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          amount_usd?: number
          comment?: string | null
          counterparty?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          due_date?: string | null
          id?: string
          intake_date?: string | null
          intake_session_id?: string | null
          invoice_number?: string | null
          paid_amount?: number
          purpose?: string
          source?: string | null
          status?: string
          supplier?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      defects: {
        Row: {
          assignment_id: string | null
          comment: string | null
          created_at: string
          created_by: string | null
          detected_by_id: string | null
          detected_by_name: string | null
          id: string
          image_url: string | null
          instrument_id: string | null
          item_type: string
          order_id: string | null
          product_id: string | null
          quantity: number
          reason: string | null
          resolution: Database["public"]["Enums"]["defect_resolution"]
          stage_id: string | null
          stock_applied: boolean
        }
        Insert: {
          assignment_id?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          detected_by_id?: string | null
          detected_by_name?: string | null
          id?: string
          image_url?: string | null
          instrument_id?: string | null
          item_type?: string
          order_id?: string | null
          product_id?: string | null
          quantity?: number
          reason?: string | null
          resolution?: Database["public"]["Enums"]["defect_resolution"]
          stage_id?: string | null
          stock_applied?: boolean
        }
        Update: {
          assignment_id?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          detected_by_id?: string | null
          detected_by_name?: string | null
          id?: string
          image_url?: string | null
          instrument_id?: string | null
          item_type?: string
          order_id?: string | null
          product_id?: string | null
          quantity?: number
          reason?: string | null
          resolution?: Database["public"]["Enums"]["defect_resolution"]
          stage_id?: string | null
          stock_applied?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "defects_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "instrument_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defects_detected_by_id_fkey"
            columns: ["detected_by_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defects_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_badge_aliases: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          employee_id: string
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          employee_id: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_badge_aliases_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          address: string | null
          badge_code: string
          birth_date: string | null
          created_at: string
          department: string
          full_name: string
          hikvision_person_id: string | null
          hire_date: string
          id: string
          leave_date: string | null
          login: string | null
          neighborhood: string | null
          note: string | null
          passport: string | null
          password: string | null
          phone: string | null
          photo_url: string | null
          position: string
          salary: number
          shift_id: string | null
          status: string
          updated_at: string
          work_shift: number | null
          work_site: string | null
        }
        Insert: {
          address?: string | null
          badge_code: string
          birth_date?: string | null
          created_at?: string
          department?: string
          full_name: string
          hikvision_person_id?: string | null
          hire_date?: string
          id?: string
          leave_date?: string | null
          login?: string | null
          neighborhood?: string | null
          note?: string | null
          passport?: string | null
          password?: string | null
          phone?: string | null
          photo_url?: string | null
          position?: string
          salary?: number
          shift_id?: string | null
          status?: string
          updated_at?: string
          work_shift?: number | null
          work_site?: string | null
        }
        Update: {
          address?: string | null
          badge_code?: string
          birth_date?: string | null
          created_at?: string
          department?: string
          full_name?: string
          hikvision_person_id?: string | null
          hire_date?: string
          id?: string
          leave_date?: string | null
          login?: string | null
          neighborhood?: string | null
          note?: string | null
          passport?: string | null
          password?: string | null
          phone?: string | null
          photo_url?: string | null
          position?: string
          salary?: number
          shift_id?: string | null
          status?: string
          updated_at?: string
          work_shift?: number | null
          work_site?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "face_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_audit: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          new_value: Json | null
          old_value: Json | null
          role: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          role?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          role?: string | null
        }
        Relationships: []
      }
      face_devices: {
        Row: {
          created_at: string
          id: string
          ip_address: string | null
          last_error: string | null
          last_event_at: string | null
          last_sync_at: string | null
          name: string
          site: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          ip_address?: string | null
          last_error?: string | null
          last_event_at?: string | null
          last_sync_at?: string | null
          name: string
          site: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          ip_address?: string | null
          last_error?: string | null
          last_event_at?: string | null
          last_sync_at?: string | null
          name?: string
          site?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      face_events: {
        Row: {
          created_at: string
          device_id: string | null
          direction: string
          employee_id: string | null
          event_time: string
          id: string
          person_code: string
          person_name: string | null
          raw: Json | null
          site: string
          work_date: string
        }
        Insert: {
          created_at?: string
          device_id?: string | null
          direction: string
          employee_id?: string | null
          event_time: string
          id?: string
          person_code: string
          person_name?: string | null
          raw?: Json | null
          site: string
          work_date: string
        }
        Update: {
          created_at?: string
          device_id?: string | null
          direction?: string
          employee_id?: string | null
          event_time?: string
          id?: string
          person_code?: string
          person_name?: string | null
          raw?: Json | null
          site?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "face_events_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "face_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "face_events_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      face_shifts: {
        Row: {
          created_at: string
          crosses_midnight: boolean
          end_time: string
          grace_minutes: number
          id: string
          name: string
          start_time: string
        }
        Insert: {
          created_at?: string
          crosses_midnight?: boolean
          end_time: string
          grace_minutes?: number
          id?: string
          name: string
          start_time: string
        }
        Update: {
          created_at?: string
          crosses_midnight?: boolean
          end_time?: string
          grace_minutes?: number
          id?: string
          name?: string
          start_time?: string
        }
        Relationships: []
      }
      form_history: {
        Row: {
          created_at: string
          field_key: string
          id: string
          user_id: string | null
          value: string
        }
        Insert: {
          created_at?: string
          field_key: string
          id?: string
          user_id?: string | null
          value: string
        }
        Update: {
          created_at?: string
          field_key?: string
          id?: string
          user_id?: string | null
          value?: string
        }
        Relationships: []
      }
      instrument_assignments: {
        Row: {
          box_number: string | null
          created_at: string
          employee_id: string
          id: string
          instrument_id: string
          issue_comment: string | null
          issued_at: string
          issued_by: string | null
          quantity: number
          return_comment: string | null
          returned_at: string | null
          returned_by: string | null
          written_off: boolean
        }
        Insert: {
          box_number?: string | null
          created_at?: string
          employee_id: string
          id?: string
          instrument_id: string
          issue_comment?: string | null
          issued_at?: string
          issued_by?: string | null
          quantity?: number
          return_comment?: string | null
          returned_at?: string | null
          returned_by?: string | null
          written_off?: boolean
        }
        Update: {
          box_number?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          instrument_id?: string
          issue_comment?: string | null
          issued_at?: string
          issued_by?: string | null
          quantity?: number
          return_comment?: string | null
          returned_at?: string | null
          returned_by?: string | null
          written_off?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "instrument_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instrument_assignments_instrument_id_fkey"
            columns: ["instrument_id"]
            isOneToOne: false
            referencedRelation: "instruments"
            referencedColumns: ["id"]
          },
        ]
      }
      instruments: {
        Row: {
          barcode: string | null
          category: string
          comment: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          inventory_number: string | null
          mxik_code: string | null
          name: string
          old_names: string[]
          price: number
          product_type_id: string | null
          quantity: number
          status: string
          updated_at: string
        }
        Insert: {
          barcode?: string | null
          category?: string
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          inventory_number?: string | null
          mxik_code?: string | null
          name: string
          old_names?: string[]
          price?: number
          product_type_id?: string | null
          quantity?: number
          status?: string
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          category?: string
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          inventory_number?: string | null
          mxik_code?: string | null
          name?: string
          old_names?: string[]
          price?: number
          product_type_id?: string | null
          quantity?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "instruments_product_type_id_fkey"
            columns: ["product_type_id"]
            isOneToOne: false
            referencedRelation: "product_types"
            referencedColumns: ["id"]
          },
        ]
      }
      intake_items: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          image_url: string | null
          location: string | null
          order_id: string | null
          phone: string | null
          product_id: string | null
          product_name: string
          quantity: number
          session_id: string
          source: string | null
          unit: string
          unit_price: number
          weight_kg: number | null
        }
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          image_url?: string | null
          location?: string | null
          order_id?: string | null
          phone?: string | null
          product_id?: string | null
          product_name: string
          quantity?: number
          session_id: string
          source?: string | null
          unit?: string
          unit_price?: number
          weight_kg?: number | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          image_url?: string | null
          location?: string | null
          order_id?: string | null
          phone?: string | null
          product_id?: string | null
          product_name?: string
          quantity?: number
          session_id?: string
          source?: string | null
          unit?: string
          unit_price?: number
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "intake_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_items_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "intake_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      intake_sessions: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          debt_id: string | null
          finalized_at: string | null
          finished_at: string | null
          id: string
          image_url: string | null
          invoice_number: string | null
          payment_type: string
          started_at: string
          status: string
          supplier: string | null
          updated_at: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          debt_id?: string | null
          finalized_at?: string | null
          finished_at?: string | null
          id?: string
          image_url?: string | null
          invoice_number?: string | null
          payment_type?: string
          started_at?: string
          status?: string
          supplier?: string | null
          updated_at?: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          debt_id?: string | null
          finalized_at?: string | null
          finished_at?: string | null
          id?: string
          image_url?: string | null
          invoice_number?: string | null
          payment_type?: string
          started_at?: string
          status?: string
          supplier?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      integration_log: {
        Row: {
          attempts: number
          created_at: string
          direction: string
          entity: string
          erp_id: string | null
          id: string
          onec_ref: string | null
          request: Json | null
          response: string | null
          status: string
          updated_at: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          direction: string
          entity: string
          erp_id?: string | null
          id?: string
          onec_ref?: string | null
          request?: Json | null
          response?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          direction?: string
          entity?: string
          erp_id?: string | null
          id?: string
          onec_ref?: string | null
          request?: Json | null
          response?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      metal_movements: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          direction: string
          id: string
          order_id: string | null
          quantity: number
          stock_id: string
          weight_kg: number
        }
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          direction: string
          id?: string
          order_id?: string | null
          quantity: number
          stock_id: string
          weight_kg: number
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          direction?: string
          id?: string
          order_id?: string | null
          quantity?: number
          stock_id?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "metal_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metal_movements_stock_id_fkey"
            columns: ["stock_id"]
            isOneToOne: false
            referencedRelation: "metal_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      metal_norms: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          length_mm: number
          metal_type: string
          thickness_mm: number
          updated_at: string
          weight_kg: number
          width_mm: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          length_mm: number
          metal_type: string
          thickness_mm: number
          updated_at?: string
          weight_kg: number
          width_mm: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          length_mm?: number
          metal_type?: string
          thickness_mm?: number
          updated_at?: string
          weight_kg?: number
          width_mm?: number
        }
        Relationships: []
      }
      metal_stock: {
        Row: {
          created_at: string
          id: string
          length_mm: number
          metal_type: string
          quantity: number
          thickness_mm: number
          updated_at: string
          weight_kg: number
          width_mm: number
        }
        Insert: {
          created_at?: string
          id?: string
          length_mm: number
          metal_type: string
          quantity?: number
          thickness_mm: number
          updated_at?: string
          weight_kg: number
          width_mm: number
        }
        Update: {
          created_at?: string
          id?: string
          length_mm?: number
          metal_type?: string
          quantity?: number
          thickness_mm?: number
          updated_at?: string
          weight_kg?: number
          width_mm?: number
        }
        Relationships: []
      }
      notification_user_states: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          notification_id: string
          read_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          notification_id: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          notification_id?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_user_states_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          entity: string | null
          entity_id: string | null
          id: string
          link: string | null
          read_at: string | null
          recipient_id: string | null
          recipient_role: string | null
          recipient_roles: string[] | null
          sender_id: string | null
          sender_name: string | null
          title: string
          type: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          link?: string | null
          read_at?: string | null
          recipient_id?: string | null
          recipient_role?: string | null
          recipient_roles?: string[] | null
          sender_id?: string | null
          sender_name?: string | null
          title: string
          type: string
        }
        Update: {
          body?: string | null
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          link?: string | null
          read_at?: string | null
          recipient_id?: string | null
          recipient_role?: string | null
          recipient_roles?: string[] | null
          sender_id?: string | null
          sender_name?: string | null
          title?: string
          type?: string
        }
        Relationships: []
      }
      order_files: {
        Row: {
          created_at: string
          file_name: string
          file_url: string
          id: string
          order_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          file_name?: string
          file_url: string
          id?: string
          order_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          file_url?: string
          id?: string
          order_id?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      order_number_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: string
          new_number: string
          old_number: string
          order_id: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_number: string
          old_number: string
          order_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_number?: string
          old_number?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_number_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_parts: {
        Row: {
          actual_qty: number
          created_at: string
          id: string
          norm_qty: number
          order_id: string
          part_name: string
          product_id: string | null
          unit: string
        }
        Insert: {
          actual_qty?: number
          created_at?: string
          id?: string
          norm_qty?: number
          order_id: string
          part_name: string
          product_id?: string | null
          unit?: string
        }
        Update: {
          actual_qty?: number
          created_at?: string
          id?: string
          norm_qty?: number
          order_id?: string
          part_name?: string
          product_id?: string | null
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_parts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_parts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_stages: {
        Row: {
          created_at: string
          finished_at: string | null
          group_id: string | null
          group_order: number | null
          handover_comment: string | null
          id: string
          name: string
          norm_days: number
          order_id: string
          otk_checked_at: string | null
          otk_comment: string | null
          planned_end: string | null
          planned_start: string | null
          qc_passed: boolean | null
          qc_required: boolean
          stage_order: number
          started_at: string | null
          status: Database["public"]["Enums"]["stage_status"]
          worker_changed_comment: string | null
          worker_id: string | null
          worker_name: string | null
        }
        Insert: {
          created_at?: string
          finished_at?: string | null
          group_id?: string | null
          group_order?: number | null
          handover_comment?: string | null
          id?: string
          name: string
          norm_days?: number
          order_id: string
          otk_checked_at?: string | null
          otk_comment?: string | null
          planned_end?: string | null
          planned_start?: string | null
          qc_passed?: boolean | null
          qc_required?: boolean
          stage_order: number
          started_at?: string | null
          status?: Database["public"]["Enums"]["stage_status"]
          worker_changed_comment?: string | null
          worker_id?: string | null
          worker_name?: string | null
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          group_id?: string | null
          group_order?: number | null
          handover_comment?: string | null
          id?: string
          name?: string
          norm_days?: number
          order_id?: string
          otk_checked_at?: string | null
          otk_comment?: string | null
          planned_end?: string | null
          planned_start?: string | null
          qc_passed?: boolean | null
          qc_required?: boolean
          stage_order?: number
          started_at?: string | null
          status?: Database["public"]["Enums"]["stage_status"]
          worker_changed_comment?: string | null
          worker_id?: string | null
          worker_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_stages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "stage_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_stages_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_supply_requests: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          department: string | null
          fulfilled_at: string | null
          id: string
          late_reason: string | null
          order_id: string | null
          product_id: string | null
          product_name: string
          quantity: number
          required_date: string | null
          source: string | null
          status: string
          supply_comment: string | null
          unit: string | null
          updated_at: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          fulfilled_at?: string | null
          id?: string
          late_reason?: string | null
          order_id?: string | null
          product_id?: string | null
          product_name: string
          quantity?: number
          required_date?: string | null
          source?: string | null
          status?: string
          supply_comment?: string | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          fulfilled_at?: string | null
          id?: string
          late_reason?: string | null
          order_id?: string | null
          product_id?: string | null
          product_name?: string
          quantity?: number
          required_date?: string | null
          source?: string | null
          status?: string
          supply_comment?: string | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_supply_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_supply_requests_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_template_parts: {
        Row: {
          created_at: string
          id: string
          part_name: string
          product_id: string | null
          qty_per_unit: number
          template_id: string
          unit: string
        }
        Insert: {
          created_at?: string
          id?: string
          part_name: string
          product_id?: string | null
          qty_per_unit?: number
          template_id: string
          unit?: string
        }
        Update: {
          created_at?: string
          id?: string
          part_name?: string
          product_id?: string | null
          qty_per_unit?: number
          template_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_template_parts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_template_parts_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "order_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      order_template_stages: {
        Row: {
          created_at: string
          id: string
          name: string
          norm_days: number
          qc_required: boolean
          stage_order: number
          template_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          norm_days?: number
          qc_required?: boolean
          stage_order: number
          template_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          norm_days?: number
          qc_required?: boolean
          stage_order?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_template_stages_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "order_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      order_templates: {
        Row: {
          created_at: string
          created_by: string | null
          default_quantity: number
          id: string
          name: string
          notes: string | null
          product_name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          default_quantity?: number
          id?: string
          name: string
          notes?: string | null
          product_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          default_quantity?: number
          id?: string
          name?: string
          notes?: string | null
          product_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          client_id: string | null
          comment: string | null
          created_at: string
          created_by: string | null
          deadline: string
          exception_approved_by: string | null
          id: string
          legacy_order_number: string | null
          order_date: string
          order_number: string
          priority: Database["public"]["Enums"]["order_priority"]
          product_image_url: string | null
          product_name: string
          quantity: number
          queue_position: number
          status: Database["public"]["Enums"]["order_status"]
          tz_file_url: string | null
          updated_at: string
        }
        Insert: {
          client_id?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          deadline: string
          exception_approved_by?: string | null
          id?: string
          legacy_order_number?: string | null
          order_date?: string
          order_number: string
          priority?: Database["public"]["Enums"]["order_priority"]
          product_image_url?: string | null
          product_name: string
          quantity?: number
          queue_position?: number
          status?: Database["public"]["Enums"]["order_status"]
          tz_file_url?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          deadline?: string
          exception_approved_by?: string | null
          id?: string
          legacy_order_number?: string | null
          order_date?: string
          order_number?: string
          priority?: Database["public"]["Enums"]["order_priority"]
          product_image_url?: string | null
          product_name?: string
          quantity?: number
          queue_position?: number
          status?: Database["public"]["Enums"]["order_status"]
          tz_file_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      product_type_barcode_aliases: {
        Row: {
          barcode: string
          created_at: string
          product_type_id: string
          reason: string
        }
        Insert: {
          barcode: string
          created_at?: string
          product_type_id: string
          reason: string
        }
        Update: {
          barcode?: string
          created_at?: string
          product_type_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_type_barcode_aliases_product_type_id_fkey"
            columns: ["product_type_id"]
            isOneToOne: false
            referencedRelation: "product_types"
            referencedColumns: ["id"]
          },
        ]
      }
      product_types: {
        Row: {
          barcode: string
          created_at: string
          id: string
          name: string
          technical: Json
          unit: string | null
        }
        Insert: {
          barcode: string
          created_at?: string
          id?: string
          name: string
          technical?: Json
          unit?: string | null
        }
        Update: {
          barcode?: string
          created_at?: string
          id?: string
          name?: string
          technical?: Json
          unit?: string | null
        }
        Relationships: []
      }
      products: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          barcode: string | null
          category: string | null
          created_at: string
          currency: string
          id: string
          image_url: string | null
          instrument_id: string | null
          last_price: number
          length_mm: number | null
          metal_type: string | null
          min_limit: number
          mxik_code: string | null
          name: string
          old_names: string[]
          phone: string | null
          priority: string
          product_type_id: string | null
          source: string | null
          stock_qty: number
          thickness_mm: number | null
          unit: string
          weight_kg: number | null
          width_mm: number | null
        }
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          barcode?: string | null
          category?: string | null
          created_at?: string
          currency?: string
          id?: string
          image_url?: string | null
          instrument_id?: string | null
          last_price?: number
          length_mm?: number | null
          metal_type?: string | null
          min_limit?: number
          mxik_code?: string | null
          name: string
          old_names?: string[]
          phone?: string | null
          priority?: string
          product_type_id?: string | null
          source?: string | null
          stock_qty?: number
          thickness_mm?: number | null
          unit?: string
          weight_kg?: number | null
          width_mm?: number | null
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          barcode?: string | null
          category?: string | null
          created_at?: string
          currency?: string
          id?: string
          image_url?: string | null
          instrument_id?: string | null
          last_price?: number
          length_mm?: number | null
          metal_type?: string | null
          min_limit?: number
          mxik_code?: string | null
          name?: string
          old_names?: string[]
          phone?: string | null
          priority?: string
          product_type_id?: string | null
          source?: string | null
          stock_qty?: number
          thickness_mm?: number | null
          unit?: string
          weight_kg?: number | null
          width_mm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_instrument_id_fkey"
            columns: ["instrument_id"]
            isOneToOne: false
            referencedRelation: "instruments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_product_type_id_fkey"
            columns: ["product_type_id"]
            isOneToOne: false
            referencedRelation: "product_types"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          department: string
          email: string | null
          full_name: string
          id: string
        }
        Insert: {
          created_at?: string
          department?: string
          email?: string | null
          full_name?: string
          id: string
        }
        Update: {
          created_at?: string
          department?: string
          email?: string | null
          full_name?: string
          id?: string
        }
        Relationships: []
      }
      reconciliation_documents: {
        Row: {
          created_at: string
          created_by: string
          id: string
          payload: Json
          result: Json
        }
        Insert: {
          created_at?: string
          created_by: string
          id: string
          payload: Json
          result: Json
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          payload?: Json
          result?: Json
        }
        Relationships: []
      }
      returns: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          id: string
          image_url: string | null
          location: string
          order_id: string | null
          product_id: string | null
          quantity: number
          reason: string | null
          return_type: Database["public"]["Enums"]["return_type"]
          returned_by_id: string | null
          returned_by_name: string | null
        }
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string | null
          location?: string
          order_id?: string | null
          product_id?: string | null
          quantity?: number
          reason?: string | null
          return_type: Database["public"]["Enums"]["return_type"]
          returned_by_id?: string | null
          returned_by_name?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string | null
          location?: string
          order_id?: string | null
          product_id?: string | null
          quantity?: number
          reason?: string | null
          return_type?: Database["public"]["Enums"]["return_type"]
          returned_by_id?: string | null
          returned_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "returns_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returns_returned_by_id_fkey"
            columns: ["returned_by_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      scan_history: {
        Row: {
          action: string
          code: string
          created_at: string
          id: string
          kind: string | null
          module: string
          product_id: string | null
          product_name: string | null
          product_type_id: string | null
          quantity: number | null
          raw_code: string | null
          result: string
          scanned_at: string
          scanned_by: string | null
          scanned_by_name: string | null
          stock_after: number | null
        }
        Insert: {
          action?: string
          code: string
          created_at?: string
          id?: string
          kind?: string | null
          module: string
          product_id?: string | null
          product_name?: string | null
          product_type_id?: string | null
          quantity?: number | null
          raw_code?: string | null
          result: string
          scanned_at?: string
          scanned_by?: string | null
          scanned_by_name?: string | null
          stock_after?: number | null
        }
        Update: {
          action?: string
          code?: string
          created_at?: string
          id?: string
          kind?: string | null
          module?: string
          product_id?: string | null
          product_name?: string | null
          product_type_id?: string | null
          quantity?: number | null
          raw_code?: string | null
          result?: string
          scanned_at?: string
          scanned_by?: string | null
          scanned_by_name?: string | null
          stock_after?: number | null
        }
        Relationships: []
      }
      service_request_items: {
        Row: {
          created_at: string
          id: string
          product_id: string | null
          product_name: string
          quantity: number
          service_request_id: string
          total_price: number
          unit_price: number
        }
        Insert: {
          created_at?: string
          id?: string
          product_id?: string | null
          product_name: string
          quantity?: number
          service_request_id: string
          total_price?: number
          unit_price?: number
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          service_request_id?: string
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_request_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_request_items_service_request_id_fkey"
            columns: ["service_request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_requests: {
        Row: {
          client_name: string
          client_phone: string | null
          created_at: string
          created_by: string | null
          deadline: string | null
          device_name: string
          finished_at: string | null
          id: string
          materials_cost: number
          notes: string | null
          problem_description: string
          received_at: string
          status: string
          updated_at: string
        }
        Insert: {
          client_name: string
          client_phone?: string | null
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          device_name: string
          finished_at?: string | null
          id?: string
          materials_cost?: number
          notes?: string | null
          problem_description: string
          received_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          client_name?: string
          client_phone?: string | null
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          device_name?: string
          finished_at?: string | null
          id?: string
          materials_cost?: number
          notes?: string | null
          problem_description?: string
          received_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      stage_group_items: {
        Row: {
          created_at: string
          group_id: string
          id: string
          item_order: number
          name: string
          norm_days: number
          qc_required: boolean
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          item_order?: number
          name: string
          norm_days?: number
          qc_required?: boolean
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          item_order?: number
          name?: string
          norm_days?: number
          qc_required?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "stage_group_items_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "stage_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_groups: {
        Row: {
          created_at: string
          group_order: number
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          group_order?: number
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          group_order?: number
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      stock_inventory_operations: {
        Row: {
          actor_id: string
          actor_name: string | null
          comment: string | null
          created_at: string
          delta: number
          id: string
          movement_id: string | null
          payload: Json
          product_id: string
          product_name: string
          requested_stock: number
          result: Json
          stock_after: number
          stock_before: number
        }
        Insert: {
          actor_id: string
          actor_name?: string | null
          comment?: string | null
          created_at?: string
          delta: number
          id: string
          movement_id?: string | null
          payload: Json
          product_id: string
          product_name: string
          requested_stock: number
          result: Json
          stock_after: number
          stock_before: number
        }
        Update: {
          actor_id?: string
          actor_name?: string | null
          comment?: string | null
          created_at?: string
          delta?: number
          id?: string
          movement_id?: string | null
          payload?: Json
          product_id?: string
          product_name?: string
          requested_stock?: number
          result?: Json
          stock_after?: number
          stock_before?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_inventory_operations_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_inventory_operations_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "supply_spendings"
            referencedColumns: ["stock_movement_id"]
          },
          {
            foreignKeyName: "stock_inventory_operations_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "supply2_spendings"
            referencedColumns: ["stock_movement_id"]
          },
          {
            foreignKeyName: "stock_inventory_operations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_issue_documents: {
        Row: {
          created_at: string
          created_by: string
          created_by_name: string
          employee_id: string
          employee_name: string
          id: string
          payload: Json
        }
        Insert: {
          created_at?: string
          created_by: string
          created_by_name: string
          employee_id: string
          employee_name: string
          id: string
          payload: Json
        }
        Update: {
          created_at?: string
          created_by?: string
          created_by_name?: string
          employee_id?: string
          employee_name?: string
          id?: string
          payload?: Json
        }
        Relationships: [
          {
            foreignKeyName: "stock_issue_documents_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          cross_order_reason: string | null
          currency: string
          direction: Database["public"]["Enums"]["movement_direction"]
          id: string
          image_url: string | null
          intake_item_id: string | null
          intake_session_id: string | null
          issue_document_id: string | null
          location: string
          order_id: string | null
          phone: string | null
          product_id: string | null
          quantity: number
          reason: string | null
          recipient_employee_id: string | null
          recipient_name: string | null
          reconciliation_key: string | null
          reconciliation_payload: Json | null
          source: string | null
          source_order_id: string | null
          stock_after: number | null
          stock_before: number | null
          supply_request_id: string | null
          taken_by: string | null
          unit_price: number
          weight_kg: number | null
        }
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          cross_order_reason?: string | null
          currency?: string
          direction: Database["public"]["Enums"]["movement_direction"]
          id?: string
          image_url?: string | null
          intake_item_id?: string | null
          intake_session_id?: string | null
          issue_document_id?: string | null
          location?: string
          order_id?: string | null
          phone?: string | null
          product_id?: string | null
          quantity: number
          reason?: string | null
          recipient_employee_id?: string | null
          recipient_name?: string | null
          reconciliation_key?: string | null
          reconciliation_payload?: Json | null
          source?: string | null
          source_order_id?: string | null
          stock_after?: number | null
          stock_before?: number | null
          supply_request_id?: string | null
          taken_by?: string | null
          unit_price?: number
          weight_kg?: number | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          cross_order_reason?: string | null
          currency?: string
          direction?: Database["public"]["Enums"]["movement_direction"]
          id?: string
          image_url?: string | null
          intake_item_id?: string | null
          intake_session_id?: string | null
          issue_document_id?: string | null
          location?: string
          order_id?: string | null
          phone?: string | null
          product_id?: string | null
          quantity?: number
          reason?: string | null
          recipient_employee_id?: string | null
          recipient_name?: string | null
          reconciliation_key?: string | null
          reconciliation_payload?: Json | null
          source?: string | null
          source_order_id?: string | null
          stock_after?: number | null
          stock_before?: number | null
          supply_request_id?: string | null
          taken_by?: string | null
          unit_price?: number
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_intake_item_id_fkey"
            columns: ["intake_item_id"]
            isOneToOne: false
            referencedRelation: "intake_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_intake_session_id_fkey"
            columns: ["intake_session_id"]
            isOneToOne: false
            referencedRelation: "intake_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_issue_document_id_fkey"
            columns: ["issue_document_id"]
            isOneToOne: false
            referencedRelation: "stock_issue_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_recipient_employee_id_fkey"
            columns: ["recipient_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_source_order_id_fkey"
            columns: ["source_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_supply_request_id_fkey"
            columns: ["supply_request_id"]
            isOneToOne: false
            referencedRelation: "order_supply_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_expenses: {
        Row: {
          account: string
          amount: number
          category: string
          comment: string | null
          created_at: string
          created_by: string
          currency: string
          deleted_at: string | null
          document_id: string
          employee_id: string
          employee_name: string
          id: string
          spent_at: string
          updated_at: string
          version: number
        }
        Insert: {
          account: string
          amount: number
          category: string
          comment?: string | null
          created_at?: string
          created_by: string
          currency: string
          deleted_at?: string | null
          document_id: string
          employee_id: string
          employee_name: string
          id?: string
          spent_at: string
          updated_at?: string
          version?: number
        }
        Update: {
          account?: string
          amount?: number
          category?: string
          comment?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          deleted_at?: string | null
          document_id?: string
          employee_id?: string
          employee_name?: string
          id?: string
          spent_at?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "supplier_expenses_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "reconciliation_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_expenses_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vacancies: {
        Row: {
          address: string | null
          birth_date: string | null
          created_at: string
          created_by: string | null
          department: string | null
          expected_salary: number | null
          experience: string | null
          first_name: string
          hired_employee_id: string | null
          id: string
          last_name: string
          neighborhood: string | null
          note: string | null
          passport: string | null
          phone: string
          position: string | null
          resume_url: string | null
          status: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          birth_date?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          expected_salary?: number | null
          experience?: string | null
          first_name: string
          hired_employee_id?: string | null
          id?: string
          last_name: string
          neighborhood?: string | null
          note?: string | null
          passport?: string | null
          phone: string
          position?: string | null
          resume_url?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          birth_date?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          expected_salary?: number | null
          experience?: string | null
          first_name?: string
          hired_employee_id?: string | null
          id?: string
          last_name?: string
          neighborhood?: string | null
          note?: string | null
          passport?: string | null
          phone?: string
          position?: string | null
          resume_url?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vacancies_hired_employee_id_fkey"
            columns: ["hired_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_deletions: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          created_at: string
          entity: string
          entity_id: string
          id: string
          result: Json
          snapshot: Json
        }
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          entity: string
          entity_id: string
          id?: string
          result: Json
          snapshot: Json
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          entity?: string
          entity_id?: string
          id?: string
          result?: Json
          snapshot?: Json
        }
        Relationships: []
      }
    }
    Views: {
      chassis_alerts: {
        Row: {
          detail: string | null
          entity: string | null
          entity_id: string | null
          kind: string | null
          severity: string | null
          since: string | null
          title: string | null
        }
        Relationships: []
      }
      chassis_monthly: {
        Row: {
          acts_gross: number | null
          body_type_id: string | null
          body_type_name: string | null
          month: string | null
          received: number | null
          shipped: number | null
        }
        Relationships: []
      }
      chassis_overview: {
        Row: {
          act_id: string | null
          act_no: string | null
          act_status: Database["public"]["Enums"]["chassis_act_status"] | null
          body_type_id: string | null
          body_type_name: string | null
          client_id: string | null
          client_name: string | null
          created_at: string | null
          days_expected: number | null
          days_on_site: number | null
          defects: string | null
          engine_no: string | null
          esf_date: string | null
          esf_number: string | null
          id: string | null
          inbound_proxy: string | null
          intake_act_no: string | null
          kit: Json | null
          mileage_km: number | null
          model: string | null
          order_id: string | null
          order_number: string | null
          order_status: Database["public"]["Enums"]["order_status"] | null
          photo_paths: string[] | null
          received_at: string | null
          spec_line_id: string | null
          status: Database["public"]["Enums"]["chassis_status"] | null
          test_passed_at: string | null
          vin: string | null
          vin_tail: string | null
          warning: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chassis_body_type_id_fkey"
            columns: ["body_type_id"]
            isOneToOne: false
            referencedRelation: "body_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_spec_line_id_fkey"
            columns: ["spec_line_id"]
            isOneToOne: false
            referencedRelation: "chassis_spec_balance"
            referencedColumns: ["spec_line_id"]
          },
          {
            foreignKeyName: "chassis_spec_line_id_fkey"
            columns: ["spec_line_id"]
            isOneToOne: false
            referencedRelation: "chassis_spec_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      chassis_spec_balance: {
        Row: {
          body_type_id: string | null
          body_type_name: string | null
          client_id: string | null
          client_name: string | null
          contract_no: string | null
          in_acts: number | null
          price_gross: number | null
          qty: number | null
          remaining: number | null
          spec_date: string | null
          spec_id: string | null
          spec_line_id: string | null
          spec_no: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chassis_spec_lines_body_type_id_fkey"
            columns: ["body_type_id"]
            isOneToOne: false
            referencedRelation: "body_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chassis_specs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_integrity_issues: {
        Row: {
          cnt: number | null
          detail: string | null
          issue: string | null
        }
        Relationships: []
      }
      supply_spendings: {
        Row: {
          brought_by: string | null
          created_at: string | null
          created_by: string | null
          currency: string | null
          order_id: string | null
          order_number: string | null
          product_name: string | null
          quantity: number | null
          source: string | null
          stock_movement_id: string | null
          total: number | null
          unit: string | null
          unit_price: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      supply2_spendings: {
        Row: {
          brought_by: string | null
          created_at: string | null
          created_by: string | null
          currency: string | null
          order_id: string | null
          order_number: string | null
          product_name: string | null
          quantity: number | null
          source: string | null
          stock_movement_id: string | null
          total: number | null
          unit: string | null
          unit_price: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      apply_catalog_mapping: {
        Args: { _rows: Json; _source_key: string }
        Returns: Json
      }
      archive_or_delete_warehouse_products: {
        Args: { _expected_qty: number; _ids: string[] }
        Returns: Json
      }
      bind_barcode_alias: {
        Args: { _code: string; _product_id: string }
        Returns: Json
      }
      can_edit_intake: { Args: { _user_id: string }; Returns: boolean }
      can_manage_daily_tasks: { Args: { _u: string }; Returns: boolean }
      can_manage_employee_badges: { Args: never; Returns: boolean }
      can_manage_trips: { Args: { _user_id: string }; Returns: boolean }
      cash_available: { Args: { _cur: string; _pt: string }; Returns: number }
      cash_exchange: {
        Args: {
          _actor_name: string
          _comment: string
          _from_amount: number
          _from_cur: string
          _from_pt: string
          _rate: number
          _to_cur: string
          _to_pt: string
        }
        Returns: undefined
      }
      cash_reset_at: { Args: { _kassa: string }; Returns: string }
      catalog_name_key: { Args: { _name: string }; Returns: string }
      change_supplier_expense: {
        Args: {
          _delete?: boolean
          _id: string
          _values?: Json
          _version: number
        }
        Returns: undefined
      }
      chassis__begin: {
        Args: { _roles: Database["public"]["Enums"]["app_role"][] }
        Returns: string
      }
      chassis__end: { Args: never; Returns: undefined }
      chassis__log: {
        Args: {
          _act: string
          _chassis: string
          _comment: string
          _from: string
          _role: string
          _to: string
        }
        Returns: undefined
      }
      chassis__move_act_chassis: {
        Args: {
          _act: string
          _comment: string
          _from: Database["public"]["Enums"]["chassis_status"]
          _role: string
          _to: Database["public"]["Enums"]["chassis_status"]
        }
        Returns: undefined
      }
      chassis_business_days_since: { Args: { _ts: string }; Returns: number }
      chassis_can_view: { Args: never; Returns: boolean }
      chassis_close_act: { Args: { _act_id: string }; Returns: undefined }
      chassis_create_act: {
        Args: { _act_date: string; _chassis_ids: string[] }
        Returns: string
      }
      chassis_esf_line: { Args: { _act_id: string }; Returns: Json }
      chassis_expect: {
        Args: { _client_id: string; _proxy?: string; _vins: string[] }
        Returns: Json
      }
      chassis_mark_ready: {
        Args: { _chassis_id: string; _comment?: string; _test_passed: boolean }
        Returns: undefined
      }
      chassis_normalize_vin: { Args: { _vin: string }; Returns: string }
      chassis_receive: {
        Args: {
          _body_type_id?: string
          _client_id?: string
          _defects: string
          _engine_no: string
          _kit: Json
          _mileage: number
          _photo_paths: string[]
          _proxy: string
          _vin: string
        }
        Returns: string
      }
      chassis_register_esf: {
        Args: {
          _act_id: string
          _esf_amount: number
          _esf_date: string
          _esf_number: string
        }
        Returns: undefined
      }
      chassis_replace_act: {
        Args: { _chassis_ids: string[]; _old_act_id: string; _reason: string }
        Returns: string
      }
      chassis_ship_act: {
        Args: {
          _act_id: string
          _recipient_name: string
          _recipient_proxy: string
          _shipped_at: string
        }
        Returns: undefined
      }
      chassis_status_label: { Args: { _s: string }; Returns: string }
      chassis_to_production: {
        Args: { _chassis_id: string; _order_id: string; _spec_line_id: string }
        Returns: undefined
      }
      chassis_void_act: {
        Args: { _act_id: string; _reason: string }
        Returns: undefined
      }
      clear_intake_invoice_image: {
        Args: { _session_id: string }
        Returns: undefined
      }
      close_intake_invoice: {
        Args: { _session_id: string }
        Returns: undefined
      }
      debt_has_payments: { Args: { _debt: string }; Returns: boolean }
      delete_intake_invoice: {
        Args: { _session_id: string }
        Returns: undefined
      }
      delete_intake_invoice_item: {
        Args: { _item_id: string }
        Returns: undefined
      }
      delete_warehouse_record: {
        Args: { _entity: string; _expected_qty: number; _ids: string[] }
        Returns: Json
      }
      employee_name_key: { Args: { _n: string }; Returns: string }
      finalize_intake_session: {
        Args: { _session_id: string }
        Returns: undefined
      }
      finalize_scan: {
        Args: {
          _action: string
          _id: string
          _quantity: number
          _stock_after: number
        }
        Returns: undefined
      }
      get_employee_badges_for_print: {
        Args: never
        Returns: {
          badge_code: string
          department: string
          full_name: string
          hire_date: string
          id: string
          photo_url: string | null
          position: string
        }[]
      }
      get_employee_badges: {
        Args: never
        Returns: {
          badge_code: string
          id: string
        }[]
      }
      has_any_role: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_prepared_employee_badges: { Args: { _rows: Json }; Returns: Json }
      is_chat_participant: {
        Args: { _conv: string; _user: string }
        Returns: boolean
      }
      is_my_trip: { Args: { _trip: string; _user: string }; Returns: boolean }
      issue_employee_products: {
        Args: { _employee_id: string; _items: Json; _key: string }
        Returns: Json
      }
      log_scan: {
        Args: {
          _action: string
          _code: string
          _kind: string
          _module: string
          _product_id: string
          _product_name: string
          _product_type_id: string
          _result: string
        }
        Returns: string
      }
      log_scan_raw: {
        Args: {
          _action: string
          _code: string
          _kind: string
          _module: string
          _product_id: string
          _product_name: string
          _product_type_id: string
          _raw: string
          _result: string
        }
        Returns: string
      }
      metal_consume: {
        Args: {
          _actor_name?: string
          _comment?: string
          _order_id: string
          _quantity: number
          _stock_id: string
        }
        Returns: number
      }
      metal_consume_product: {
        Args: {
          _actor_name: string
          _comment: string
          _kg_per_piece: number
          _order_id: string
          _pieces: number
          _product_id: string
        }
        Returns: number
      }
      metal_intake: {
        Args: {
          _actor_name?: string
          _comment?: string
          _length: number
          _metal_type: string
          _quantity: number
          _thickness: number
          _weight_kg: number
          _width: number
        }
        Returns: string
      }
      metal_intake_product: {
        Args: {
          _actor_name?: string
          _comment?: string
          _currency?: string
          _kg_per_piece: number
          _length: number
          _location?: string
          _metal_type: string
          _pieces: number
          _thickness: number
          _unit_price?: number
          _width: number
        }
        Returns: string
      }
      normalize_employee_badge: { Args: { _code: string }; Returns: string }
      order_prefix: { Args: { _name: string }; Returns: string }
      order_series: { Args: { _prefix: string }; Returns: string }
      remove_factory_barcode: {
        Args: { _code: string; _type_id: string }
        Returns: undefined
      }
      renumber_orders: {
        Args: { _include_completed: boolean }
        Returns: number
      }
      reorder_orders: { Args: { _ids: string[] }; Returns: undefined }
      resolve_catalog_scan: {
        Args: { _code: string }
        Returns: {
          archived_at: string | null
          archived_by: string | null
          barcode: string | null
          category: string | null
          created_at: string
          currency: string
          id: string
          image_url: string | null
          instrument_id: string | null
          last_price: number
          length_mm: number | null
          metal_type: string | null
          min_limit: number
          mxik_code: string | null
          name: string
          old_names: string[]
          phone: string | null
          priority: string
          product_type_id: string | null
          source: string | null
          stock_qty: number
          thickness_mm: number | null
          unit: string
          weight_kg: number | null
          width_mm: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "products"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      resolve_employee_badge: {
        Args: { _code: string }
        Returns: {
          full_name: string
          id: string
          status: string
        }[]
      }
      save_product_inventory: {
        Args: {
          _changes?: Json
          _comment?: string
          _expected_stock: number
          _key: string
          _product_id: string
          _quantity: number
        }
        Returns: Json
      }
      scan_barcode_matches: {
        Args: { _barcode: string; _code: string }
        Returns: boolean
      }
      scan_catalog: { Args: { _code: string }; Returns: Json }
      scan_code_variants: { Args: { _code: string }; Returns: string[] }
      set_employee_badge: {
        Args: { _code: string; _employee_id: string; _expected_code: string }
        Returns: string
      }
      set_employee_work_shift: {
        Args: { _employee_id: string; _shift: number }
        Returns: undefined
      }
      set_product_barcode: {
        Args: { _code: string; _expected_code: string; _product_id: string }
        Returns: Json
      }
      set_product_mxik: {
        Args: { _code: string; _expected_code: string; _product_id: string }
        Returns: undefined
      }
      stock_balance_check: {
        Args: never
        Returns: {
          diff: number
          history_qty: number
          name: string
          product_id: string
          stock_qty: number
          unit: string
        }[]
      }
      supplier_available: {
        Args: { _account: string; _currency: string }
        Returns: number
      }
      sync_intake_debt: { Args: { _session_id: string }; Returns: undefined }
      update_intake_invoice: {
        Args: { _image_url?: string; _session_id: string; _supplier?: string }
        Returns: undefined
      }
      update_intake_invoice_item: {
        Args: {
          _currency?: string
          _item_id: string
          _quantity: number
          _unit_price: number
        }
        Returns: undefined
      }
      warehouse_product_has_history: { Args: { _id: string }; Returns: boolean }
      warehouse_reconcile: {
        Args: {
          _comment?: string
          _currency?: string
          _key: string
          _name: string
          _price?: number
          _product_id: string
          _quantity: number
          _technical?: Json
          _unit: string
        }
        Returns: Json
      }
      warehouse_reconcile_expenses: {
        Args: {
          _barcode: string
          _comment?: string
          _currency?: string
          _expenses?: Json
          _key: string
          _name: string
          _price?: number
          _product_id: string
          _quantity: number
          _technical?: Json
          _unit: string
        }
        Returns: Json
      }
      warehouse_reconcile_with_barcode: {
        Args: {
          _barcode: string
          _comment?: string
          _currency?: string
          _key: string
          _name: string
          _price?: number
          _product_id: string
          _quantity: number
          _technical?: Json
          _unit: string
        }
        Returns: Json
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "marketing"
        | "manager"
        | "worker"
        | "warehouse"
        | "supply"
        | "otk"
        | "hr"
        | "cashier"
        | "engineer"
        | "chief_accountant"
        | "accountant"
      chassis_act_status: "draft" | "shipped" | "esf_issued" | "closed" | "void"
      chassis_status:
        | "expected"
        | "received"
        | "in_production"
        | "ready"
        | "in_act"
        | "shipped"
        | "esf_issued"
        | "closed"
        | "returned_without_work"
      defect_resolution: "rework" | "write_off" | "pending"
      movement_direction: "in" | "out"
      order_priority: "normal" | "exception"
      order_status:
        | "pending"
        | "in_progress"
        | "completed"
        | "delayed"
        | "cancelled"
      return_type: "worker_to_warehouse" | "warehouse_to_shop"
      stage_status: "pending" | "in_progress" | "completed" | "delayed"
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
    Enums: {
      app_role: [
        "admin",
        "marketing",
        "manager",
        "worker",
        "warehouse",
        "supply",
        "otk",
        "hr",
        "cashier",
        "engineer",
        "chief_accountant",
        "accountant",
      ],
      chassis_act_status: ["draft", "shipped", "esf_issued", "closed", "void"],
      chassis_status: [
        "expected",
        "received",
        "in_production",
        "ready",
        "in_act",
        "shipped",
        "esf_issued",
        "closed",
        "returned_without_work",
      ],
      defect_resolution: ["rework", "write_off", "pending"],
      movement_direction: ["in", "out"],
      order_priority: ["normal", "exception"],
      order_status: [
        "pending",
        "in_progress",
        "completed",
        "delayed",
        "cancelled",
      ],
      return_type: ["worker_to_warehouse", "warehouse_to_shop"],
      stage_status: ["pending", "in_progress", "completed", "delayed"],
    },
  },
} as const
