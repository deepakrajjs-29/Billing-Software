import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';
import { getAppSettings, updateAppSettings } from '../../services/settingsService';
import type { AppSettings } from '../../types/settings';

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [businessName, setBusinessName] = useState('');
  const [businessTagline, setBusinessTagline] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');
  const [taxIdentifier, setTaxIdentifier] = useState('');
  const [defaultOperatorName, setDefaultOperatorName] = useState('');
  const [defaultTaxRate, setDefaultTaxRate] = useState('0.00');
  const [maxLineDiscountPct, setMaxLineDiscountPct] = useState('100.00');
  const [maxOrderDiscountPct, setMaxOrderDiscountPct] = useState('100.00');
  const [invoicePrefix, setInvoicePrefix] = useState('INV');
  const [invoiceFooterNote, setInvoiceFooterNote] = useState('');

  const hydrate = (s: AppSettings) => {
    setSettings(s);
    setBusinessName(s.business_name);
    setBusinessTagline(s.business_tagline ?? '');
    setBusinessAddress(s.business_address ?? '');
    setBusinessPhone(s.business_phone ?? '');
    setTaxIdentifier(s.tax_identifier ?? '');
    setDefaultOperatorName(s.default_operator_name ?? '');
    setDefaultTaxRate(s.default_tax_rate);
    setMaxLineDiscountPct(s.max_line_discount_pct);
    setMaxOrderDiscountPct(s.max_order_discount_pct);
    setInvoicePrefix(s.invoice_prefix);
    setInvoiceFooterNote(s.invoice_footer_note ?? '');
  };

  useEffect(() => {
    let active = true;
    getAppSettings()
      .then((res) => {
        if (active) {
          hydrate(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load settings.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await updateAppSettings({
        business_name: businessName.trim(),
        business_tagline: businessTagline.trim() || null,
        business_address: businessAddress.trim() || null,
        business_phone: businessPhone.trim() || null,
        tax_identifier: taxIdentifier.trim() || null,
        default_operator_name: defaultOperatorName.trim() || null,
        default_tax_rate: defaultTaxRate,
        max_line_discount_pct: maxLineDiscountPct,
        max_order_discount_pct: maxOrderDiscountPct,
        invoice_prefix: invoicePrefix.trim().toUpperCase(),
        invoice_footer_note: invoiceFooterNote.trim() || null,
      });
      hydrate(updated);
      window.dispatchEvent(new Event('billingg:settings-updated'));
      setSuccessMsg('Workspace settings saved and recorded in Activity History.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure workspace display details, default tax and invoice prefix, server-enforced discount policies, and operator display label."
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {successMsg}
        </div>
      )}

      {loading ? (
        <Card>
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading workspace settings...
          </CardBody>
        </Card>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Business Display */}
            <Card>
              <CardHeader
                title="Business Display Information"
                description="Shown on the Dashboard and workspace header."
              />
              <CardBody className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={150}
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tagline
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={businessTagline}
                    onChange={(e) => setBusinessTagline(e.target.value)}
                    placeholder="Optional business tagline"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Phone
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={businessPhone}
                      onChange={(e) => setBusinessPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Tax ID / GSTIN
                    </label>
                    <input
                      type="text"
                      maxLength={64}
                      value={taxIdentifier}
                      onChange={(e) => setTaxIdentifier(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Address
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </CardBody>
            </Card>

            {/* Invoice, Tax & Discount Policies */}
            <Card>
              <CardHeader
                title="Invoice, Tax & Discount Policies"
                description="Discount limits are enforced server-side on checkout. Prefix changes apply only to newly created invoices."
              />
              <CardBody className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Invoice Prefix (2–10 A-Z / 0-9) *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={10}
                      value={invoicePrefix}
                      onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Default Tax Rate (%) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      required
                      value={defaultTaxRate}
                      onChange={(e) => setDefaultTaxRate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Max Line Discount (%) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      required
                      value={maxLineDiscountPct}
                      onChange={(e) => setMaxLineDiscountPct(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Max Order Discount (%) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      required
                      value={maxOrderDiscountPct}
                      onChange={(e) => setMaxOrderDiscountPct(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Invoice Footer Note
                  </label>
                  <input
                    type="text"
                    maxLength={255}
                    value={invoiceFooterNote}
                    onChange={(e) => setInvoiceFooterNote(e.target.value)}
                    placeholder="Optional note printed on new invoices"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </CardBody>
            </Card>
          </div>

          {/* Workspace Operator & Currency Disclosure */}
          <Card>
            <CardHeader
              title="Workspace Operator & Currency"
              description="Operator label is unauthenticated workspace text. Currency is fixed to INR (₹) in Billingg v1."
            />
            <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Default Workspace Operator Name
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={defaultOperatorName}
                  onChange={(e) => setDefaultOperatorName(e.target.value)}
                  placeholder="e.g. Store Operator"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <p className="mt-1 text-xs text-slate-500">
                  {settings?.operator_identity_note}
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Currency & Locale (Fixed v1)
                </label>
                <input
                  type="text"
                  readOnly
                  value={`${settings?.currency_code ?? 'INR'} (${settings?.currency_symbol ?? '₹'}, ${settings?.locale ?? 'en-IN'})`}
                  className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600"
                />
                <p className="mt-1 text-xs text-slate-500">{settings?.currency_note}</p>
              </div>
            </CardBody>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
