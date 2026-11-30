import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ALL_NAV_ITEMS } from './config/navigation';
import { AppLayout } from './layouts/AppLayout';
import { getWorkspaceOperator, OPERATOR_CHANGED_EVENT } from './lib/workspaceSession';
import { ActivityHistoryPage } from './pages/activity/ActivityHistoryPage';
import { BillingPosPage } from './pages/billing/BillingPosPage';
import { CustomerDetailsPage } from './pages/customers/CustomerDetailsPage';
import { CustomerFormPage } from './pages/customers/CustomerFormPage';
import { CustomersListPage } from './pages/customers/CustomersListPage';
import { DashboardPage } from './pages/DashboardPage';
import { BusinessInsightsPage } from './pages/insights/BusinessInsightsPage';
import { InvoiceDetailsPage } from './pages/invoices/InvoiceDetailsPage';
import { InvoicesListPage } from './pages/invoices/InvoicesListPage';
import { InventoryOverviewPage } from './pages/inventory/InventoryOverviewPage';
import { StockAdjustmentPage } from './pages/inventory/StockAdjustmentPage';
import { StockMovementHistoryPage } from './pages/inventory/StockMovementHistoryPage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProductDetailsPage } from './pages/products/ProductDetailsPage';
import { ProductFormPage } from './pages/products/ProductFormPage';
import { ProductsListPage } from './pages/products/ProductsListPage';
import { CreatePurchasePage } from './pages/purchases/CreatePurchasePage';
import { PurchaseDetailsPage } from './pages/purchases/PurchaseDetailsPage';
import { PurchasesListPage } from './pages/purchases/PurchasesListPage';
import { InventoryReportsPage } from './pages/reports/InventoryReportsPage';
import { PurchaseProfitReportsPage } from './pages/reports/PurchaseProfitReportsPage';
import { SalesReportsPage } from './pages/reports/SalesReportsPage';
import { CreateSalesReturnPage } from './pages/salesReturns/CreateSalesReturnPage';
import { SalesReturnDetailsPage } from './pages/salesReturns/SalesReturnDetailsPage';
import { SalesReturnsListPage } from './pages/salesReturns/SalesReturnsListPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { SupplierDetailsPage } from './pages/suppliers/SupplierDetailsPage';
import { SupplierFormPage } from './pages/suppliers/SupplierFormPage';
import { SuppliersListPage } from './pages/suppliers/SuppliersListPage';
import { WorkspaceEntryPage } from './pages/WorkspaceEntryPage';

function App() {
  const [operatorName, setOperatorName] = useState<string | null>(() =>
    getWorkspaceOperator(),
  );

  useEffect(() => {
    const syncOperator = () => setOperatorName(getWorkspaceOperator());
    window.addEventListener(OPERATOR_CHANGED_EVENT, syncOperator);
    return () => window.removeEventListener(OPERATOR_CHANGED_EVENT, syncOperator);
  }, []);

  if (!operatorName) {
    return <WorkspaceEntryPage />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/products" element={<ProductsListPage />} />
          <Route path="/products/new" element={<ProductFormPage />} />
          <Route path="/products/:id" element={<ProductDetailsPage />} />
          <Route path="/products/:id/edit" element={<ProductFormPage />} />
          <Route path="/inventory" element={<InventoryOverviewPage />} />
          <Route path="/stock-adjustments" element={<StockAdjustmentPage />} />
          <Route path="/stock-movements" element={<StockMovementHistoryPage />} />
          <Route path="/suppliers" element={<SuppliersListPage />} />
          <Route path="/suppliers/new" element={<SupplierFormPage />} />
          <Route path="/suppliers/:id" element={<SupplierDetailsPage />} />
          <Route path="/suppliers/:id/edit" element={<SupplierFormPage />} />
          <Route path="/purchases" element={<PurchasesListPage />} />
          <Route path="/purchases/new" element={<CreatePurchasePage />} />
          <Route path="/purchases/:id" element={<PurchaseDetailsPage />} />
          <Route path="/purchases/:id/edit" element={<CreatePurchasePage />} />
          <Route path="/customers" element={<CustomersListPage />} />
          <Route path="/customers/new" element={<CustomerFormPage />} />
          <Route path="/customers/:id" element={<CustomerDetailsPage />} />
          <Route path="/customers/:id/edit" element={<CustomerFormPage />} />
          <Route path="/billing" element={<BillingPosPage />} />
          <Route path="/invoices" element={<InvoicesListPage />} />
          <Route path="/invoices/:id" element={<InvoiceDetailsPage />} />
          <Route path="/sales-returns" element={<SalesReturnsListPage />} />
          <Route path="/sales-returns/new" element={<CreateSalesReturnPage />} />
          <Route path="/sales-returns/:id" element={<SalesReturnDetailsPage />} />
          <Route path="/reports/sales" element={<SalesReportsPage />} />
          <Route path="/reports/inventory" element={<InventoryReportsPage />} />
          <Route path="/reports/purchases-profit" element={<PurchaseProfitReportsPage />} />
          <Route path="/insights" element={<BusinessInsightsPage />} />
          <Route path="/activity" element={<ActivityHistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          {ALL_NAV_ITEMS.filter(
            (item) =>
              item.path !== '/' &&
              item.path !== '/products' &&
              item.path !== '/inventory' &&
              item.path !== '/stock-adjustments' &&
              item.path !== '/stock-movements' &&
              item.path !== '/suppliers' &&
              item.path !== '/purchases' &&
              item.path !== '/customers' &&
              item.path !== '/billing' &&
              item.path !== '/invoices' &&
              item.path !== '/sales-returns' &&
              item.path !== '/reports/sales' &&
              item.path !== '/reports/inventory' &&
              item.path !== '/reports/purchases-profit' &&
              item.path !== '/insights' &&
              item.path !== '/activity' &&
              item.path !== '/settings',
          ).map((item) => (
            <Route
              key={item.id}
              path={item.path}
              element={<ModulePlaceholderPage item={item} />}
            />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
