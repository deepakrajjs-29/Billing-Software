export type AdjustmentType = 'increase' | 'decrease';

export interface StockAdjustmentCreatePayload {
  product_id: number;
  adjustment_type: AdjustmentType;
  quantity: string;
  reason: string;
  notes: string | null;
  performed_by: string | null;
  idempotency_key: string;
}

export interface StockAdjustment {
  id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  unit: string;
  movement_type: string;
  adjustment_type: AdjustmentType;
  quantity_delta: string;
  previous_quantity: string;
  resulting_quantity: string;
  reason: string;
  notes: string | null;
  performed_by: string | null;
  created_at: string;
}
