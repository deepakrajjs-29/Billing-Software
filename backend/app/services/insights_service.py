from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models.invoice import Invoice, InvoiceItem, Payment
from app.models.product import Product
from app.models.purchase import Purchase, PurchaseReceipt, PurchaseReceiptItem
from app.models.sales_return import SalesReturn, SalesReturnItem
from app.models.stock_movement import StockMovement
from app.models.supplier import Supplier
from app.schemas.insights import (
    BusinessAlert,
    BusinessInsightsResponse,
    CustomerActivityInsight,
    InsightsPeriod,
    PeriodComparisonMetric,
    ProductProfitInsightRow,
    ProductReturnInsightRow,
    StagnantStockItem,
    SupplierConcentrationRow,
)
from app.services.purchase_profit_report_service import (
    _build_receipt_cost_lookup,
    _historical_unit_cost,
)


def _money(value: object) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _qty(value: object) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


def _pct_change(current: Decimal, previous: Decimal) -> tuple[Decimal | None, str | None]:
    if previous == 0:
        return None, "No prior-period baseline"
    pct = ((current - previous) / previous) * Decimal("100")
    return _money(pct), None


def _window_bounds(period: InsightsPeriod) -> tuple[date, date, date, date]:
    days = 7 if period == "7d" else 30 if period == "30d" else 90
    current_to = date.today()
    current_from = current_to - timedelta(days=days - 1)
    previous_to = current_from - timedelta(days=1)
    previous_from = previous_to - timedelta(days=days - 1)
    return current_from, current_to, previous_from, previous_to


def _period_sales_and_spend(
    db: Session, start_d: date, end_d: date
) -> tuple[Decimal, int, Decimal, Decimal]:
    start_dt = datetime.combine(start_d, time.min, tzinfo=timezone.utc)
    end_dt = datetime.combine(end_d, time.max, tzinfo=timezone.utc)

    inv_count, inv_gross = db.execute(
        select(
            func.count(Invoice.id),
            func.coalesce(func.sum(Invoice.total_amount), 0),
        ).where(
            Invoice.status == "completed",
            Invoice.created_at >= start_dt,
            Invoice.created_at <= end_dt,
        )
    ).one()

    ret_total = db.scalar(
        select(func.coalesce(func.sum(SalesReturn.total_return_amount), 0)).where(
            SalesReturn.status == "completed",
            SalesReturn.created_at >= start_dt,
            SalesReturn.created_at <= end_dt,
        )
    )

    net_sales = _money(Decimal(str(inv_gross or 0)) - Decimal(str(ret_total or 0)))
    cnt = int(inv_count or 0)
    aov = _money(Decimal(str(inv_gross or 0)) / Decimal(cnt)) if cnt > 0 else Decimal("0.00")

    rec_spend = _money(
        db.scalar(
            select(
                func.coalesce(
                    func.sum(
                        PurchaseReceiptItem.quantity_received * PurchaseReceiptItem.unit_cost
                    ),
                    0,
                )
            )
            .join(PurchaseReceipt, PurchaseReceiptItem.receipt_id == PurchaseReceipt.id)
            .where(
                PurchaseReceipt.created_at >= start_dt,
                PurchaseReceipt.created_at <= end_dt,
            )
        )
    )

    return net_sales, cnt, aov, rec_spend


def get_business_insights(
    db: Session, *, period: InsightsPeriod = "30d"
) -> BusinessInsightsResponse:
    """Compute read-only actionable alerts, period comparisons, and indicative insights."""
    cur_from, cur_to, prev_from, prev_to = _window_bounds(period)
    cur_start = datetime.combine(cur_from, time.min, tzinfo=timezone.utc)
    cur_end = datetime.combine(cur_to, time.max, tzinfo=timezone.utc)

    # 1. Period-over-period comparisons
    cur_sales, cur_cnt, cur_aov, cur_spend = _period_sales_and_spend(db, cur_from, cur_to)
    prev_sales, prev_cnt, prev_aov, prev_spend = _period_sales_and_spend(db, prev_from, prev_to)

    comp_specs = [
        ("net_sales", "Net Sales (Incl. Tax)", "currency", cur_sales, prev_sales),
        ("invoice_count", "Completed Invoices", "number", Decimal(cur_cnt), Decimal(prev_cnt)),
        ("avg_order_value", "Average Invoice Value", "currency", cur_aov, prev_aov),
        ("purchase_spend", "Received Purchase Spend", "currency", cur_spend, prev_spend),
    ]
    comparisons: list[PeriodComparisonMetric] = []
    for key, label, fmt, c_val, p_val in comp_specs:
        pct, note = _pct_change(c_val, p_val)
        comparisons.append(
            PeriodComparisonMetric(
                key=key,
                label=label,
                format=fmt,
                current_value=c_val if fmt == "currency" else Decimal(int(c_val)),
                previous_value=p_val if fmt == "currency" else Decimal(int(p_val)),
                delta=(c_val - p_val) if fmt == "currency" else Decimal(int(c_val - p_val)),
                change_pct=pct,
                baseline_note=note,
            )
        )

    # 2. Actionable Alerts (real DB state)
    alerts: list[BusinessAlert] = []
    out_of_stock_cnt = (
        db.scalar(
            select(func.count(Product.id)).where(
                Product.is_archived.is_(False), Product.stock_quantity <= 0
            )
        )
        or 0
    )
    if out_of_stock_cnt > 0:
        alerts.append(
            BusinessAlert(
                key="out_of_stock",
                severity="critical",
                title="Out-of-Stock Active Products",
                detail=f"{out_of_stock_cnt} active product(s) currently have zero stock on hand.",
                count=out_of_stock_cnt,
                action_label="Create Purchase Order",
                action_path="/purchases/new",
            )
        )

    low_stock_cnt = (
        db.scalar(
            select(func.count(Product.id)).where(
                Product.is_archived.is_(False),
                Product.stock_quantity > 0,
                Product.stock_quantity <= Product.min_stock_threshold,
            )
        )
        or 0
    )
    if low_stock_cnt > 0:
        alerts.append(
            BusinessAlert(
                key="low_stock",
                severity="warning",
                title="Low-Stock Replenishment Needed",
                detail=f"{low_stock_cnt} active product(s) are at or below minimum stock threshold.",
                count=low_stock_cnt,
                action_label="View Inventory Overview",
                action_path="/inventory",
            )
        )

    overdue_po_cnt = (
        db.scalar(
            select(func.count(Purchase.id)).where(
                Purchase.status.in_(["pending", "partially_received"]),
                Purchase.expected_date.is_not(None),
                Purchase.expected_date < date.today(),
            )
        )
        or 0
    )
    if overdue_po_cnt > 0:
        alerts.append(
            BusinessAlert(
                key="overdue_purchases",
                severity="warning",
                title="Overdue Purchase Orders",
                detail=f"{overdue_po_cnt} pending/partially received PO(s) are past expected delivery date.",
                count=overdue_po_cnt,
                action_label="Review Purchases",
                action_path="/purchases",
            )
        )

    unverified_pay_cnt = (
        db.scalar(
            select(func.count(Payment.id)).where(Payment.is_verified.is_(False))
        )
        or 0
    )
    if unverified_pay_cnt > 0:
        alerts.append(
            BusinessAlert(
                key="unverified_payments",
                severity="info",
                title="Unverified Electronic Payments",
                detail=f"{unverified_pay_cnt} electronic payment record(s) are awaiting manual verification.",
                count=unverified_pay_cnt,
                action_label="Inspect Invoices",
                action_path="/invoices",
            )
        )

    # 3. Stagnant Stock (active products with stock > 0 and 0 outflow in current window)
    outflow_pids_in_window = set(
        db.scalars(
            select(StockMovement.product_id)
            .where(
                StockMovement.quantity_delta < 0,
                StockMovement.created_at >= cur_start,
                StockMovement.created_at <= cur_end,
            )
            .distinct()
        ).all()
    )
    stocked_active = list(
        db.scalars(
            select(Product).where(
                Product.is_archived.is_(False),
                Product.stock_quantity > 0,
            )
        ).all()
    )
    stagnant_candidates = [p for p in stocked_active if p.id not in outflow_pids_in_window]
    last_outflow_map: dict[int, datetime] = {}
    if stagnant_candidates:
        cand_ids = [p.id for p in stagnant_candidates]
        last_rows = db.execute(
            select(StockMovement.product_id, func.max(StockMovement.created_at))
            .where(
                StockMovement.product_id.in_(cand_ids),
                StockMovement.quantity_delta < 0,
            )
            .group_by(StockMovement.product_id)
        ).all()
        last_outflow_map = {pid: ts for pid, ts in last_rows if ts is not None}

    stagnant_products = sorted(
        [
            StagnantStockItem(
                product_id=p.id,
                product_name=p.name,
                sku=p.sku,
                unit=p.unit,
                stock_quantity=_qty(p.stock_quantity),
                tied_up_cost_value=_money(Decimal(p.stock_quantity) * Decimal(p.purchase_price)),
                last_outflow_at=last_outflow_map.get(p.id),
            )
            for p in stagnant_candidates
        ],
        key=lambda r: r.tied_up_cost_value,
        reverse=True,
    )[:10]

    if stagnant_products:
        alerts.append(
            BusinessAlert(
                key="stagnant_stock",
                severity="info",
                title="Stagnant Stock Detected",
                detail=f"{len(stagnant_candidates)} stocked product(s) had zero outflow in the last {period}.",
                count=len(stagnant_candidates),
                action_label="Open Inventory Reports",
                action_path="/reports/inventory",
            )
        )

    # 4. Indicative Product Profitability & Return Rate (reusing Phase 16 COGS helper)
    cur_invoices = list(
        db.scalars(
            select(Invoice)
            .options(joinedload(Invoice.items).joinedload(InvoiceItem.product))
            .where(
                Invoice.status == "completed",
                Invoice.created_at >= cur_start,
                Invoice.created_at <= cur_end,
            )
        )
        .unique()
        .all()
    )
    cur_returns = list(
        db.scalars(
            select(SalesReturn)
            .options(
                joinedload(SalesReturn.invoice),
                joinedload(SalesReturn.items)
                .joinedload(SalesReturnItem.invoice_item)
                .joinedload(InvoiceItem.product),
            )
            .where(
                SalesReturn.status == "completed",
                SalesReturn.created_at >= cur_start,
                SalesReturn.created_at <= cur_end,
            )
        )
        .unique()
        .all()
    )

    relevant_pids: set[int] = set()
    for inv in cur_invoices:
        for it in inv.items:
            relevant_pids.add(it.product_id)
    for ret in cur_returns:
        for rit in ret.items:
            relevant_pids.add(rit.product_id)

    cost_lookup = _build_receipt_cost_lookup(db, relevant_pids)
    fallback_cost_items_count = 0
    prod_map: dict[int, dict] = {}

    named_customer_rev = Decimal("0.00")
    walk_in_rev = Decimal("0.00")
    customer_inv_counts: dict[int, int] = {}

    for inv in cur_invoices:
        if inv.customer_id is not None:
            named_customer_rev += Decimal(inv.total_amount)
            customer_inv_counts[inv.customer_id] = customer_inv_counts.get(inv.customer_id, 0) + 1
        else:
            walk_in_rev += Decimal(inv.total_amount)

        inv_sub = Decimal(inv.subtotal_amount)
        inv_order_disc = Decimal(inv.discount_amount)

        for it in inv.items:
            line_total = Decimal(it.line_total)
            prop_disc = (inv_order_disc * line_total / inv_sub) if inv_sub > 0 else Decimal("0.00")
            item_net_rev = line_total - prop_disc
            fb_price = Decimal(it.product.purchase_price) if it.product else Decimal("0.00")
            u_cost, used_fb = _historical_unit_cost(cost_lookup, it.product_id, inv.created_at, fb_price)
            if used_fb:
                fallback_cost_items_count += 1
            item_cogs = Decimal(it.quantity) * u_cost

            entry = prod_map.setdefault(
                it.product_id,
                {
                    "product_id": it.product_id,
                    "product_name": it.product_name_snapshot,
                    "product_sku": it.product_sku_snapshot,
                    "unit": it.unit_snapshot,
                    "is_archived": bool(it.product.is_archived) if it.product else False,
                    "qty_sold": Decimal("0.000"),
                    "qty_returned": Decimal("0.000"),
                    "net_rev": Decimal("0.00"),
                    "cogs": Decimal("0.00"),
                },
            )
            entry["qty_sold"] += Decimal(it.quantity)
            entry["net_rev"] += item_net_rev
            entry["cogs"] += item_cogs

    for ret in cur_returns:
        ret_sub = Decimal(ret.return_subtotal)
        ret_disc = Decimal(ret.order_discount_adjustment)
        orig_inv_ts = ret.invoice.created_at if ret.invoice else ret.created_at

        for rit in ret.items:
            line_ret = Decimal(rit.line_refund_subtotal)
            prop_disc = (ret_disc * line_ret / ret_sub) if ret_sub > 0 else Decimal("0.00")
            item_ret_rev = line_ret - prop_disc

            rev_cogs = Decimal("0.00")
            orig_prod = rit.invoice_item.product if rit.invoice_item else None
            if rit.restockable:
                fb_price = Decimal(orig_prod.purchase_price) if orig_prod else Decimal("0.00")
                u_cost, _ = _historical_unit_cost(cost_lookup, rit.product_id, orig_inv_ts, fb_price)
                rev_cogs = Decimal(rit.quantity_returned) * u_cost

            entry = prod_map.setdefault(
                rit.product_id,
                {
                    "product_id": rit.product_id,
                    "product_name": rit.product_name_snapshot,
                    "product_sku": rit.product_sku_snapshot,
                    "unit": rit.unit_snapshot,
                    "is_archived": bool(orig_prod.is_archived) if orig_prod else False,
                    "qty_sold": Decimal("0.000"),
                    "qty_returned": Decimal("0.000"),
                    "net_rev": Decimal("0.00"),
                    "cogs": Decimal("0.00"),
                },
            )
            entry["qty_returned"] += Decimal(rit.quantity_returned)
            entry["net_rev"] -= item_ret_rev
            entry["cogs"] -= rev_cogs

    profit_candidates: list[ProductProfitInsightRow] = []
    return_candidates: list[ProductReturnInsightRow] = []
    for e in prod_map.values():
        net_rev = _money(e["net_rev"])
        c = _money(e["cogs"])
        gp = _money(net_rev - c)
        if net_rev > 0:
            mpct = _money((gp / net_rev) * Decimal("100"))
            profit_candidates.append(
                ProductProfitInsightRow(
                    product_id=e["product_id"],
                    product_name=e["product_name"],
                    product_sku=e["product_sku"],
                    unit=e["unit"],
                    is_archived=e["is_archived"],
                    net_revenue_ex_tax=net_rev,
                    cogs=c,
                    gross_profit=gp,
                    margin_pct=mpct,
                )
            )
        if e["qty_returned"] > 0:
            q_sold = _qty(e["qty_sold"])
            q_ret = _qty(e["qty_returned"])
            ret_pct = _money((q_ret / q_sold) * Decimal("100")) if q_sold > 0 else Decimal("100.00")
            return_candidates.append(
                ProductReturnInsightRow(
                    product_id=e["product_id"],
                    product_name=e["product_name"],
                    product_sku=e["product_sku"],
                    unit=e["unit"],
                    quantity_sold=q_sold,
                    quantity_returned=q_ret,
                    return_rate_pct=ret_pct,
                )
            )

    top_profitable_products = sorted(
        profit_candidates, key=lambda r: (r.gross_profit, r.net_revenue_ex_tax), reverse=True
    )[:5]
    low_margin_products = sorted(
        profit_candidates, key=lambda r: (r.margin_pct, r.gross_profit)
    )[:5]
    high_return_products = sorted(
        return_candidates, key=lambda r: (r.quantity_returned, r.return_rate_pct), reverse=True
    )[:5]

    # 5. Supplier Spend Concentration in current window
    sup_rows = db.execute(
        select(
            Purchase.supplier_id,
            Purchase.supplier_name_snapshot,
            Supplier.is_archived,
            func.coalesce(
                func.sum(PurchaseReceiptItem.quantity_received * PurchaseReceiptItem.unit_cost),
                0,
            ),
        )
        .join(PurchaseReceipt, PurchaseReceiptItem.receipt_id == PurchaseReceipt.id)
        .join(Purchase, PurchaseReceipt.purchase_id == Purchase.id)
        .join(Supplier, Purchase.supplier_id == Supplier.id)
        .where(PurchaseReceipt.created_at >= cur_start, PurchaseReceipt.created_at <= cur_end)
        .group_by(Purchase.supplier_id, Purchase.supplier_name_snapshot, Supplier.is_archived)
    ).all()

    total_rec_sup = sum((Decimal(str(r[3])) for r in sup_rows), Decimal("0.00"))
    supplier_concentration = sorted(
        [
            SupplierConcentrationRow(
                supplier_id=r[0],
                supplier_name=r[1],
                is_archived=bool(r[2]),
                received_value=_money(r[3]),
                share_pct=(
                    _money((Decimal(str(r[3])) / total_rec_sup) * Decimal("100"))
                    if total_rec_sup > 0
                    else Decimal("0.00")
                ),
            )
            for r in sup_rows
        ],
        key=lambda r: r.received_value,
        reverse=True,
    )[:5]

    customer_activity = CustomerActivityInsight(
        named_customer_revenue=_money(named_customer_rev),
        walk_in_revenue=_money(walk_in_rev),
        active_named_customers=len(customer_inv_counts),
        repeat_customers_count=sum(1 for c in customer_inv_counts.values() if c >= 2),
    )

    has_sufficient_data = (
        cur_cnt > 0 or len(stocked_active) > 0 or cur_spend > 0
    )

    return BusinessInsightsResponse(
        period=period,
        current_from=cur_from,
        current_to=cur_to,
        previous_from=prev_from,
        previous_to=prev_to,
        has_sufficient_data=has_sufficient_data,
        comparisons=comparisons,
        alerts=alerts,
        stagnant_products=stagnant_products,
        top_profitable_products=top_profitable_products,
        low_margin_products=low_margin_products,
        high_return_products=high_return_products,
        supplier_concentration=supplier_concentration,
        customer_activity=customer_activity,
        fallback_cost_items_count=fallback_cost_items_count,
        cost_methodology="historical_weighted_avg_receipt_cost_with_product_cost_fallback",
        methodology_note=(
            f"Compares {cur_from.isoformat()}..{cur_to.isoformat()} against equal prior window "
            f"{prev_from.isoformat()}..{prev_to.isoformat()}. "
            "Profitability highlights reuse Phase 16's indicative historical weighted-average "
            "PurchaseReceiptItem cost (with Product.purchase_price fallback) and are not audited "
            "FIFO/LIFO accounting results."
        ),
    )
