import { ArrowLeft, Printer, Receipt, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { getInvoice } from '../../services/invoiceService';
import { listSalesReturns } from '../../services/salesReturnService';
import type { InvoiceCheckoutRead } from '../../types/billing';
import type { SalesReturn } from '../../types/salesReturn';

export function InvoiceDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const invoiceId = Number(id);

  const [invoice, setInvoice] = useState<InvoiceCheckoutRead | null>(null);
  const [returns, setReturns] = useState<SalesReturn[]>([]);
  const [loading, setLoading] = useState(Boolean(invoiceId && !Number.isNaN(invoiceId)));
  const [error, setError] = useState<string | null>(
    !invoiceId || Number.isNaN(invoiceId) ? 'Invalid invoice ID.' : null,
  );

  useEffect(() => {
    if (!invoiceId || Number.isNaN(invoiceId)) return;
    let active = true;
    Promise.all([
      getInvoice(invoiceId),
      listSalesReturns({ invoice_id: invoiceId, page: 1, page_size: 20 }),
    ])
      .then(([data, retRes]) => {
        if (active) {
          setInvoice(data);
          setReturns(retRes.items);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load invoice.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [invoiceId]);

  if (loading) {
    return (
      <Card>
        <CardBody className="py-12 text-center text-sm text-slate-500">
          Loading invoice details...
        </CardBody>
      </Card>
    );
  }

  if (error || !invoice) {
    return (
      <EmptyState
        icon={Receipt}
        title="Invoice unavailable"
        description={error ?? 'The requested invoice could not be found.'}
        action={
          <Link to="/invoices">
            <Button variant="secondary" size="sm">
              Back to Invoice History
            </Button>
          </Link>
        }
      />
    );
  }

  const paymentBadge =
    invoice.payment_status === 'paid' ? (
      <Badge variant="success">Paid</Badge>
    ) : invoice.payment_status === 'partial' ? (
      <Badge variant="warning">Partial</Badge>
    ) : (
      <Badge variant="danger">Unpaid</Badge>
    );

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title={invoice.invoice_number}
          description={`Issued ${new Date(invoice.created_at).toLocaleString()} · Customer: ${invoice.customer_name}`}
          badge={paymentBadge}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/invoices">
                <Button variant="secondary" size="sm">
                  <ArrowLeft className="h-4 w-4" />
                  Invoice History
                </Button>
              </Link>
              <Link to={`/sales-returns/new?invoice_id=${invoice.id}`}>
                <Button variant="secondary" size="sm">
                  <RotateCcw className="h-4 w-4" />
                  Process Return
                </Button>
              </Link>
              <Button
                variant="primary"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                Print Invoice
              </Button>
            </div>
          }
        />
      </div>

      {/* Printable Invoice Container */}
      <Card className="print:border-0 print:shadow-none">
        <CardBody className="space-y-6">
          <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Billingg Invoice
              </p>
              <h2 className="mt-1 text-xl font-bold font-mono text-slate-900">
                {invoice.invoice_number}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Date: {new Date(invoice.created_at).toLocaleString()}
              </p>
              {invoice.created_by ? (
                <p className="text-xs text-slate-500">Operator: {invoice.created_by}</p>
              ) : null}
            </div>
            <div className="text-sm sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Billed To
              </p>
              <p className="mt-1 font-semibold text-slate-900">{invoice.customer_name}</p>
              {invoice.customer_phone ? (
                <p className="text-xs text-slate-600">{invoice.customer_phone}</p>
              ) : null}
            </div>
          </div>

          {/* Line Items */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Unit Price</th>
                  <th className="px-4 py-2.5 text-right">Discount</th>
                  <th className="px-4 py-2.5 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoice.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.product_name}</p>
                      <p className="text-xs font-mono text-slate-500">{item.product_sku}</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {Number(item.quantity)} {item.unit}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {Number(item.unit_price).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                      -{Number(item.discount_amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">
                      {Number(item.line_total).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex justify-end border-t border-slate-200 pt-4">
            <dl className="w-full max-w-xs space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{Number(invoice.subtotal_amount).toFixed(2)}</dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>Order Discount</dt>
                <dd className="tabular-nums">-{Number(invoice.discount_amount).toFixed(2)}</dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>Tax ({Number(invoice.tax_rate).toFixed(2)}%)</dt>
                <dd className="tabular-nums">{Number(invoice.tax_amount).toFixed(2)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <dt>Total</dt>
                <dd className="tabular-nums">{Number(invoice.total_amount).toFixed(2)}</dd>
              </div>
              <div className="flex justify-between text-emerald-700">
                <dt>Paid Amount</dt>
                <dd className="tabular-nums font-medium">
                  {Number(invoice.paid_amount).toFixed(2)}
                </dd>
              </div>
              <div className="flex justify-between text-amber-700">
                <dt>Balance Due</dt>
                <dd className="tabular-nums font-medium">
                  {Number(invoice.balance_due).toFixed(2)}
                </dd>
              </div>
              {Number(invoice.change_amount) > 0 ? (
                <div className="flex justify-between text-slate-600">
                  <dt>Change Returned</dt>
                  <dd className="tabular-nums">{Number(invoice.change_amount).toFixed(2)}</dd>
                </div>
              ) : null}
            </dl>
          </div>

          {invoice.notes ? (
            <div className="border-t border-slate-100 pt-4 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Notes:</span> {invoice.notes}
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* Payment History */}
      <Card className="print:hidden">
        <CardHeader title="Payment Records" />
        <CardBody>
          {invoice.payments.length === 0 ? (
            <p className="text-sm text-slate-500">No payments recorded for this invoice.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-sm">
              {invoice.payments.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-medium text-slate-900 uppercase">
                      {p.payment_method}{' '}
                      <Badge variant={p.is_verified ? 'success' : 'neutral'}>
                        {p.is_verified ? 'Cash Received' : 'Recorded (Unverified)'}
                      </Badge>
                    </p>
                    <p className="text-xs text-slate-500">
                      {new Date(p.created_at).toLocaleString()}
                      {p.reference ? ` · Ref: ${p.reference}` : ''}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-slate-900">{Number(p.amount).toFixed(2)}</p>
                    {p.tendered_amount ? (
                      <p className="text-xs text-slate-500">
                        Tendered: {Number(p.tendered_amount).toFixed(2)}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Linked Sales Returns */}
      <Card className="print:hidden">
        <CardHeader title="Return History" />
        <CardBody>
          {returns.length === 0 ? (
            <p className="text-sm text-slate-500">No returns recorded against this invoice.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-sm">
              {returns.map((ret) => (
                <div key={ret.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                  <div>
                    <Link
                      to={`/sales-returns/${ret.id}`}
                      className="font-mono font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      {ret.return_number}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {new Date(ret.created_at).toLocaleString()} · {ret.reason}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-slate-900">
                      {Number(ret.total_return_amount).toFixed(2)}
                    </p>
                    <p className="text-xs text-slate-500 uppercase">{ret.refund_status}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
