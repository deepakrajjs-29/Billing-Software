import { Menu, PanelLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { findNavItemByPath } from '../config/navigation';
import { checkHealth, type HealthResponse } from '../services/api';

interface HeaderProps {
  sidebarCollapsed: boolean;
  onToggleDesktopSidebar: () => void;
  onOpenMobileMenu: () => void;
}

export function Header({
  sidebarCollapsed,
  onToggleDesktopSidebar,
  onOpenMobileMenu,
}: HeaderProps) {
  const { pathname } = useLocation();
  const currentNav = findNavItemByPath(pathname);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    let active = true;
    checkHealth()
      .then((data) => {
        if (active) {
          setHealth(data);
          setHealthError(false);
        }
      })
      .catch(() => {
        if (active) {
          setHealth(null);
          setHealthError(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const dbConnected = Boolean(health?.database.connected);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        {/* Mobile drawer trigger */}
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Desktop sidebar toggle */}
        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          className="hidden lg:inline-flex items-center justify-center rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <PanelLeft className="h-5 w-5" />
        </button>

        {/* Breadcrumb / page context */}
        <div className="flex items-center gap-2 min-w-0 text-sm">
          {currentNav ? (
            <>
              <span className="hidden sm:inline text-slate-400 truncate">
                {currentNav.section}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {currentNav.label}
              </span>
            </>
          ) : (
            <span className="font-semibold text-slate-900 truncate">Billingg</span>
          )}
        </div>
      </div>

      {/* Right side: live API / DB status */}
      <div className="flex items-center gap-2.5 shrink-0">
        {healthError ? (
          <Badge variant="danger">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
            API Offline
          </Badge>
        ) : health ? (
          <Badge variant={dbConnected ? 'success' : 'warning'}>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                dbConnected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {dbConnected ? 'API & DB Connected' : 'API Online · DB Disconnected'}
          </Badge>
        ) : (
          <Badge variant="neutral">Checking API...</Badge>
        )}
      </div>
    </header>
  );
}
