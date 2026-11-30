import { ArrowRight, Layers, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import { setWorkspaceOperator } from '../lib/workspaceSession';
import { getAppSettings } from '../services/settingsService';

export function WorkspaceEntryPage() {
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('Billingg');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAppSettings()
      .then((s) => {
        if (!active) return;
        if (s.business_name) setBusinessName(s.business_name);
        if (s.default_operator_name) {
          setName((prev) => prev || s.default_operator_name || '');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter your name to enter the workspace.');
      return;
    }
    setError(null);
    setWorkspaceOperator(trimmed);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-2xs">
            <Layers className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              {businessName}
            </h1>
            <p className="text-xs font-medium text-slate-500">
              Inventory &amp; Billing Workspace
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900">
            Enter Workspace Operator Name
          </h2>
          <p className="text-sm text-slate-600">
            Enter your name to start an active workspace session. Your name will be used to
            attribute invoices, purchases, stock adjustments, and Activity History entries.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              {error}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="workspace-operator-name"
              className="block text-sm font-medium text-slate-700"
            >
              Your Name <span className="text-rose-600">*</span>
            </label>
            <div className="relative mt-1.5">
              <UserCheck
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="workspace-operator-name"
                type="text"
                maxLength={100}
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g., Deepak Raj"
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <Button type="submit" variant="primary" size="md" className="w-full">
            Enter Workspace
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>

        <p className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500">
          Local workspace session only (no password or user authentication). Exit session from
          the sidebar when switching operators.
        </p>
      </div>
    </div>
  );
}
