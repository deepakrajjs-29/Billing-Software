import { Badge } from '../../components/ui/Badge';
import type { PurchaseStatus } from '../../types/purchase';

export function PurchaseStatusBadge({ status }: { status: PurchaseStatus }) {
  switch (status) {
    case 'pending':
      return <Badge variant="warning">Pending</Badge>;
    case 'partially_received':
      return <Badge variant="info">Partially Received</Badge>;
    case 'received':
      return <Badge variant="success">Received</Badge>;
    case 'cancelled':
      return <Badge variant="neutral">Cancelled</Badge>;
  }
}
