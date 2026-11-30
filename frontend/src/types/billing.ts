export type PaymentMethod = 'cash' | 'upi' | 'card' | 'other';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface CheckoutItemInput {
  product_id: number;
  quantity: string;
  discount_amount: string;
}

export interface CheckoutRequestPayload {
  customer_id: number | null;
  items: CheckoutItemInput[];
  discount_amount: string;
  tax_rate: string;
  payment_method: PaymentMethod;
  paid_amount: string | null;
  payment_reference: string | null;
  notes: string | null;
  created_by: string | null;
  idempotency_key: string;
}

export interface InvoiceItemRead {
  id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  unit: string;
  unit_price: string;
  quantity: string;
  discount_amount: string;
  line_total: string;
}

export interface PaymentRead {
  id: number;
  payment_method: string;
  amount: string;
  tendered_amount: string | null;
  reference: string | null;
  is_verified: boolean;
  created_at: string;
}

export interface InvoiceCheckoutRead {
  id: number;
  invoice_number: string;
  customer_id: number | null;
  customer_name: string;
  customer_phone: string | null;
  status: string;
  payment_status: PaymentStatus;
  subtotal_amount: string;
  discount_amount: string;
  tax_rate: string;
  tax_amount: string;
  total_amount: string;
  paid_amount: string;
  balance_due: string;
  change_amount: string;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  items: InvoiceItemRead[];
  payments: PaymentRead[];
}
