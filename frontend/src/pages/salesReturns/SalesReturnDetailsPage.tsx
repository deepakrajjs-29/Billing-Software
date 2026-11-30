import { ArrowLeft, Printer, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { getSalesReturn } from '../../services/salesReturnService';
import type { SalesReturn } from '../../types/salesReturn';

export function SalesReturnDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const returnId = Number(id);

  const [ret, setRet] = useState<SalesReturn | null>(null);
  const [loading, setLoading] = useState(Boolean(returnId && !Number.isNaN(returnId)));
  const [error, setError] = useState<string | null>(
    !returnId || Number.isNaN(returnId) ? 'Invalid return ID.' : null,
  );

  useEffect(() => {
    if (!returnId || Number.isNaN(returnId)) return;
    let active = true;
    getSalesReturn(returnId)
      .then((data) => {
        if (active) {
          setRet(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load sales return.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [returnId]);

  if (loading) {
    return (
      <Card>
        <CardBody className="py-12 text-center text-sm text-slate-500">
          Loading sales return details...
        </CardBody>
      </Card>
    );
  }

  if (error || !ret) {
    return (
      <EmptyState
        icon={RotateCcw}
        title="Sales return unavailable"
        description={error ?? 'The requested sales return could not be found.'}
        action={
          <Link to="/sales-returns">
            <Button variant="secondary" size="sm">
              Back to Sales Returns
            </Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title={ret.return_number}
          description={`Original Invoice: ${ret.invoice_number} · Customer: ${ret.customer_name}`}
          badge={
            <Badge
              variant={
                ret.refund_status === 'recorded'
                  ? 'success'
                  : ret.refund_status === 'partial'
                    ? 'warning'
                    : 'neutral'
              }
            >
              {ret.refund_status}
            </Badge>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/sales-returns">
                <Button variant="secondary" size="sm">
                  <ArrowLeft className="h-4 w-4" />
                  Sales Returns
                </Button>
              </Link>
              <Link to={`/invoices/${ret.invoice_id}`}>
                <Button variant="secondary" size="sm">
                  View Original Invoice
                </Button>
              </Link>
              <Button variant="primary" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print Receipt
              </Button>
            </div>
          }
        />
      </div>

      <Card className="print:border-0 print:shadow-none">
        <CardBody className="space-y-6">
          <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Billingg Sales Return Receipt
              </p>
              <h2 className="mt-1 text-xl font-bold font-mono text-slate-900">
                {ret.return_number}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Date: {new Date(ret.created_at).toLocaleString()}
              </p>
              <p className="text-xs text-slate-600">Reason: {ret.reason}</p>
              {ret.created_by ? (
                <p className="text-xs text-slate-500">Operator: {ret.created_by}</p>
              ) : null}
            </div>
            <div className="text-sm sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Customer &amp; Invoice
              </p>
              <p className="mt-1 font-semibold text-slate-900">{ret.customer_name}</p>
              <p className="text-xs font-mono text-slate-600">
                Invoice: {ret.invoice_number}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5 text-right">Returned Qty</th>
                  <th className="px-4 py-2.5 text-right">Unit Price</th>
                  <th className="px-4 py-2.5 text-center">Restocked</th>
                  <th className="px-4 py-2.5 text-right">Refund Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ret.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.product_name}</p>
                      <p className="text-xs font-mono text-slate-500">{item.product_sku}</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {Number(item.quantity_returned)} {item.unit}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {Number(item.unit_price).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge variant={item.restockable ? 'success' : 'neutral'}>
                        {item.restockable ? 'Yes' : 'No'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">
                      {Number(item.line_refund_subtotal).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end border-t border-slate-200 pt-4">
            <dl className="w-full max-w-xs space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <dt>Return Subtotal</dt>
                <dd className="tabular-nums">{Number(ret.return_subtotal).toFixed(2)}</dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>Order Discount Adj.</dt>
                <dd className="tabular-nums">
                  -{Number(ret.order_discount_adjustment).toFixed(2)}
                </dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>Tax Adjustment</dt>
                <dd className="tabular-nums">+{Number(ret.tax_adjustment).toFixed(2)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <dt>Total Return</dt>
                <dd className="tabular-nums">{Number(ret.total_return_amount).toFixed(2)}</dd>
              </div>
              <div className="flex justify-between text-emerald-700">
                <dt>Refunded Amount</dt>
                <dd className="tabular-nums font-semibold">
                  {Number(ret.refunded_amount).toFixed(2)}
                </dd>
              </div>
            </dl>
          </div>
        </CardBody>
      </Card>

      <Card className="print:hidden">
        <CardHeader title="Refund Records" />
        <CardBody>
          {ret.refunds.length === 0 ? (
            <p className="text-sm text-slate-500">
              No refund disbursement recorded yet (status: {ret.refund_status}).
            </p>
          ) : (
            <div className="divide-y divide-slate-100 text-sm">
              {ret.refunds.map((rf) => (
                <div key={rf.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-medium text-slate-900 uppercase">
                      {rf.refund_method}{' '}
                      <Badge variant={rf.is_verified ? 'success' : 'neutral'}>
                        {rf.is_verified ? 'Cash Refunded' : 'Recorded (Unverified)'}
                      </Badge>
                    </p>
                    <p className="text-xs text-slate-500">
                      {new Date(rf.created_at).toLocaleString()}
                      {rf.reference ? ` · Ref: ${rf.reference}` : ''}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums text-slate-900">
                    {Number(rf.amount).toFixed(2)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
