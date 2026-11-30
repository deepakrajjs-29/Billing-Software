import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';
import {
  checkDuplicateCustomer,
  createCustomer,
  getCustomer,
  updateCustomer,
} from '../../services/customerService';
import type { CustomerDuplicateMatch } from '../../types/customer';

export function CustomerFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const customerId = id ? Number(id) : null;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateMatches, setDuplicateMatches] = useState<CustomerDuplicateMatch[]>([]);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isEdit || !customerId) return;
    let active = true;
    getCustomer(customerId)
      .then((customer) => {
        if (!active) return;
        setName(customer.name);
        setPhone(customer.phone ?? '');
        setEmail(customer.email ?? '');
        setAddress(customer.address ?? '');
        setNotes(customer.notes ?? '');
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load customer.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isEdit, customerId]);

  const saveCustomer = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        address: address.trim() || null,
        notes: notes.trim() || null,
      };

      if (isEdit && customerId) {
        const updated = await updateCustomer(customerId, payload);
        navigate(`/customers/${updated.id}`);
      } else {
        const created = await createCustomer(payload);
        navigate(`/customers/${created.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Customer name is required.');
      return;
    }

    if (duplicateMatches.length === 0) {
      try {
        const matches = await checkDuplicateCustomer({
          name: name.trim(),
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          exclude_id: customerId ?? undefined,
        });
        if (matches.length > 0) {
          setDuplicateMatches(matches);
          return;
        }
      } catch {
        // Non-blocking duplicate check; proceed to authoritative backend save
      }
    }

    await saveCustomer();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEdit ? 'Edit Customer' : 'Add Customer'}
        description={
          isEdit
            ? 'Update customer contact details and notes.'
            : 'Create a generic customer profile for billing and invoice history.'
        }
        actions={
          <Link to={isEdit && customerId ? `/customers/${customerId}` : '/customers'}>
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
          </Link>
        }
      />

      {loading ? (
        <Card>
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading customer details...
          </CardBody>
        </Card>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
          {error ? (
            <Card className="border-rose-200 bg-rose-50/60">
              <CardBody>
                <p className="text-sm font-medium text-rose-800">{error}</p>
              </CardBody>
            </Card>
          ) : null}

          {duplicateMatches.length > 0 ? (
            <Card className="border-amber-200 bg-amber-50/70">
              <CardBody className="space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="h-5 w-5 shrink-0 text-amber-600 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="text-sm text-amber-900">
                    <p className="font-semibold">Possible duplicate customer detected</p>
                    <p className="mt-0.5 text-xs text-amber-800">
                      Similar customer records already exist. Review below or click &ldquo;Save
                      Anyway&rdquo; if this is a distinct customer.
                    </p>
                    <ul className="mt-2 space-y-1 text-xs">
                      {duplicateMatches.map((m) => (
                        <li key={m.id}>
                          <strong>{m.name}</strong> (matched: {m.matched_fields.join(', ')})
                          {m.is_archived ? ' [Archived]' : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={submitting}
                    onClick={() => void saveCustomer()}
                  >
                    {submitting ? 'Saving...' : 'Save Anyway'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setDuplicateMatches([])}
                  >
                    Edit Details
                  </Button>
                </div>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title="Customer Profile"
              description="Enter the customer name and optional contact details."
            />
            <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">
                  Customer Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setDuplicateMatches([]);
                  }}
                  placeholder="e.g., Customer 1"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Phone</label>
                <input
                  type="tel"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setDuplicateMatches([]);
                  }}
                  placeholder="e.g., +1-555-0200"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  maxLength={150}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setDuplicateMatches([]);
                  }}
                  placeholder="customer@example.com"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Address</label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Billing or delivery address..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Notes</label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Customer preferences or general notes..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </CardBody>
          </Card>

          <div className="flex items-center justify-end gap-3">
            <Link to={isEdit && customerId ? `/customers/${customerId}` : '/customers'}>
              <Button variant="secondary" size="md">
                Cancel
              </Button>
            </Link>
            <Button type="submit" variant="primary" size="md" disabled={submitting}>
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Customer'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
