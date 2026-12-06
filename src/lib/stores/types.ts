import type { Database } from "@/lib/database.types";

/** Linhas das tabelas da Fase 1, com tipagem gerada pelo Supabase. */
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type NewProfile = Database["public"]["Tables"]["profiles"]["Insert"];

export type Store = Database["public"]["Tables"]["stores"]["Row"];
export type NewStore = Database["public"]["Tables"]["stores"]["Insert"];

/**
 * Campos do formulário de loja — usados no onboarding e nas definições.
 * `slug` só entra no onboarding: nas definições a imutabilidade é decisão
 * de produto da Fase 1 (o endereço vira subdomínio público).
 */
export const STORE_FORM_FIELDS = [
  "name",
  "slug",
  "whatsapp_number",
  "phone_country_code",
  "country",
  "language",
  "currency",
  "description",
  "timezone",
  "primary_color",
  "logo_url",
  "favicon_url",
  "banner_url",
  "opening_hours",
  "instagram_url",
  "facebook_url",
  // 3.º estado de publicação (elegível ao marketplace /stores/*) — valor
  // STRING no form como todos os demais ("true"/"false"); o payload
  // converte para boolean. Default "true" no `emptyStoreFormValues` =
  // checkbox marcado por padrão na criação (publicação explícita ao
  // criar); nas definições o valor REAL da loja é passado em
  // `initialValues` (opt-out sincronizado com o banco).
  "marketplace_enabled",
] as const;

export type StoreFormField = (typeof STORE_FORM_FIELDS)[number];

/** Todos os campos são strings no formulário; o domínio converte. */
export type StoreFormValues = Record<StoreFormField, string>;

export type StoreFormState = {
  error: string | null;
  notice: string | null;
  fieldErrors: Partial<Record<StoreFormField, string>>;
  values: StoreFormValues;
};

/** Item de FAQ da loja — linha do editor do painel e da vitrine. */
export type PublicFaqItem = Database["public"]["Tables"]["store_faq_items"]["Row"];

/** Estado do formulário de políticas da loja (terms / privacy_policy). */
export type PoliciesFormState = {
  error: string | null;
  notice: string | null;
  fieldErrors: Partial<Record<"terms" | "privacy_policy", string>>;
  values: { terms: string; privacy_policy: string };
};

/** Estado por-item do editor de FAQ (pergunta/resposta repetíveis). */
export type FaqItemFormState = {
  error: string | null;
  notice: string | null;
  fieldErrors: Partial<Record<"question" | "answer", string>>;
};

export function emptyStoreFormValues(): StoreFormValues {
  return {
    name: "",
    slug: "",
    whatsapp_number: "",
    phone_country_code: "",
    country: "",
    language: "",
    currency: "",
    description: "",
    timezone: "",
    primary_color: "",
    logo_url: "",
    favicon_url: "",
    banner_url: "",
    opening_hours: "",
    instagram_url: "",
    facebook_url: "",
    marketplace_enabled: "true",
  };
}

/**
 * Campos SEGUROS para a vitrine pública (cliente ANON).
 * `owner_id` NUNCA faz parte desta lista: o UUID do lojista não é público.
 */
export type PublicStore = Pick<
  Store,
  | "id"
  | "name"
  | "slug"
  | "description"
  | "logo_url"
  | "banner_url"
  | "whatsapp_number"
  | "primary_color"
  | "template"
  | "button_color"
  | "accent_color"
  | "background_color"
  | "product_layout"
  | "image_ratio"
  | "button_style"
  | "card_style"
  | "opening_hours"
  | "instagram_url"
  | "facebook_url"
  | "currency"
  | "language"
  | "is_active"
  | "created_at"
  | "updated_at"
  | "favicon_url"
  | "terms"
  | "privacy_policy"
>;
