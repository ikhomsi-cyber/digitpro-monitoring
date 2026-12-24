export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      bankin_balance_sync: {
        Row: {user_id:string;gmail_account:string;mailbox_key:string;snapshot:Json;revision:number;lease_id:string|null;lease_until:string|null;updated_at:string};
        Insert: {user_id:string;gmail_account:string;mailbox_key:string;snapshot:Json;revision?:number;lease_id?:string|null;lease_until?:string|null;updated_at?:string};
        Update: Partial<Database["public"]["Tables"]["bankin_balance_sync"]["Insert"]>;
        Relationships: [];
      };
      grocery_orders: {
        Row: { id: string; user_id: string; merchant: string; order_ref: string; ordered_at: string; total_cents: number | null; items: Json; gmail_account: string; gmail_message_id: string; created_at: string; updated_at: string };
        Insert: { id?: string; user_id: string; merchant: string; order_ref: string; ordered_at: string; total_cents?: number | null; items: Json; gmail_account: string; gmail_message_id: string; created_at?: string; updated_at?: string };
        Update: Partial<Database["public"]["Tables"]["grocery_orders"]["Insert"]>;
        Relationships: [];
      };
      bankin_pilote_snapshots: {
        Row: { user_id: string; snapshot: Json; updated_at: string };
        Insert: { user_id: string; snapshot: Json; updated_at?: string };
        Update: { snapshot?: Json; updated_at?: string };
        Relationships: [];
      };
      expense_notes: {
        Row: {
          id: string;
          user_id: string;
          transaction_id: string;
          tag: "note_de_frais" | "repas_client";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          transaction_id: string;
          tag: "note_de_frais" | "repas_client";
        };
        Update: Partial<{
          transaction_id: string;
          tag: "note_de_frais" | "repas_client";
        }>;
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          date: string; // YYYY-MM-DD
          label: string;
          category: string;
          category_manual: boolean;
          amount: number;
          balance: number | null;
          company: string;
          bank_name: string | null;
          /** Périmètre : pro (SASU) vs personal (privé). */
          scope: "pro" | "personal";
          content_hash: string | null;
          import_session_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          date: string;
          label: string;
          category: string;
          category_manual?: boolean;
          amount: number;
          balance?: number | null;
          company?: string;
          bank_name?: string | null;
          scope?: "pro" | "personal";
          content_hash?: string | null;
          import_session_id?: string | null;
        };
        Update: Partial<{
          date: string;
          label: string;
          category: string;
          category_manual: boolean;
          amount: number;
          balance: number | null;
          company: string;
          bank_name: string | null;
          scope: "pro" | "personal";
          content_hash: string | null;
          import_session_id: string | null;
        }>;
        Relationships: [];
      };
      import_sessions: {
        Row: {
          id: string;
          user_id: string;
          source_filename: string | null;
          file_hash: string | null;
          format: string;
          row_count: number;
          inserted_count: number;
          skipped_duplicate_count: number;
          merged_count: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          source_filename?: string | null;
          file_hash?: string | null;
          format: string;
          row_count?: number;
          inserted_count?: number;
          skipped_duplicate_count?: number;
          merged_count?: number;
        };
        Update: Partial<{
          source_filename: string | null;
          file_hash: string | null;
          format: string;
          row_count: number;
          inserted_count: number;
          skipped_duplicate_count: number;
          merged_count: number;
        }>;
        Relationships: [];
      };
      hiway_invoices: {
        Row: {
          id: string;
          user_id: string;
          gmail_message_id: string;
          sent_date: string;
          due_date: string | null;
          subject: string;
          client: string | null;
          amount_ht_eur: number | null;
          amount_kind: string;
          billed_days: number | null;
          tjm_ht_eur: number | null;
          synced_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          gmail_message_id: string;
          sent_date: string;
          due_date?: string | null;
          subject: string;
          client?: string | null;
          amount_ht_eur?: number | null;
          amount_kind?: string;
          billed_days?: number | null;
          tjm_ht_eur?: number | null;
          synced_at?: string;
        };
        Update: Partial<{
          sent_date: string;
          due_date: string | null;
          subject: string;
          client: string | null;
          amount_ht_eur: number | null;
          amount_kind: string;
          billed_days: number | null;
          tjm_ht_eur: number | null;
          synced_at: string;
          updated_at: string;
        }>;
        Relationships: [];
      };
      salary_simulations: {
        Row: {
          id: string;
          user_id: string;
          salary_net: number;
          company_cost_estimate: number;
          cash_available_at_time: number;
          remaining_cash_estimate: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          salary_net: number;
          company_cost_estimate: number;
          cash_available_at_time: number;
          remaining_cash_estimate: number;
        };
        Update: Partial<{
          salary_net: number;
          company_cost_estimate: number;
          cash_available_at_time: number;
          remaining_cash_estimate: number;
        }>;
        Relationships: [];
      };
      monthly_metrics: {
        Row: {
          id: string;
          user_id: string;
          month: string; // YYYY-MM
          revenue: number;
          expenses: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          month: string;
          revenue: number;
          expenses: number;
        };
        Update: Partial<{
          revenue: number;
          expenses: number;
        }>;
        Relationships: [];
      };
      user_billable_settings: {
        Row: {
          user_id: string;
          tjm_ht: number;
          annual_revenue_target_ht: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id?: string;
          tjm_ht?: number;
          annual_revenue_target_ht?: number | null;
        };
        Update: Partial<{
          tjm_ht: number;
          annual_revenue_target_ht: number | null;
        }>;
        Relationships: [];
      };
      billable_work_days: {
        Row: {
          id: string;
          user_id: string;
          work_date: string;
          day_fraction: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          work_date: string;
          day_fraction?: number;
        };
        Update: Partial<{
          work_date: string;
          day_fraction: number;
        }>;
        Relationships: [];
      };
      billable_vacation_days: {
        Row: {
          id: string;
          user_id: string;
          vacation_date: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          vacation_date: string;
        };
        Update: Partial<{
          vacation_date: string;
        }>;
        Relationships: [];
      };
      billable_commute_days: {
        Row: { id: string; user_id: string; commute_date: string; created_at: string; };
        Insert: { id?: string; user_id?: string; commute_date: string; };
        Update: Partial<{ commute_date: string; }>;
        Relationships: [];
      };
      billable_mileage_adjustments: {
        Row: { id: string; user_id: string; month_date: string; extra_km: number; created_at: string; updated_at: string; };
        Insert: { id?: string; user_id?: string; month_date: string; extra_km: number; };
        Update: Partial<{ month_date: string; extra_km: number; }>;
        Relationships: [];
      };
      billable_rate_periods: {
        Row: {
          id: string;
          user_id: string;
          client_name: string;
          start_date: string;
          end_date: string | null;
          tjm_ht: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          client_name: string;
          start_date: string;
          end_date?: string | null;
          tjm_ht: number;
        };
        Update: Partial<{
          client_name: string;
          start_date: string;
          end_date: string | null;
          tjm_ht: number;
        }>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      replace_workday_selection: { Args: { p_days: Json; p_tjm_ht: number }; Returns: undefined };
      integration_job_acquire: { Args: { p_user_id: string; p_integration: string; p_lease: string }; Returns: boolean };
      integration_job_release: { Args: { p_user_id: string; p_integration: string; p_lease: string }; Returns: undefined };
      agent_authorize: { Args: { p_hash: string; p_request_id: string }; Returns: Json };
      agent_complete: { Args: { p_grant_id: string; p_request_id: string; p_outcome: string }; Returns: boolean };
      agent_grant_create: { Args: { p_user_id: string; p_name: string; p_hash: string }; Returns: string };
      agent_grant_revoke: { Args: { p_grant_id: string }; Returns: undefined };
      integration_secret_read: { Args: { p_user_id: string; p_integration: string }; Returns: Json };
      integration_secret_write: { Args: { p_user_id: string; p_integration: string; p_values: Json }; Returns: undefined };
      integration_secret_delete: { Args: { p_user_id: string; p_integration: string }; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
