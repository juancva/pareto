export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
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
  public: {
    Tables: {
      analytics_events: {
        Row: {
          created_at: string
          event_name: string
          id: string
          properties: Json | null
          session_id: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          event_name: string
          id?: string
          properties?: Json | null
          session_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_name?: string
          id?: string
          properties?: Json | null
          session_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          id: string
          is_public: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
          value_type: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          id?: string
          is_public?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
          value_type?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          id?: string
          is_public?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
          value_type?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          ip_address: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      email_events: {
        Row: {
          created_at: string
          email_id: string
          event_type: string
          id: number
          occurred_at: string
          payload: Json
          svix_id: string
        }
        Insert: {
          created_at?: string
          email_id: string
          event_type: string
          id?: never
          occurred_at: string
          payload?: Json
          svix_id: string
        }
        Update: {
          created_at?: string
          email_id?: string
          event_type?: string
          id?: never
          occurred_at?: string
          payload?: Json
          svix_id?: string
        }
        Relationships: []
      }
      email_logs: {
        Row: {
          created_at: string
          delivered_at: string | null
          error_message: string | null
          id: number
          metadata: Json | null
          opened_at: string | null
          provider_id: string | null
          status: string
          subject: string
          template: string
          to_email: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          delivered_at?: string | null
          error_message?: string | null
          id?: never
          metadata?: Json | null
          opened_at?: string | null
          provider_id?: string | null
          status?: string
          subject: string
          template: string
          to_email: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          error_message?: string | null
          id?: never
          metadata?: Json | null
          opened_at?: string | null
          provider_id?: string | null
          status?: string
          subject?: string
          template?: string
          to_email?: string
          user_id?: string | null
        }
        Relationships: []
      }
      integration_logs: {
        Row: {
          created_at: string
          direction: string
          duration_ms: number | null
          id: string
          request_summary: string | null
          response_summary: string | null
          service: string
          status_code: number | null
        }
        Insert: {
          created_at?: string
          direction: string
          duration_ms?: number | null
          id?: string
          request_summary?: string | null
          response_summary?: string | null
          service: string
          status_code?: number | null
        }
        Update: {
          created_at?: string
          direction?: string
          duration_ms?: number | null
          id?: string
          request_summary?: string | null
          response_summary?: string | null
          service?: string
          status_code?: number | null
        }
        Relationships: []
      }
      legal_pages: {
        Row: {
          content_html: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          id: string
          is_published: boolean
          published_at: string | null
          slug: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          content_html?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_published?: boolean
          published_at?: string | null
          slug: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content_html?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_published?: boolean
          published_at?: string | null
          slug?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          created_by: string | null
          id: number
          is_read: boolean
          metadata: Json | null
          read_at: string | null
          title: string
          type: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          is_read?: boolean
          metadata?: Json | null
          read_at?: string | null
          title: string
          type?: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          is_read?: boolean
          metadata?: Json | null
          read_at?: string | null
          title?: string
          type?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      organizations: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          id: string
          is_name_custom: boolean
          name: string
          slug: string
          timezone: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_name_custom?: boolean
          name: string
          slug: string
          timezone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_name_custom?: boolean
          name?: string
          slug?: string
          timezone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          app_role: string
          avatar_url: string | null
          created_at: string
          created_by: string | null
          deactivated_at: string | null
          deactivated_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          email: string
          first_name: string | null
          id: string
          is_active: boolean
          last_name: string | null
          org_role: string
          organization_id: string | null
          theme_preference: string
          timezone: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          app_role?: string
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          deactivated_at?: string | null
          deactivated_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          email: string
          first_name?: string | null
          id: string
          is_active?: boolean
          last_name?: string | null
          org_role?: string
          organization_id?: string | null
          theme_preference?: string
          timezone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          app_role?: string
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          deactivated_at?: string | null
          deactivated_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          email?: string
          first_name?: string | null
          id?: string
          is_active?: boolean
          last_name?: string | null
          org_role?: string
          organization_id?: string | null
          theme_preference?: string
          timezone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_new_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string
          device_id: string | null
          id: string
          last_seen_at: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          device_id?: string | null
          id?: string
          last_seen_at?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string | null
          id?: string
          last_seen_at?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      system_logs: {
        Row: {
          context: Json
          created_at: string
          id: number
          level: string
          message: string
          source: string
        }
        Insert: {
          context?: Json
          created_at?: string
          id?: never
          level: string
          message: string
          source: string
        }
        Update: {
          context?: Json
          created_at?: string
          id?: never
          level?: string
          message?: string
          source?: string
        }
        Relationships: []
      }
      user_activity: {
        Row: {
          last_active_at: string
          user_id: string
        }
        Insert: {
          last_active_at?: string
          user_id: string
        }
        Update: {
          last_active_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_consents: {
        Row: {
          accepted: boolean
          created_at: string
          created_by: string | null
          document_type: string
          document_version: string
          id: string
          ip_address: unknown
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          accepted?: boolean
          created_at?: string
          created_by?: string | null
          document_type: string
          document_version: string
          id?: string
          ip_address?: unknown
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          accepted?: boolean
          created_at?: string
          created_by?: string | null
          document_type?: string
          document_version?: string
          id?: string
          ip_address?: unknown
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_files: {
        Row: {
          bucket: string
          confirmed_at: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          entity_id: string | null
          entity_type: string | null
          file_name: string
          file_size: number
          id: string
          is_confirmed: boolean
          mime_type: string
          storage_path: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          bucket?: string
          confirmed_at?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          entity_id?: string | null
          entity_type?: string | null
          file_name: string
          file_size: number
          id?: string
          is_confirmed?: boolean
          mime_type: string
          storage_path: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          bucket?: string
          confirmed_at?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          entity_id?: string | null
          entity_type?: string | null
          file_name?: string
          file_size?: number
          id?: string
          is_confirmed?: boolean
          mime_type?: string
          storage_path?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      hypopg_hidden_indexes: {
        Row: {
          am_name: unknown
          index_name: unknown
          indexrelid: unknown
          is_hypo: boolean | null
          schema_name: unknown
          table_name: unknown
        }
        Relationships: []
      }
      hypopg_list_indexes: {
        Row: {
          am_name: unknown
          index_name: string | null
          indexrelid: unknown
          schema_name: unknown
          table_name: unknown
        }
        Relationships: []
      }
    }
    Functions: {
      admin_update_user_profile: {
        Args: {
          p_avatar_url?: string
          p_clear_avatar?: boolean
          p_first_name?: string
          p_last_name?: string
          p_user_id: string
        }
        Returns: Json
      }
      assert_internal_role: {
        Args: { p_allow_direct?: boolean }
        Returns: undefined
      }
      bulk_insert_notifications: { Args: { p_rows: Json }; Returns: Json }
      check_user_consent: {
        Args: { p_document_type: string; p_document_version: string }
        Returns: boolean
      }
      cleanup_orphan_user_files: {
        Args: never
        Returns: {
          deleted_count: number
        }[]
      }
      confirm_user_file: {
        Args: { p_entity_id: string; p_entity_type: string; p_file_id: string }
        Returns: Json
      }
      create_notification: {
        Args: {
          p_body?: string
          p_created_by?: string
          p_metadata?: Json
          p_title: string
          p_type?: string
          p_user_id: string
        }
        Returns: undefined
      }
      create_user_file: {
        Args: {
          p_bucket: string
          p_entity_type?: string
          p_file_name: string
          p_file_size: number
          p_mime_type: string
          p_storage_path: string
        }
        Returns: Json
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      deactivate_user: { Args: { p_user_id: string }; Returns: Json }
      delete_stale_push_tokens: { Args: { p_pairs: Json }; Returns: number }
      get_admin_audit_logs: {
        Args: {
          p_action?: string
          p_cursor?: string
          p_date_from?: string
          p_date_to?: string
          p_entity_type?: string
          p_page_size?: number
          p_search?: string
          p_user_id?: string
        }
        Returns: Json
      }
      get_admin_users: {
        Args: {
          p_page?: number
          p_page_size?: number
          p_role?: string
          p_search?: string
          p_sort_by?: string
          p_sort_dir?: string
          p_status?: string
        }
        Returns: Json
      }
      get_alert_email: { Args: never; Returns: string }
      get_all_legal_pages: { Args: never; Returns: Json }
      get_app_settings: {
        Args: never
        Returns: {
          description: string
          is_public: boolean
          key: string
          value: Json
          value_type: string
        }[]
      }
      get_email_delivery_status: {
        Args: { p_email_id: string }
        Returns: string
      }
      get_legal_page: { Args: { p_slug: string }; Returns: Json }
      get_my_notifications: {
        Args: { p_page?: number; p_page_size?: number }
        Returns: Json
      }
      get_my_organization_id: { Args: never; Returns: string }
      get_my_profile: { Args: never; Returns: Json }
      get_notification_flag: { Args: { p_key: string }; Returns: boolean }
      get_notification_flags: { Args: never; Returns: Json }
      get_organization_members: {
        Args: {
          p_org_id: string
          p_page?: number
          p_page_size?: number
          p_search?: string
        }
        Returns: Json
      }
      get_public_app_settings: {
        Args: never
        Returns: {
          description: string
          is_public: boolean
          key: string
          value: Json
          value_type: string
        }[]
      }
      get_push_tokens_for_users: {
        Args: { p_user_ids: string[] }
        Returns: Json
      }
      get_security_definer_grants: {
        Args: never
        Returns: {
          function_name: string
          grantee: string
        }[]
      }
      get_unread_notification_count: { Args: never; Returns: number }
      has_welcome_email: { Args: { p_user_id: string }; Returns: boolean }
      hypopg: { Args: never; Returns: Record<string, unknown>[] }
      hypopg_create_index: {
        Args: { sql_order: string }
        Returns: Record<string, unknown>[]
      }
      hypopg_drop_index: { Args: { indexid: unknown }; Returns: boolean }
      hypopg_get_indexdef: { Args: { indexid: unknown }; Returns: string }
      hypopg_hidden_indexes: {
        Args: never
        Returns: {
          indexid: unknown
        }[]
      }
      hypopg_hide_index: { Args: { indexid: unknown }; Returns: boolean }
      hypopg_relation_size: { Args: { indexid: unknown }; Returns: number }
      hypopg_reset: { Args: never; Returns: undefined }
      hypopg_reset_index: { Args: never; Returns: undefined }
      hypopg_unhide_all_indexes: { Args: never; Returns: undefined }
      hypopg_unhide_index: { Args: { indexid: unknown }; Returns: boolean }
      immutable_unaccent: { Args: { "": string }; Returns: string }
      index_advisor: {
        Args: { query: string }
        Returns: {
          errors: string[]
          index_statements: string[]
          startup_cost_after: Json
          startup_cost_before: Json
          total_cost_after: Json
          total_cost_before: Json
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      is_last_active_admin: { Args: { p_user_id: string }; Returns: boolean }
      is_org_admin: { Args: { p_org_id: string }; Returns: boolean }
      is_valid_entity_type: { Args: { p_value: string }; Returns: boolean }
      log_analytics_event: {
        Args: {
          p_event_name?: string
          p_properties?: Json
          p_session_id?: string
          p_user_id?: string
        }
        Returns: undefined
      }
      log_audit_event: {
        Args: {
          p_action: string
          p_after_data?: Json
          p_before_data?: Json
          p_entity_id?: string
          p_entity_type?: string
          p_ip_address?: string
          p_user_id: string
        }
        Returns: undefined
      }
      log_email: {
        Args: {
          p_error_message?: string
          p_metadata?: Json
          p_provider_id?: string
          p_status?: string
          p_subject: string
          p_template: string
          p_to_email: string
          p_user_id?: string
        }
        Returns: undefined
      }
      log_event: {
        Args: {
          p_context?: Json
          p_level: string
          p_message: string
          p_source: string
        }
        Returns: undefined
      }
      log_integration_event: {
        Args: {
          p_direction: string
          p_duration_ms?: number
          p_request_summary?: string
          p_response_summary?: string
          p_service: string
          p_status_code?: number
        }
        Returns: undefined
      }
      log_storage_integration: {
        Args: {
          p_duration_ms?: number
          p_operation: string
          p_status_code?: number
          p_success: boolean
        }
        Returns: undefined
      }
      mark_all_notifications_read: { Args: never; Returns: Json }
      mark_notification_read: {
        Args: { p_notification_id: number }
        Returns: Json
      }
      purge_analytics_events: { Args: never; Returns: number }
      purge_email_events: { Args: never; Returns: number }
      purge_email_logs: { Args: never; Returns: number }
      purge_integration_logs: { Args: never; Returns: number }
      purge_system_logs: { Args: never; Returns: number }
      reactivate_user: { Args: { p_user_id: string }; Returns: Json }
      record_consent: {
        Args: {
          p_document_type: string
          p_document_version: string
          p_ip_address?: unknown
          p_user_agent?: string
        }
        Returns: undefined
      }
      record_email_event: {
        Args: {
          p_email_id: string
          p_event_type: string
          p_occurred_at: string
          p_payload?: Json
          p_svix_id: string
        }
        Returns: boolean
      }
      register_push_token: {
        Args: { p_device_id?: string; p_platform: string; p_token: string }
        Returns: Json
      }
      soft_delete_user_file: { Args: { p_file_id: string }; Returns: Json }
      touch_user_activity: { Args: never; Returns: undefined }
      update_member_role: {
        Args: { p_new_role: string; p_org_id: string; p_user_id: string }
        Returns: Json
      }
      update_my_organization_name: { Args: { p_name: string }; Returns: Json }
      update_my_profile: {
        Args: {
          p_avatar_url?: string
          p_clear_avatar_url?: boolean
          p_clear_first_name?: boolean
          p_clear_last_name?: boolean
          p_clear_timezone?: boolean
          p_first_name?: string
          p_last_name?: string
          p_theme_preference?: string
          p_timezone?: string
        }
        Returns: Json
      }
      update_notification_flag: {
        Args: { p_key: string; p_value: boolean }
        Returns: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          id: string
          is_public: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
          value_type: string
        }
        SetofOptions: {
          from: "*"
          to: "app_settings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_user_app_role: {
        Args: { p_new_role: string; p_user_id: string }
        Returns: Json
      }
      upsert_app_setting: {
        Args: {
          p_description?: string
          p_is_public?: boolean
          p_key: string
          p_value: Json
          p_value_type?: string
        }
        Returns: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          id: string
          is_public: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
          value_type: string
        }
        SetofOptions: {
          from: "*"
          to: "app_settings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_legal_page: {
        Args: {
          p_actor_id?: string
          p_content_html: string
          p_expected_updated_at?: string
          p_is_published: boolean
          p_slug: string
          p_title: string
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

