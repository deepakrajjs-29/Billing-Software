export interface AppSettings {
  business_name: string;
  business_tagline: string | null;
  business_address: string | null;
  business_phone: string | null;
  tax_identifier: string | null;
  currency_code: string;
  currency_symbol: string;
  locale: string;
  default_tax_rate: string;
  max_line_discount_pct: string;
  max_order_discount_pct: string;
  invoice_prefix: string;
  invoice_footer_note: string | null;
  default_operator_name: string | null;
  updated_at: string;
  operator_identity_note: string;
  currency_note: string;
}

export interface AppSettingsUpdatePayload {
  business_name?: string;
  business_tagline?: string | null;
  business_address?: string | null;
  business_phone?: string | null;
  tax_identifier?: string | null;
  default_tax_rate?: string;
  max_line_discount_pct?: string;
  max_order_discount_pct?: string;
  invoice_prefix?: string;
  invoice_footer_note?: string | null;
  default_operator_name?: string | null;
}
