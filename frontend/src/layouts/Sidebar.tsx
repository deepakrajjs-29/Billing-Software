import { ChevronLeft, ChevronRight, Layers, LogOut, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { NAV_SECTIONS } from '../config/navigation';
import {
  clearWorkspaceOperator,
  getWorkspaceOperator,
  OPERATOR_CHANGED_EVENT,
} from '../lib/workspaceSession';
import { getAppSettings } from '../services/settingsService';

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
}: SidebarProps) {
  const [operatorLabel, setOperatorLabel] = useState<string>('Workspace Guest');
  const [businessLabel, setBusinessLabel] = useState<string>('Unauthenticated session');

  useEffect(() => {
    const sync = () => {
      const sessionOperator = getWorkspaceOperator();
      getAppSettings()
        .then((s) => {
          setOperatorLabel(sessionOperator || s.default_operator_name || 'Workspace Guest');
          setBusinessLabel(s.business_name || 'Billingg Workspace');
        })
        .catch(() => {
          if (sessionOperator) setOperatorLabel(sessionOperator);
        });
    };
    sync();
    window.addEventListener('billingg:settings-updated', sync);
    window.addEventListener(OPERATOR_CHANGED_EVENT, sync);
    return () => {
      window.removeEventListener('billingg:settings-updated', sync);
      window.removeEventListener(OPERATOR_CHANGED_EVENT, sync);
    };
  }, []);

  const renderNavContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Brand header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-slate-200 px-4 ${
          isCompact ? 'justify-center' : 'justify-between'
        }`}
      >
        <NavLink
          to="/"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 min-w-0"
          title="Billingg"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-2xs">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          {!isCompact ? (
            <div className="min-w-0">
              <span className="block truncate text-base font-bold tracking-tight text-slate-900">
                Billingg
              </span>
              <span className="block truncate text-[11px] font-medium text-slate-500">
                Inventory &amp; Billing
              </span>
            </div>
          ) : null}
        </NavLink>

        {/* Mobile close button */}
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Scrollable navigation */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
      >
        {NAV_SECTIONS.map((section) => (
          <div key={section.id}>
            {!isCompact ? (
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {section.label}
              </p>
            ) : (
              <div className="my-2 border-t border-slate-100" aria-hidden="true" />
            )}
            <ul className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <NavLink
                      to={item.path}
                      end={item.path === '/'}
                      onClick={onCloseMobile}
                      title={isCompact ? item.label : undefined}
                      className={({ isActive }) =>
                        `group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                          isCompact ? 'justify-center' : ''
                        } ${
                          isActive
                            ? 'bg-indigo-50 text-indigo-700 font-semibold'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive
                                ? 'text-indigo-600'
                                : 'text-slate-400 group-hover:text-slate-600'
                            }`}
                            aria-hidden="true"
                          />
                          {!isCompact ? (
                            <span className="truncate">{item.label}</span>
                          ) : null}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer: workspace indicator & desktop collapse control */}
      <div className="shrink-0 border-t border-slate-200 p-3 space-y-2">
        <div
          className={`flex items-center gap-2.5 rounded-lg bg-slate-50 px-2.5 py-2 ${
            isCompact ? 'justify-center' : ''
          }`}
          title="Configure workspace operator label in Settings"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600">
            <User className="h-4 w-4" aria-hidden="true" />
          </div>
          {!isCompact ? (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-800">
                {operatorLabel}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {businessLabel}
              </p>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={clearWorkspaceOperator}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors ${
            isCompact ? 'justify-center' : 'justify-between'
          }`}
          aria-label="Exit workspace session"
          title="Exit workspace session"
        >
          {!isCompact ? <span>Exit Session</span> : null}
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className={`hidden lg:flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors ${
            isCompact ? 'justify-center' : 'justify-between'
          }`}
          aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {!isCompact ? <span>Collapse sidebar</span> : null}
          {isCompact ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(collapsed)}</div>
      </aside>

      {/* Mobile / tablet slide-over drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">
            {renderNavContent(false)}
          </div>
        </div>
      ) : null}
    </>
  );
}
