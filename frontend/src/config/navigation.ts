import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Boxes,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Lightbulb,
  Package,
  Receipt,
  RotateCcw,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  description: string;
  icon: LucideIcon;
  section: string;
  plannedPhase: string;
}

export interface NavSection {
  id: string;
  label: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        path: '/',
        description: 'Operational summary, key metrics, and quick access to daily workflows.',
        icon: LayoutDashboard,
        section: 'Overview',
        plannedPhase: 'Phase 3',
      },
    ],
  },
  {
    id: 'product-inventory',
    label: 'Product & Inventory',
    items: [
      {
        id: 'products',
        label: 'Products',
        path: '/products',
        description: 'Manage your product catalogue, SKUs, categories, units, and pricing.',
        icon: Package,
        section: 'Product & Inventory',
        plannedPhase: 'Phase 4',
      },
      {
        id: 'inventory',
        label: 'Inventory Overview',
        path: '/inventory',
        description: 'Monitor centralized stock balances, thresholds, and stock health.',
        icon: Boxes,
        section: 'Product & Inventory',
        plannedPhase: 'Phase 5',
      },
      {
        id: 'stock-adjustments',
        label: 'Stock Adjustments',
        path: '/stock-adjustments',
        description: 'Record reason-backed stock corrections with full audit traceability.',
        icon: SlidersHorizontal,
        section: 'Product & Inventory',
        plannedPhase: 'Phase 6',
      },
      {
        id: 'stock-movements',
        label: 'Stock Movement History',
        path: '/stock-movements',
        description: 'Inspect chronological stock inflows, outflows, and adjustment logs.',
        icon: ArrowLeftRight,
        section: 'Product & Inventory',
        plannedPhase: 'Phase 6',
      },
    ],
  },
  {
    id: 'purchasing',
    label: 'Purchasing',
    items: [
      {
        id: 'purchases',
        label: 'Purchases',
        path: '/purchases',
        description: 'Create purchase orders and confirm stock receiving into inventory.',
        icon: ClipboardList,
        section: 'Purchasing',
        plannedPhase: 'Phase 8',
      },
      {
        id: 'suppliers',
        label: 'Suppliers',
        path: '/suppliers',
        description: 'Maintain supplier profiles, contact details, and purchasing history.',
        icon: Truck,
        section: 'Purchasing',
        plannedPhase: 'Phase 7',
      },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    items: [
      {
        id: 'billing',
        label: 'Billing / POS',
        path: '/billing',
        description: 'Create invoices, apply taxes and discounts, and complete customer sales.',
        icon: ShoppingCart,
        section: 'Sales',
        plannedPhase: 'Phase 9',
      },
      {
        id: 'invoices',
        label: 'Invoice History',
        path: '/invoices',
        description: 'View completed invoices, payment statuses, and preserved sale snapshots.',
        icon: Receipt,
        section: 'Sales',
        plannedPhase: 'Phase 10',
      },
      {
        id: 'sales-returns',
        label: 'Sales Returns',
        path: '/sales-returns',
        description: 'Process returns, refunds, and restockable inventory reversals.',
        icon: RotateCcw,
        section: 'Sales',
        plannedPhase: 'Phase 11',
      },
      {
        id: 'customers',
        label: 'Customers',
        path: '/customers',
        description: 'Manage customer records, contact information, and purchase history.',
        icon: Users,
        section: 'Sales',
        plannedPhase: 'Phase 12',
      },
    ],
  },
  {
    id: 'reports',
    label: 'Reports & Insights',
    items: [
      {
        id: 'sales-reports',
        label: 'Sales Reports',
        path: '/reports/sales',
        description: 'Analyze revenue, invoice volume, and sales trends over time.',
        icon: BarChart3,
        section: 'Reports & Insights',
        plannedPhase: 'Phase 13',
      },
      {
        id: 'inventory-reports',
        label: 'Inventory Reports',
        path: '/reports/inventory',
        description: 'Review stock valuation, low-stock items, and inventory turnover.',
        icon: FileText,
        section: 'Reports & Insights',
        plannedPhase: 'Phase 13',
      },
      {
        id: 'purchase-profit-reports',
        label: 'Purchase & Profit Reports',
        path: '/reports/purchases-profit',
        description: 'Compare purchasing spend, cost of goods, and gross margin.',
        icon: TrendingUp,
        section: 'Reports & Insights',
        plannedPhase: 'Phase 13',
      },
      {
        id: 'insights',
        label: 'Business Insights',
        path: '/insights',
        description: 'Explore actionable operational insights derived from recorded data.',
        icon: Lightbulb,
        section: 'Reports & Insights',
        plannedPhase: 'Phase 14',
      },
    ],
  },
  {
    id: 'system',
    label: 'System',
    items: [
      {
        id: 'activity',
        label: 'Activity History',
        path: '/activity',
        description: 'Audit operational actions and employee-attributed workspace events.',
        icon: Activity,
        section: 'System',
        plannedPhase: 'Phase 15',
      },
      {
        id: 'settings',
        label: 'Settings',
        path: '/settings',
        description: 'Configure workspace preferences, tax defaults, and system options.',
        icon: Settings,
        section: 'System',
        plannedPhase: 'Phase 16',
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((section) => section.items);

export function findNavItemByPath(pathname: string): NavItem | undefined {
  if (pathname === '/') {
    return ALL_NAV_ITEMS.find((item) => item.path === '/');
  }
  return ALL_NAV_ITEMS.find(
    (item) => item.path !== '/' && (pathname === item.path || pathname.startsWith(`${item.path}/`)),
  );
}
