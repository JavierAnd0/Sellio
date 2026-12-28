/**
 * Types generados por Supabase CLI.
 * Regenerar con: `pnpm db:types`
 *
 * Este archivo es un placeholder inicial. Después del primer deploy
 * a Supabase, correr `pnpm db:types` para sobrescribir con los types reales.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type OrgRole = 'owner' | 'admin' | 'cashier';
export type OrgPlan = 'free' | 'basic' | 'elite' | 'enterprise';
export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'canceled'
  | 'incomplete';
export type PaymentProvider = 'wompi' | 'stripe' | 'apple';
export type PointTxType = 'earn' | 'redeem' | 'adjust' | 'expire';
export type PointTxSource = 'checkin' | 'manual' | 'referral' | 'admin' | 'import';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          phone: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          phone?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          phone?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      organizations: {
        Row: {
          id: string;
          slug: string;
          name: string;
          logo_url: string | null;
          primary_color: string;
          country: string;
          timezone: string;
          plan: OrgPlan;
          trial_ends_at: string | null;
          onboarding_completed_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          name: string;
          logo_url?: string | null;
          primary_color?: string;
          country?: string;
          timezone?: string;
          plan?: OrgPlan;
          trial_ends_at?: string | null;
          onboarding_completed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          logo_url?: string | null;
          primary_color?: string;
          country?: string;
          timezone?: string;
          plan?: OrgPlan;
          trial_ends_at?: string | null;
          onboarding_completed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      wallet_registrations: {
        Row: {
          id: string;
          membership_slug: string;
          platform: 'apple' | 'google';
          device_library_id: string | null;
          pass_type_identifier: string | null;
          push_token: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          membership_slug: string;
          platform: 'apple' | 'google';
          device_library_id?: string | null;
          pass_type_identifier?: string | null;
          push_token?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          membership_slug?: string;
          platform?: 'apple' | 'google';
          device_library_id?: string | null;
          pass_type_identifier?: string | null;
          push_token?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      nps_responses: {
        Row: {
          id: string;
          org_id: string;
          score: number;
          comment: string | null;
          responded_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          score: number;
          comment?: string | null;
          responded_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          score?: number;
          comment?: string | null;
          responded_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'nps_responses_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      organization_members: {
        Row: {
          org_id: string;
          user_id: string;
          role: OrgRole;
          invited_by: string | null;
          created_at: string;
        };
        Insert: {
          org_id: string;
          user_id: string;
          role?: OrgRole;
          invited_by?: string | null;
          created_at?: string;
        };
        Update: {
          org_id?: string;
          user_id?: string;
          role?: OrgRole;
          invited_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'organization_members_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'organization_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      cards: {
        Row: {
          id: string;
          org_id: string;
          name: string;
          description: string | null;
          points_per_checkin: number;
          points_for_reward: number;
          reward_description: string;
          reward_tiers: Json;
          max_members: number | null;
          design: Json;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          name: string;
          description?: string | null;
          points_per_checkin?: number;
          points_for_reward: number;
          reward_description: string;
          reward_tiers?: Json;
          max_members?: number | null;
          design?: Json;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          name?: string;
          description?: string | null;
          points_per_checkin?: number;
          points_for_reward?: number;
          reward_description?: string;
          reward_tiers?: Json;
          max_members?: number | null;
          design?: Json;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'cards_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      customers: {
        Row: {
          id: string;
          org_id: string;
          phone: string;
          name: string | null;
          email: string | null;
          created_at: string;
          updated_at: string;
          /** Cliente borrado con historial: anónimo y fuera de todo conteo. */
          deleted_at: string | null;
          /** Cuándo autorizó el tratamiento de sus datos en este negocio (Ley 1581). */
          data_consent_at: string | null;
          /** Versión del texto de autorización que aceptó. */
          data_consent_version: string | null;
        };
        Insert: {
          id?: string;
          org_id: string;
          phone: string;
          name?: string | null;
          email?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          data_consent_at?: string | null;
          data_consent_version?: string | null;
        };
        Update: {
          id?: string;
          org_id?: string;
          phone?: string;
          name?: string | null;
          email?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          data_consent_at?: string | null;
          data_consent_version?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'customers_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      memberships: {
        Row: {
          id: string;
          card_id: string;
          customer_id: string;
          slug: string;
          points: number;
          member_number: number;
          joined_at: string;
          last_activity_at: string | null;
        };
        Insert: {
          id?: string;
          card_id: string;
          customer_id: string;
          slug?: string;
          points?: number;
          member_number?: number;
          joined_at?: string;
          last_activity_at?: string | null;
        };
        Update: {
          id?: string;
          card_id?: string;
          customer_id?: string;
          slug?: string;
          points?: number;
          member_number?: number;
          joined_at?: string;
          last_activity_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'memberships_card_id_fkey';
            columns: ['card_id'];
            isOneToOne: false;
            referencedRelation: 'cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'memberships_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
        ];
      };
      point_transactions: {
        Row: {
          id: string;
          membership_id: string;
          type: PointTxType;
          points: number;
          source: PointTxSource;
          idempotency_key: string | null;
          metadata: Json;
          created_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          membership_id: string;
          type: PointTxType;
          points: number;
          source: PointTxSource;
          idempotency_key?: string | null;
          metadata?: Json;
          created_at?: string;
          created_by?: string | null;
        };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'point_transactions_membership_id_fkey';
            columns: ['membership_id'];
            isOneToOne: false;
            referencedRelation: 'memberships';
            referencedColumns: ['id'];
          },
        ];
      };
      redemptions: {
        Row: {
          id: string;
          membership_id: string;
          point_tx_id: string;
          points_used: number;
          reward_snapshot: Json;
          redeemed_at: string;
          redeemed_by: string | null;
        };
        Insert: {
          id?: string;
          membership_id: string;
          point_tx_id: string;
          points_used: number;
          reward_snapshot: Json;
          redeemed_at?: string;
          redeemed_by?: string | null;
        };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'redemptions_membership_id_fkey';
            columns: ['membership_id'];
            isOneToOne: false;
            referencedRelation: 'memberships';
            referencedColumns: ['id'];
          },
        ];
      };
      subscriptions: {
        Row: {
          id: string;
          org_id: string;
          plan: OrgPlan;
          status: SubscriptionStatus;
          provider: PaymentProvider;
          provider_subscription_id: string | null;
          provider_latest_transaction_id: string | null;
          provider_customer_id: string | null;
          current_period_start: string | null;
          current_period_end: string | null;
          cancel_at_period_end: boolean;
          trial_ends_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          plan: OrgPlan;
          status: SubscriptionStatus;
          provider: PaymentProvider;
          provider_subscription_id?: string | null;
          provider_latest_transaction_id?: string | null;
          provider_customer_id?: string | null;
          current_period_start?: string | null;
          current_period_end?: string | null;
          cancel_at_period_end?: boolean;
          trial_ends_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          plan?: OrgPlan;
          status?: SubscriptionStatus;
          provider?: PaymentProvider;
          provider_subscription_id?: string | null;
          provider_latest_transaction_id?: string | null;
          provider_customer_id?: string | null;
          current_period_start?: string | null;
          current_period_end?: string | null;
          cancel_at_period_end?: boolean;
          trial_ends_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: true;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      feature_flags: {
        Row: {
          key: string;
          description: string | null;
          enabled_globally: boolean;
          enabled_for_orgs: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          key: string;
          description?: string | null;
          enabled_globally?: boolean;
          enabled_for_orgs?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          key?: string;
          description?: string | null;
          enabled_globally?: boolean;
          enabled_for_orgs?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      invoices: {
        Row: {
          id: string;
          org_id: string;
          subscription_id: string | null;
          amount_cents: number;
          currency: string;
          status: string;
          provider: PaymentProvider;
          provider_invoice_id: string | null;
          paid_at: string | null;
          period_start: string | null;
          period_end: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          subscription_id?: string | null;
          amount_cents: number;
          currency?: string;
          status: string;
          provider: PaymentProvider;
          provider_invoice_id?: string | null;
          paid_at?: string | null;
          period_start?: string | null;
          period_end?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          subscription_id?: string | null;
          amount_cents?: number;
          currency?: string;
          status?: string;
          provider?: PaymentProvider;
          provider_invoice_id?: string | null;
          paid_at?: string | null;
          period_start?: string | null;
          period_end?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invoices_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoices_subscription_id_fkey';
            columns: ['subscription_id'];
            isOneToOne: false;
            referencedRelation: 'subscriptions';
            referencedColumns: ['id'];
          }
        ];
      };
      webhook_events: {
        Row: {
          id: string;
          provider: PaymentProvider;
          event_id: string;
          event_type: string;
          payload: Json;
          processed_at: string | null;
          error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          provider: PaymentProvider;
          event_id: string;
          event_type: string;
          payload: Json;
          processed_at?: string | null;
          error?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          provider?: PaymentProvider;
          event_id?: string;
          event_type?: string;
          payload?: Json;
          processed_at?: string | null;
          error?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          id: string;
          org_id: string;
          email: string;
          role: OrgRole;
          token: string;
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          email: string;
          role?: OrgRole;
          token: string;
          expires_at: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          email?: string;
          role?: OrgRole;
          token?: string;
          expires_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invitations_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      campaigns: {
        Row: {
          id: string;
          org_id: string;
          card_id: string | null;
          title: string;
          message: string;
          status: string;
          sent_at: string | null;
          created_at: string;
          wallet_devices: number;
          wallet_google: number;
          wallet_delivery: 'pending' | 'ok' | 'failed' | 'skipped';
        };
        Insert: {
          id?: string;
          org_id: string;
          card_id?: string | null;
          title: string;
          message: string;
          status?: string;
          sent_at?: string | null;
          created_at?: string;
          wallet_devices?: number;
          wallet_google?: number;
          wallet_delivery?: 'pending' | 'ok' | 'failed' | 'skipped';
        };
        Update: {
          id?: string;
          org_id?: string;
          card_id?: string | null;
          title?: string;
          message?: string;
          status?: string;
          sent_at?: string | null;
          created_at?: string;
          wallet_devices?: number;
          wallet_google?: number;
          wallet_delivery?: 'pending' | 'ok' | 'failed' | 'skipped';
        };
        Relationships: [
          {
            foreignKeyName: 'campaigns_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'campaigns_card_id_fkey';
            columns: ['card_id'];
            isOneToOne: false;
            referencedRelation: 'cards';
            referencedColumns: ['id'];
          },
        ];
      };
      referrals: {
        Row: {
          id: string;
          membership_id: string;
          referred_phone: string;
          status: string;
          points_rewarded: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          membership_id: string;
          referred_phone: string;
          status?: string;
          points_rewarded?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          membership_id?: string;
          referred_phone?: string;
          status?: string;
          points_rewarded?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'referrals_membership_id_fkey';
            columns: ['membership_id'];
            isOneToOne: false;
            referencedRelation: 'memberships';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      /** Única vía para crear clientes (solo service_role). Ver migración 20261204000010. */
      enroll_customer: {
        Args: {
          p_org_id: string;
          p_phone: string;
          p_name: string | null;
          p_max_customers: number | null;
          p_org_throttle_max?: number | null;
          p_org_throttle_seconds?: number | null;
          p_ip_key?: string | null;
          p_ip_throttle_max?: number | null;
          p_ip_throttle_seconds?: number | null;
          p_card_id?: string | null;
          p_allow_create?: boolean | null;
          /** Versión del texto de autorización de datos aceptado; null = sin autorización. */
          p_consent_version?: string | null;
        };
        Returns: {
          customer_id: string | null;
          customer_name: string | null;
          status: 'existing' | 'created' | 'cap' | 'throttled' | 'verify';
          membership_id: string | null;
          membership_slug: string | null;
          membership_points: number | null;
        }[];
      };
      /** Totales por tarjeta en una consulta. Ver migración 20261206000001. */
      card_stats: {
        Args: { p_card_ids: string[] };
        Returns: { card_id: string; members: number; total_points: number; total_scans: number }[];
      };
      delete_customer: {
        Args: { p_customer_id: string };
        Returns: 'deleted' | 'anonymized';
      };
      normalize_phone: {
        Args: { p: string };
        Returns: string;
      };
      delete_organization_for_account: {
        Args: { p_org_id: string };
        Returns: undefined;
      };
      get_cohort_retention: {
        Args: {
          p_org_id: string;
        };
        Returns: {
          cohort_month: string;
          new_users: number;
          m1_retention: number;
          m2_retention: number;
          m3_retention: number;
        }[];
      };
      get_home_stats: {
        Args: { p_card_ids: string[]; p_today: string; p_tz?: string };
        Returns: {
          visits_today: number;
          points_7d: number;
          returning_30d: number;
          has_points: boolean;
        }[];
      };
      get_m3_kpis: {
        Args: Record<string, never>;
        Returns: {
          total_orgs: number;
          paying_orgs: number;
          elite_orgs: number;
          mrr_cop: number;
          churn_rate_30d: number;
          nps_score: number | null;
          nps_count: number;
          avg_onboarding_mins: number | null;
        }[];
      };
    };
    Enums: {
      org_role: OrgRole;
      org_plan: OrgPlan;
      subscription_status: SubscriptionStatus;
      payment_provider: PaymentProvider;
      point_tx_type: PointTxType;
      point_tx_source: PointTxSource;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

// Helpers de tipos
export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];
export type InsertTables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert'];
export type UpdateTables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update'];
