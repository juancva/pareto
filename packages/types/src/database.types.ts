export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      app_invitations: {
        Row: {
          accepted_at: string | null;
          app_role: string;
          code_hash: string;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          revoked_at: string | null;
          can_be_used: boolean | null;
          is_open: boolean | null;
        };
        ComputedFields: "can_be_used" | "is_open";
        Insert: {
          accepted_at?: string | null;
          app_role: string;
          code_hash: string;
          created_at?: string;
          email: string;
          expires_at: string;
          id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
        };
        Update: {
          accepted_at?: string | null;
          app_role?: string;
          code_hash?: string;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "app_invitations_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      app_settings: {
        Row: {
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          description: string | null;
          id: string;
          is_public: boolean;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
          value_type: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          description?: string | null;
          id?: string;
          is_public?: boolean;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
          value_type?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          description?: string | null;
          id?: string;
          is_public?: boolean;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
          value_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "app_settings_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "app_settings_deleted_by_fkey";
            columns: ["deleted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "app_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          after_data: Json | null;
          before_data: Json | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string | null;
          id: string;
          ip_address: string | null;
          user_id: string | null;
          user_public_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          after_data?: Json | null;
          before_data?: Json | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string | null;
          id?: string;
          ip_address?: string | null;
          user_id?: string | null;
          user_public_id?: string | null;
        };
        Update: {
          action?: string;
          after_data?: Json | null;
          before_data?: Json | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string | null;
          id?: string;
          ip_address?: string | null;
          user_id?: string | null;
          user_public_id?: string | null;
        };
        Relationships: [];
      };
      email_events: {
        Row: {
          created_at: string;
          email_id: string;
          event_type: string;
          id: number;
          occurred_at: string;
          svix_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email_id: string;
          event_type: string;
          id?: never;
          occurred_at: string;
          svix_id: string;
        };
        Update: {
          created_at?: string;
          email_id?: string;
          event_type?: string;
          id?: never;
          occurred_at?: string;
          svix_id?: string;
        };
        Relationships: [];
      };
      email_logs: {
        Row: {
          created_at: string;
          id: number;
          provider_id: string | null;
          subject: string;
          template: string;
          to_email: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          provider_id?: string | null;
          subject: string;
          template: string;
          to_email: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: never;
          provider_id?: string | null;
          subject?: string;
          template?: string;
          to_email?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_logs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      email_template_versions: {
        Row: {
          body: Json | null;
          button_label: string | null;
          button_url: string | null;
          id: string;
          name: string;
          published_at: string;
          published_by: string | null;
          subject: string | null;
          template_key: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          body?: Json | null;
          button_label?: string | null;
          button_url?: string | null;
          id?: string;
          name: string;
          published_at?: string;
          published_by?: string | null;
          subject?: string | null;
          template_key: string;
          version: number;
        };
        Update: {
          body?: Json | null;
          button_label?: string | null;
          button_url?: string | null;
          id?: string;
          name?: string;
          published_at?: string;
          published_by?: string | null;
          subject?: string | null;
          template_key?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "email_template_versions_published_by_fkey";
            columns: ["published_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_page_versions: {
        Row: {
          content_html: string;
          id: string;
          published_at: string;
          published_by: string | null;
          slug: string;
          title: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          content_html: string;
          id?: string;
          published_at?: string;
          published_by?: string | null;
          slug: string;
          title: string;
          version: number;
        };
        Update: {
          content_html?: string;
          id?: string;
          published_at?: string;
          published_by?: string | null;
          slug?: string;
          title?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "legal_page_versions_published_by_fkey";
            columns: ["published_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_pages: {
        Row: {
          content_html: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          id: string;
          is_published: boolean;
          slug: string;
          title: string;
          updated_at: string;
          updated_by: string | null;
          version: number | null;
        };
        ComputedFields: never;
        Insert: {
          content_html?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          id?: string;
          is_published?: boolean;
          slug: string;
          title: string;
          updated_at?: string;
          updated_by?: string | null;
          version?: number | null;
        };
        Update: {
          content_html?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          id?: string;
          is_published?: boolean;
          slug?: string;
          title?: string;
          updated_at?: string;
          updated_by?: string | null;
          version?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "legal_pages_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "legal_pages_deleted_by_fkey";
            columns: ["deleted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "legal_pages_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_invitations: {
        Row: {
          accepted_at: string | null;
          code_hash: string;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          org_role: string;
          organization_id: string;
          revoked_at: string | null;
          can_be_used: boolean | null;
          is_open: boolean | null;
        };
        ComputedFields: "can_be_used" | "is_open";
        Insert: {
          accepted_at?: string | null;
          code_hash: string;
          created_at?: string;
          email: string;
          expires_at: string;
          id?: string;
          invited_by?: string | null;
          org_role: string;
          organization_id: string;
          revoked_at?: string | null;
        };
        Update: {
          accepted_at?: string | null;
          code_hash?: string;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          org_role?: string;
          organization_id?: string;
          revoked_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "organization_invitations_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_invitations_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_members: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          id: string;
          org_role: string;
          organization_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          id?: string;
          org_role: string;
          organization_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          id?: string;
          org_role?: string;
          organization_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_deleted_by_fkey";
            columns: ["deleted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          id: string;
          name: string;
          public_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          id?: string;
          name: string;
          public_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          id?: string;
          name?: string;
          public_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "organizations_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organizations_deleted_by_fkey";
            columns: ["deleted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organizations_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          app_role: string;
          avatar_url: string | null;
          created_at: string;
          created_by: string | null;
          deactivated_at: string | null;
          deactivated_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          email: string;
          first_name: string | null;
          id: string;
          is_active: boolean;
          last_name: string | null;
          public_id: string;
          theme_preference: string;
          updated_at: string;
          updated_by: string | null;
          welcomed_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          app_role?: string;
          avatar_url?: string | null;
          created_at?: string;
          created_by?: string | null;
          deactivated_at?: string | null;
          deactivated_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          email: string;
          first_name?: string | null;
          id: string;
          is_active?: boolean;
          last_name?: string | null;
          public_id?: string;
          theme_preference?: string;
          updated_at?: string;
          updated_by?: string | null;
          welcomed_at?: string | null;
        };
        Update: {
          app_role?: string;
          avatar_url?: string | null;
          created_at?: string;
          created_by?: string | null;
          deactivated_at?: string | null;
          deactivated_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          email?: string;
          first_name?: string | null;
          id?: string;
          is_active?: boolean;
          last_name?: string | null;
          public_id?: string;
          theme_preference?: string;
          updated_at?: string;
          updated_by?: string | null;
          welcomed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_deactivated_by_fkey";
            columns: ["deactivated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_deleted_by_fkey";
            columns: ["deleted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      sign_up_codes: {
        Row: {
          address_hash: string;
          code: string;
          created_at: string;
          failed_attempts: number;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          address_hash: string;
          code: string;
          created_at?: string;
          failed_attempts?: number;
          token_hash: string;
        };
        Update: {
          address_hash?: string;
          code?: string;
          created_at?: string;
          failed_attempts?: number;
          token_hash?: string;
        };
        Relationships: [];
      };
      system_logs: {
        Row: {
          context: NonNullable<Json>;
          created_at: string;
          id: number;
          level: string;
          message: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          context?: NonNullable<Json>;
          created_at?: string;
          id?: never;
          level: string;
          message: string;
          source: string;
        };
        Update: {
          context?: NonNullable<Json>;
          created_at?: string;
          id?: never;
          level?: string;
          message?: string;
          source?: string;
        };
        Relationships: [];
      };
      user_activity: {
        Row: {
          last_active_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          last_active_at?: string;
          user_id: string;
        };
        Update: {
          last_active_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_activity_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_consents: {
        Row: {
          created_at: string;
          id: string;
          ip_address: unknown;
          slug: string;
          user_agent: string | null;
          user_id: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          ip_address?: unknown;
          slug: string;
          user_agent?: string | null;
          user_id?: string | null;
          version: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          ip_address?: unknown;
          slug?: string;
          user_agent?: string | null;
          user_id?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "user_consents_slug_version_fkey";
            columns: ["slug", "version"];
            isOneToOne: false;
            referencedRelation: "legal_page_versions";
            referencedColumns: ["slug", "version"];
          },
          {
            foreignKeyName: "user_consents_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_files: {
        Row: {
          bucket: string;
          confirmed_at: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          file_name: string;
          file_size: number;
          id: string;
          mime_type: string;
          storage_path: string;
          updated_at: string;
          updated_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          bucket?: string;
          confirmed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          file_name: string;
          file_size: number;
          id?: string;
          mime_type: string;
          storage_path: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id: string;
        };
        Update: {
          bucket?: string;
          confirmed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          file_name?: string;
          file_size?: number;
          id?: string;
          mime_type?: string;
          storage_path?: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_files_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_files_deleted_by_fkey";
            columns: ["deleted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_files_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_files_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      active_admin_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      admin_update_user_profile: {
        Args: {
          p_avatar_url?: string;
          p_clear_avatar?: boolean;
          p_expected_updated_at: string;
          p_first_name?: string;
          p_last_name?: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      answer_my_app_invitation: { Args: { p_accept: boolean; p_code: string }; Returns: undefined };
      answer_my_invitation: { Args: { p_accept: boolean; p_code: string }; Returns: string };
      app_roles: { Args: Record<PropertyKey, never>; Returns: string[] };
      assert_app_invitation_limits: { Args: { p_email: string }; Returns: undefined };
      assert_internal_role: { Args: { p_allow_direct?: boolean }; Returns: undefined };
      assert_profile_fields: {
        Args: {
          p_avatar_url: string;
          p_first_name: string;
          p_last_name: string;
          p_user_id: string;
        };
        Returns: undefined;
      };
      can_be_used:
        | {
            Args: {
              p_invitation: Omit<
                Database["public"]["Tables"]["app_invitations"]["Row"],
                Database["public"]["Tables"]["app_invitations"]["ComputedFields"]
              >;
            };
            Returns: {
              error: true;
            } & "Could not choose the best candidate function between: public.can_be_used(p_invitation => app_invitations), public.can_be_used(p_invitation => organization_invitations). Try renaming the parameters or the function itself in the database so function overloading can be resolved";
          }
        | {
            Args: {
              p_invitation: Omit<
                Database["public"]["Tables"]["organization_invitations"]["Row"],
                Database["public"]["Tables"]["organization_invitations"]["ComputedFields"]
              >;
            };
            Returns: {
              error: true;
            } & "Could not choose the best candidate function between: public.can_be_used(p_invitation => app_invitations), public.can_be_used(p_invitation => organization_invitations). Try renaming the parameters or the function itself in the database so function overloading can be resolved";
          };
      check_user_consent: { Args: { p_slug: string; p_version: number }; Returns: boolean };
      cleanup_orphan_user_files: {
        Args: Record<PropertyKey, never>;
        Returns: {
          deleted_count: number;
        }[];
      };
      close_supabase_login_sessions: {
        Args: { p_expected_subject: string; p_user_id: string };
        Returns: undefined;
      };
      confirm_user_file: { Args: { p_file_id: string }; Returns: Json };
      create_sign_up_code: { Args: { p_email: string; p_token_hash: string }; Returns: string };
      create_user_file: {
        Args: {
          p_file_name: string;
          p_file_size: number;
          p_mime_type: string;
          p_storage_path: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      custom_access_token_hook: { Args: { event: Json }; Returns: Json };
      deactivate_user: { Args: { p_user_id: string }; Returns: Json };
      export_admin_users: {
        Args: { p_role?: string; p_search?: string; p_status?: string };
        Returns: Json;
      };
      find_matching_users: {
        Args: { p_role: string; p_search: string; p_status: string };
        Returns: {
          user_id: string;
        }[];
      };
      find_my_organization: { Args: { p_public_id: string }; Returns: Json };
      get_admin_audit_logs: {
        Args: {
          p_action?: string;
          p_cursor?: string;
          p_date_from?: string;
          p_date_to?: string;
          p_entity_type?: string;
          p_page_size?: number;
          p_search?: string;
        };
        Returns: Json;
      };
      get_admin_users: {
        Args: {
          p_page?: number;
          p_page_size?: number;
          p_role?: string;
          p_search?: string;
          p_sort_by?: string;
          p_sort_dir?: string;
          p_status?: string;
        };
        Returns: Json;
      };
      get_all_legal_pages: { Args: Record<PropertyKey, never>; Returns: Json };
      get_app_invitations: {
        Args: { p_page?: number; p_page_size?: number; p_search?: string };
        Returns: Json;
      };
      get_app_settings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          description: string;
          key: string;
          updated_at: string;
          value: Json;
        }[];
      };
      get_email_template_history: {
        Args: { p_cursor?: string; p_page_size?: number; p_template_key: string };
        Returns: Json;
      };
      get_email_template_version: {
        Args: { p_template_key: string; p_version: number };
        Returns: Json;
      };
      get_email_templates: { Args: Record<PropertyKey, never>; Returns: Json };
      get_leftover_uploads: {
        Args: Record<PropertyKey, never>;
        Returns: {
          bucket: string;
          storage_path: string;
        }[];
      };
      get_legal_page: { Args: { p_slug: string }; Returns: Json };
      get_my_actor_id: { Args: Record<PropertyKey, never>; Returns: string };
      get_my_invitation: { Args: { p_code: string }; Returns: Json };
      get_my_organizations: { Args: Record<PropertyKey, never>; Returns: Json };
      get_my_profile: { Args: Record<PropertyKey, never>; Returns: Json };
      get_notification_flag: { Args: { p_key: string }; Returns: boolean };
      get_organization_invitations: { Args: { p_org_id: string }; Returns: Json };
      get_organization_members: {
        Args: { p_org_id: string; p_page?: number; p_page_size?: number; p_search?: string };
        Returns: Json;
      };
      get_public_app_settings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          key: string;
          value: Json;
        }[];
      };
      get_supabase_login_subject: { Args: { p_user_id: string }; Returns: string };
      has_account: { Args: { p_email: string }; Returns: boolean };
      has_other_active_owner: { Args: { p_org_id: string; p_user_id: string }; Returns: boolean };
      has_visible_text: { Args: { p_html: string }; Returns: boolean };
      has_welcome_email: { Args: { p_user_id: string }; Returns: boolean };
      immutable_unaccent: { Args: { "": string }; Returns: string };
      invite_to_app: { Args: { p_app_role: string; p_email: string }; Returns: Json };
      invite_to_organization: {
        Args: { p_email: string; p_org_id: string; p_org_role: string };
        Returns: Json;
      };
      is_active_admin: { Args: { p_user_id: string }; Returns: boolean };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_app_invitation: { Args: { p_code: string }; Returns: boolean };
      is_awaiting_first_password: { Args: { p_subject: string }; Returns: boolean };
      is_last_active_admin: { Args: { p_user_id: string }; Returns: boolean };
      is_open:
        | {
            Args: {
              p_invitation: Omit<
                Database["public"]["Tables"]["app_invitations"]["Row"],
                Database["public"]["Tables"]["app_invitations"]["ComputedFields"]
              >;
            };
            Returns: {
              error: true;
            } & "Could not choose the best candidate function between: public.is_open(p_invitation => app_invitations), public.is_open(p_invitation => organization_invitations). Try renaming the parameters or the function itself in the database so function overloading can be resolved";
          }
        | {
            Args: {
              p_invitation: Omit<
                Database["public"]["Tables"]["organization_invitations"]["Row"],
                Database["public"]["Tables"]["organization_invitations"]["ComputedFields"]
              >;
            };
            Returns: {
              error: true;
            } & "Could not choose the best candidate function between: public.is_open(p_invitation => app_invitations), public.is_open(p_invitation => organization_invitations). Try renaming the parameters or the function itself in the database so function overloading can be resolved";
          };
      is_org_admin: { Args: { p_org_id: string }; Returns: boolean };
      issue_app_invitation: {
        Args: { p_app_role: string; p_email: string; p_inviter_id: string };
        Returns: Json;
      };
      lock_app_invitations_as_admin: { Args: Record<PropertyKey, never>; Returns: string };
      lock_organization_as_manager: { Args: { p_org_id: string }; Returns: string };
      lock_organization_as_member: { Args: { p_org_id: string }; Returns: string };
      lock_organizations_of: { Args: { p_user_id: string }; Returns: undefined };
      log_audit_event: {
        Args: {
          p_action: string;
          p_after_data?: Json;
          p_before_data?: Json;
          p_entity_id?: string;
          p_entity_type?: string;
          p_ip_address?: string;
          p_user_id: string;
        };
        Returns: undefined;
      };
      log_email: {
        Args: {
          p_provider_id?: string;
          p_subject: string;
          p_template: string;
          p_to_email: string;
          p_user_id?: string;
        };
        Returns: undefined;
      };
      log_event: {
        Args: { p_context?: Json; p_level: string; p_message: string; p_source: string };
        Returns: undefined;
      };
      my_memberships: {
        Args: Record<PropertyKey, never>;
        Returns: {
          org_role: string;
          organization_id: string;
        }[];
      };
      my_open_app_invitation: {
        Args: { p_code: string };
        Returns: {
          accepted_at: string | null;
          app_role: string;
          code_hash: string;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          revoked_at: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "app_invitations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      my_open_invitation: {
        Args: { p_code: string };
        Returns: {
          accepted_at: string | null;
          code_hash: string;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          org_role: string;
          organization_id: string;
          revoked_at: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "organization_invitations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      new_public_id: { Args: { p_type: string }; Returns: string };
      offset_page: {
        Args: { p_page: number; p_page_size: number; p_total: number };
        Returns: {
          page_size: number;
          reply: Json;
          row_offset: number;
        }[];
      };
      only_unlinks_deleted_users: {
        Args: { p_columns: string[]; p_new: Json; p_old: Json };
        Returns: boolean;
      };
      open_my_organization: { Args: { p_last_visited?: string }; Returns: string };
      org_roles_managed_by: { Args: { p_org_role: string }; Returns: string[] };
      person_search_text: {
        Args: { p_email: string; p_first_name: string; p_last_name: string };
        Returns: string;
      };
      purge_app_invitations: { Args: Record<PropertyKey, never>; Returns: number };
      purge_email_events: { Args: Record<PropertyKey, never>; Returns: number };
      purge_email_logs: { Args: Record<PropertyKey, never>; Returns: number };
      purge_organization_invitations: { Args: Record<PropertyKey, never>; Returns: number };
      purge_system_logs: { Args: Record<PropertyKey, never>; Returns: number };
      reactivate_user: { Args: { p_user_id: string }; Returns: Json };
      record_consent: {
        Args: {
          p_ip_address?: unknown;
          p_slug: string;
          p_user_agent?: string;
          p_user_id: string;
          p_version: number;
        };
        Returns: undefined;
      };
      record_email_event: {
        Args: {
          p_email_id: string;
          p_event_type: string;
          p_occurred_at: string;
          p_svix_id: string;
        };
        Returns: boolean;
      };
      redeem_sign_up_code: {
        Args: { p_code: string; p_email: string };
        Returns: {
          status: string;
          token_hash: string;
        }[];
      };
      remove_organization_member: { Args: { p_org_id: string; p_user_id: string }; Returns: Json };
      require_active_user: { Args: Record<PropertyKey, never>; Returns: string };
      require_admin: { Args: Record<PropertyKey, never>; Returns: string };
      resend_app_invitation: { Args: { p_app_role: string; p_email: string }; Returns: Json };
      revoke_organization_invitation: {
        Args: { p_invitation_id: string; p_org_id: string };
        Returns: undefined;
      };
      save_email_template_version: {
        Args: {
          p_actor_id: string;
          p_content: Json;
          p_expected_version: number;
          p_name: string;
          p_template_key: string;
        };
        Returns: Json;
      };
      search_pattern: { Args: { p_search: string }; Returns: string };
      soft_delete_user_file: { Args: { p_file_id: string }; Returns: Json };
      touch_user_activity: { Args: Record<PropertyKey, never>; Returns: undefined };
      update_app_setting: {
        Args: { p_expected_updated_at: string; p_key: string; p_value: Json };
        Returns: {
          description: string;
          key: string;
          updated_at: string;
          value: Json;
        }[];
      };
      update_member_role: {
        Args: { p_expected_role: string; p_new_role: string; p_org_id: string; p_user_id: string };
        Returns: Json;
      };
      update_my_profile: {
        Args: {
          p_avatar_url?: string;
          p_clear_avatar_url?: boolean;
          p_expected_updated_at: string;
          p_first_name?: string;
          p_last_name?: string;
          p_theme_preference?: string;
        };
        Returns: Json;
      };
      update_organization_name: {
        Args: { p_expected_updated_at: string; p_name: string; p_org_id: string };
        Returns: Json;
      };
      update_user_app_role: {
        Args: { p_expected_updated_at: string; p_new_role: string; p_user_id: string };
        Returns: Json;
      };
      upsert_legal_page: {
        Args: {
          p_actor_id?: string;
          p_content_html: string;
          p_expected_updated_at?: string;
          p_is_published: boolean;
          p_slug: string;
          p_title: string;
        };
        Returns: Json;
      };
      who_hears_about_app_invitations: {
        Args: { p_changed: Database["public"]["Tables"]["app_invitations"]["Row"][] };
        Returns: {
          is_public: boolean;
          person_id: string;
        }[];
      };
      who_hears_about_app_settings: {
        Args: { p_changed: Database["public"]["Tables"]["app_settings"]["Row"][] };
        Returns: {
          is_public: boolean;
          person_id: string;
        }[];
      };
      who_hears_about_audit_logs: {
        Args: { p_changed: Database["public"]["Tables"]["audit_logs"]["Row"][] };
        Returns: {
          is_public: boolean;
          person_id: string;
        }[];
      };
      who_hears_about_email_template_versions: {
        Args: { p_changed: Database["public"]["Tables"]["email_template_versions"]["Row"][] };
        Returns: {
          is_public: boolean;
          person_id: string;
        }[];
      };
      who_hears_about_legal_pages: {
        Args: { p_changed: Database["public"]["Tables"]["legal_pages"]["Row"][] };
        Returns: {
          is_public: boolean;
          person_id: string;
        }[];
      };
      who_hears_about_organization_invitations: {
        Args: { p_changed: Database["public"]["Tables"]["organization_invitations"]["Row"][] };
        Returns: {
          is_public: boolean;
          person_id: string;
        }[];
      };
      who_hears_about_organization_members: {
        Args: { p_changed: Database["public"]["Tables"]["organization_members"]["Row"][] };
        Returns: {
          is_public: boolean;
          person_id: string;
        }[];
      };
      who_hears_about_organizations: {
        Args: { p_changed: Database["public"]["Tables"]["organizations"]["Row"][] };
        Returns: {
          is_public: boolean;
          person_id: string;
        }[];
      };
      who_hears_about_profiles: {
        Args: { p_changed: Database["public"]["Tables"]["profiles"]["Row"][] };
        Returns: {
          is_public: boolean;
          person_id: string;
        }[];
      };
      withdraw_app_invitation: { Args: { p_invitation_id: string }; Returns: undefined };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
