from bisect import bisect_right
from datetime import date, datetime, time, timezone
from decimal import Decimal, ROUND_HALF_UP
import math

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models.invoice import Invoice, InvoiceItem
from app.models.product import Product
from app.models.purchase import Purchase, PurchaseItem, PurchaseReceipt, PurchaseReceiptItem
from app.models.sales_return import SalesReturn, SalesReturnItem
from app.models.supplier import Supplier
from app.schemas.purchase_profit_report import (
    ProductProfitabilityRow,
    ProfitSummary,
    ProfitTrendPoint,
    PurchaseProfitReportResponse,
    PurchaseStatusBreakdownRow,
    PurchaseStatusFilter,
    PurchaseSummary,
    PurchaseTrendPoint,
    ProfitSortBy,
    ReportGroupBy,
    SortOrder,
    SupplierSpendRow,
)


def _money(value: object) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _qty(value: object) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


def _period_key(dt_or_date: date | datetime, group_by: ReportGroupBy) -> str:
    d = dt_or_date.date() if isinstance(dt_or_date, datetime) else dt_or_date
    if group_by == "month":
        return d.replace(day=1).isoformat()
    if group_by == "week":
        # Monday of the ISO week, matching PostgreSQL date_trunc('week', ...)
        from datetime import timedelta

        return (d - timedelta(days=d.weekday())).isoformat()
    return d.isoformat()


def _build_receipt_cost_lookup(
    db: Session, product_ids: set[int]
) -> dict[int, tuple[list[datetime], list[Decimal], list[Decimal]]]:
    """Build prefix sums of (timestamps, cum_qty, cum_cost) per product_id."""
    if not product_ids:
        return {}

    rows = db.execute(
        select(
            PurchaseReceiptItem.product_id,
            PurchaseReceipt.created_at,
            PurchaseReceiptItem.quantity_received,
            PurchaseReceiptItem.unit_cost,
        )
        .join(PurchaseReceipt, PurchaseReceiptItem.receipt_id == PurchaseReceipt.id)
        .where(PurchaseReceiptItem.product_id.in_(product_ids))
        .order_by(PurchaseReceipt.created_at.asc(), PurchaseReceiptItem.id.asc())
    ).all()

    lookup: dict[int, tuple[list[datetime], list[Decimal], list[Decimal]]] = {}
    for pid, rec_at, q_rec, u_cost in rows:
        ts_list, qty_list, cost_list = lookup.setdefault(pid, ([], [], []))
        prev_q = qty_list[-1] if qty_list else Decimal("0")
        prev_c = cost_list[-1] if cost_list else Decimal("0")
        q = Decimal(str(q_rec))
        c = q * Decimal(str(u_cost))
        ts_list.append(rec_at)
        qty_list.append(prev_q + q)
        cost_list.append(prev_c + c)
    return lookup


def _historical_unit_cost(
    lookup: dict[int, tuple[list[datetime], list[Decimal], list[Decimal]]],
    product_id: int,
    sale_ts: datetime,
    fallback_price: Decimal,
) -> tuple[Decimal, bool]:
    """Return (weighted_avg_unit_cost_up_to_sale_ts, used_fallback)."""
    entry = lookup.get(product_id)
    if not entry:
        return fallback_price, True

    ts_list, qty_list, cost_list = entry
    idx = bisect_right(ts_list, sale_ts) - 1
    if idx < 0 or qty_list[idx] <= 0:
        return fallback_price, True

    return (cost_list[idx] / qty_list[idx]), False


def get_purchase_profit_report(
    db: Session,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
    supplier_id: int | None = None,
    product_id: int | None = None,
    purchase_status: PurchaseStatusFilter = "all",
    group_by: ReportGroupBy = "day",
    sort_by: ProfitSortBy = "gross_profit",
    sort_order: SortOrder = "desc",
    page: int = 1,
    page_size: int = 20,
) -> PurchaseProfitReportResponse:
    """Compute read-only Purchase & Profit reports using historical records."""
    # =========================================================================
    # 1. PURCHASE REPORTS
    #    - Purchase orders & status counts use Purchase.purchase_date
    #    - Purchase receipts & received values use PurchaseReceipt.created_at
    # =========================================================================
    po_filters: list = []
    if date_from is not None:
        po_filters.append(Purchase.purchase_date >= date_from)
    if date_to is not None:
        po_filters.append(Purchase.purchase_date <= date_to)
    if supplier_id is not None:
        po_filters.append(Purchase.supplier_id == supplier_id)
    if purchase_status != "all":
        po_filters.append(Purchase.status == purchase_status)
    if product_id is not None:
        po_filters.append(
            Purchase.id.in_(
                select(PurchaseItem.purchase_id).where(
                    PurchaseItem.product_id == product_id
                )
            )
        )

    matched_pos = list(
        db.scalars(
            select(Purchase)
            .options(joinedload(Purchase.items), joinedload(Purchase.supplier))
            .where(*po_filters)
        )
        .unique()
        .all()
    )

    rec_filters: list = []
    if date_from is not None:
        rec_filters.append(
            PurchaseReceipt.created_at
            >= datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        )
    if date_to is not None:
        rec_filters.append(
            PurchaseReceipt.created_at
            <= datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        )
    if supplier_id is not None:
        rec_filters.append(Purchase.supplier_id == supplier_id)
    if purchase_status != "all":
        rec_filters.append(Purchase.status == purchase_status)
    if product_id is not None:
        rec_filters.append(PurchaseReceiptItem.product_id == product_id)

    receipt_rows = db.execute(
        select(
            PurchaseReceipt.created_at,
            Purchase.supplier_id,
            Purchase.supplier_name_snapshot,
            Supplier.is_archived,
            Purchase.status,
            PurchaseReceiptItem.quantity_received,
            PurchaseReceiptItem.unit_cost,
        )
        .join(PurchaseReceipt, PurchaseReceiptItem.receipt_id == PurchaseReceipt.id)
        .join(Purchase, PurchaseReceipt.purchase_id == Purchase.id)
        .join(Supplier, Purchase.supplier_id == Supplier.id)
        .where(*rec_filters)
    ).all()

    total_purchases = len(matched_pos)
    pending_count = 0
    partially_received_count = 0
    received_count = 0
    cancelled_count = 0
    total_ordered_amount = Decimal("0.00")
    pending_unreceived_value = Decimal("0.00")
    cancelled_amount = Decimal("0.00")

    po_trend_map: dict[str, dict] = {}
    supplier_map: dict[int, dict] = {}
    status_map: dict[str, dict] = {}

    for po in matched_pos:
        if po.status == "pending":
            pending_count += 1
        elif po.status == "partially_received":
            partially_received_count += 1
        elif po.status == "received":
            received_count += 1
        elif po.status == "cancelled":
            cancelled_count += 1

        if product_id is not None:
            relevant_items = [it for it in po.items if it.product_id == product_id]
            po_ordered = sum((Decimal(it.line_total) for it in relevant_items), Decimal("0.00"))
        else:
            relevant_items = po.items
            po_ordered = Decimal(po.total_amount)

        if po.status == "cancelled":
            cancelled_amount += po_ordered
        else:
            total_ordered_amount += po_ordered

        if po.status in ("pending", "partially_received"):
            for it in relevant_items:
                rem = max(Decimal("0.000"), Decimal(it.ordered_quantity) - Decimal(it.received_quantity))
                pending_unreceived_value += rem * Decimal(it.unit_cost)

        # Trend bucket by Purchase.purchase_date
        p_key = _period_key(po.purchase_date, group_by)
        if p_key not in po_trend_map:
            po_trend_map[p_key] = {
                "ordered_amount": Decimal("0.00"),
                "received_value": Decimal("0.00"),
                "purchase_count": 0,
            }
        po_trend_map[p_key]["purchase_count"] += 1
        if po.status != "cancelled":
            po_trend_map[p_key]["ordered_amount"] += po_ordered

        # Supplier map
        s_entry = supplier_map.setdefault(
            po.supplier_id,
            {
                "supplier_id": po.supplier_id,
                "supplier_name": po.supplier_name_snapshot,
                "is_archived": bool(po.supplier.is_archived) if po.supplier else False,
                "purchase_count": 0,
                "ordered_amount": Decimal("0.00"),
                "received_value": Decimal("0.00"),
                "pending_count": 0,
                "partially_received_count": 0,
                "received_count": 0,
                "cancelled_count": 0,
            },
        )
        s_entry["purchase_count"] += 1
        if po.status != "cancelled":
            s_entry["ordered_amount"] += po_ordered
        if po.status == "pending":
            s_entry["pending_count"] += 1
        elif po.status == "partially_received":
            s_entry["partially_received_count"] += 1
        elif po.status == "received":
            s_entry["received_count"] += 1
        elif po.status == "cancelled":
            s_entry["cancelled_count"] += 1

        # Status map
        st_entry = status_map.setdefault(
            po.status,
            {
                "status": po.status,
                "purchase_count": 0,
                "ordered_amount": Decimal("0.00"),
                "received_value": Decimal("0.00"),
            },
        )
        st_entry["purchase_count"] += 1
        st_entry["ordered_amount"] += po_ordered

    total_received_value = Decimal("0.00")
    for rec_at, sup_id, sup_name, sup_archived, po_status, q_rec, u_cost in receipt_rows:
        rec_val = Decimal(str(q_rec)) * Decimal(str(u_cost))
        total_received_value += rec_val

        # Trend bucket by PurchaseReceipt.created_at
        r_key = _period_key(rec_at, group_by)
        if r_key not in po_trend_map:
            po_trend_map[r_key] = {
                "ordered_amount": Decimal("0.00"),
                "received_value": Decimal("0.00"),
                "purchase_count": 0,
            }
        po_trend_map[r_key]["received_value"] += rec_val

        s_entry = supplier_map.setdefault(
            sup_id,
            {
                "supplier_id": sup_id,
                "supplier_name": sup_name,
                "is_archived": bool(sup_archived),
                "purchase_count": 0,
                "ordered_amount": Decimal("0.00"),
                "received_value": Decimal("0.00"),
                "pending_count": 0,
                "partially_received_count": 0,
                "received_count": 0,
                "cancelled_count": 0,
            },
        )
        s_entry["received_value"] += rec_val

        st_entry = status_map.setdefault(
            po_status,
            {
                "status": po_status,
                "purchase_count": 0,
                "ordered_amount": Decimal("0.00"),
                "received_value": Decimal("0.00"),
            },
        )
        st_entry["received_value"] += rec_val

    purchase_summary = PurchaseSummary(
        total_purchases=total_purchases,
        pending_count=pending_count,
        partially_received_count=partially_received_count,
        received_count=received_count,
        cancelled_count=cancelled_count,
        total_ordered_amount=_money(total_ordered_amount),
        total_received_value=_money(total_received_value),
        pending_unreceived_value=_money(pending_unreceived_value),
        cancelled_amount=_money(cancelled_amount),
    )

    purchase_trend = [
        PurchaseTrendPoint(
            period_label=k,
            ordered_amount=_money(v["ordered_amount"]),
            received_value=_money(v["received_value"]),
            purchase_count=v["purchase_count"],
        )
        for k, v in sorted(po_trend_map.items(), key=lambda x: x[0])
    ]

    supplier_breakdown = sorted(
        [
            SupplierSpendRow(
                supplier_id=v["supplier_id"],
                supplier_name=v["supplier_name"],
                is_archived=v["is_archived"],
                purchase_count=v["purchase_count"],
                ordered_amount=_money(v["ordered_amount"]),
                received_value=_money(v["received_value"]),
                pending_count=v["pending_count"],
                partially_received_count=v["partially_received_count"],
                received_count=v["received_count"],
                cancelled_count=v["cancelled_count"],
            )
            for v in supplier_map.values()
        ],
        key=lambda r: (r.received_value, r.ordered_amount),
        reverse=True,
    )

    status_order = {"pending": 0, "partially_received": 1, "received": 2, "cancelled": 3}
    status_breakdown = sorted(
        [
            PurchaseStatusBreakdownRow(
                status=v["status"],
                purchase_count=v["purchase_count"],
                ordered_amount=_money(v["ordered_amount"]),
                received_value=_money(v["received_value"]),
            )
            for v in status_map.values()
        ],
        key=lambda r: status_order.get(r.status, 99),
    )

    # =========================================================================
    # 2. PROFIT ANALYSIS
    #    - Sales & Gross COGS use Invoice.created_at
    #    - Returns & Restockable COGS reversals use SalesReturn.created_at
    #    - Note: supplier_id & purchase_status filters apply ONLY to Purchases.
    # =========================================================================
    inv_filters = [Invoice.status == "completed"]
    if date_from is not None:
        inv_filters.append(
            Invoice.created_at
            >= datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        )
    if date_to is not None:
        inv_filters.append(
            Invoice.created_at
            <= datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        )

    matched_invoices = list(
        db.scalars(
            select(Invoice)
            .options(joinedload(Invoice.items).joinedload(InvoiceItem.product))
            .where(*inv_filters)
        )
        .unique()
        .all()
    )

    ret_filters = [SalesReturn.status == "completed"]
    if date_from is not None:
        ret_filters.append(
            SalesReturn.created_at
            >= datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        )
    if date_to is not None:
        ret_filters.append(
            SalesReturn.created_at
            <= datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        )

    matched_returns = list(
        db.scalars(
            select(SalesReturn)
            .options(
                joinedload(SalesReturn.invoice),
                joinedload(SalesReturn.items).joinedload(SalesReturnItem.invoice_item).joinedload(InvoiceItem.product),
            )
            .where(*ret_filters)
        )
        .unique()
        .all()
    )

    # Gather all product IDs needed for historical receipt cost lookup
    relevant_pids: set[int] = set()
    for inv in matched_invoices:
        for it in inv.items:
            if product_id is None or it.product_id == product_id:
                relevant_pids.add(it.product_id)
    for ret in matched_returns:
        for rit in ret.items:
            if product_id is None or rit.product_id == product_id:
                relevant_pids.add(rit.product_id)

    cost_lookup = _build_receipt_cost_lookup(db, relevant_pids)

    gross_sales_incl_tax = Decimal("0.00")
    total_discounts = Decimal("0.00")
    total_tax = Decimal("0.00")
    gross_rev_ex_tax = Decimal("0.00")
    gross_cogs = Decimal("0.00")
    fallback_cost_items_count = 0

    profit_trend_map: dict[str, dict] = {}
    prod_profit_map: dict[int, dict] = {}

    for inv in matched_invoices:
        inv_sub = Decimal(inv.subtotal_amount)
        inv_order_disc = Decimal(inv.discount_amount)
        inv_tax_rate = Decimal(inv.tax_rate)
        p_key = _period_key(inv.created_at, group_by)
        pt = profit_trend_map.setdefault(
            p_key,
            {"net_revenue_ex_tax": Decimal("0.00"), "cogs": Decimal("0.00")},
        )

        # If not filtering by product, we can still aggregate exact invoice-level totals
        # while distributing proportional order discount to each item for product breakdown.
        if product_id is None:
            gross_sales_incl_tax += Decimal(inv.total_amount)
            total_discounts += inv_order_disc
            total_tax += Decimal(inv.tax_amount)
            gross_rev_ex_tax += inv_sub - inv_order_disc

        for it in inv.items:
            if product_id is not None and it.product_id != product_id:
                continue

            line_total = Decimal(it.line_total)
            line_disc = Decimal(it.discount_amount)
            prop_order_disc = (
                (inv_order_disc * line_total / inv_sub) if inv_sub > 0 else Decimal("0.00")
            )
            item_net_ex_tax = line_total - prop_order_disc

            if product_id is not None:
                item_tax = item_net_ex_tax * inv_tax_rate / Decimal("100")
                gross_sales_incl_tax += item_net_ex_tax + item_tax
                total_discounts += line_disc + prop_order_disc
                total_tax += item_tax
                gross_rev_ex_tax += item_net_ex_tax
            else:
                total_discounts += line_disc

            fallback_p = Decimal(it.product.purchase_price) if it.product else Decimal("0.00")
            u_cost, used_fb = _historical_unit_cost(
                cost_lookup, it.product_id, inv.created_at, fallback_p
            )
            if used_fb:
                fallback_cost_items_count += 1
            item_cogs = Decimal(it.quantity) * u_cost
            gross_cogs += item_cogs

            pt["net_revenue_ex_tax"] += item_net_ex_tax
            pt["cogs"] += item_cogs

            pp = prod_profit_map.setdefault(
                it.product_id,
                {
                    "product_id": it.product_id,
                    "product_name": it.product_name_snapshot,
                    "product_sku": it.product_sku_snapshot,
                    "unit": it.unit_snapshot,
                    "is_archived": bool(it.product.is_archived) if it.product else False,
                    "quantity_sold": Decimal("0.000"),
                    "quantity_returned": Decimal("0.000"),
                    "net_revenue_ex_tax": Decimal("0.00"),
                    "cogs": Decimal("0.00"),
                },
            )
            pp["quantity_sold"] += Decimal(it.quantity)
            pp["net_revenue_ex_tax"] += item_net_ex_tax
            pp["cogs"] += item_cogs

    sales_returns_amount = Decimal("0.00")
    ret_rev_ex_tax = Decimal("0.00")
    returned_restockable_cogs = Decimal("0.00")

    for ret in matched_returns:
        ret_sub = Decimal(ret.return_subtotal)
        ret_order_disc_adj = Decimal(ret.order_discount_adjustment)
        orig_inv = ret.invoice
        orig_inv_ts = orig_inv.created_at if orig_inv else ret.created_at
        orig_tax_rate = Decimal(orig_inv.tax_rate) if orig_inv else Decimal("0.00")
        p_key = _period_key(ret.created_at, group_by)
        pt = profit_trend_map.setdefault(
            p_key,
            {"net_revenue_ex_tax": Decimal("0.00"), "cogs": Decimal("0.00")},
        )

        if product_id is None:
            sales_returns_amount += Decimal(ret.total_return_amount)
            ret_rev_ex_tax += ret_sub - ret_order_disc_adj

        for rit in ret.items:
            if product_id is not None and rit.product_id != product_id:
                continue

            line_ret_sub = Decimal(rit.line_refund_subtotal)
            prop_ret_order_disc = (
                (ret_order_disc_adj * line_ret_sub / ret_sub)
                if ret_sub > 0
                else Decimal("0.00")
            )
            item_ret_ex_tax = line_ret_sub - prop_ret_order_disc

            if product_id is not None:
                item_ret_tax = item_ret_ex_tax * orig_tax_rate / Decimal("100")
                sales_returns_amount += item_ret_ex_tax + item_ret_tax
                ret_rev_ex_tax += item_ret_ex_tax

            rev_cogs = Decimal("0.00")
            if rit.restockable:
                orig_prod = rit.invoice_item.product if rit.invoice_item else None
                fallback_p = Decimal(orig_prod.purchase_price) if orig_prod else Decimal("0.00")
                u_cost, _ = _historical_unit_cost(
                    cost_lookup, rit.product_id, orig_inv_ts, fallback_p
                )
                rev_cogs = Decimal(rit.quantity_returned) * u_cost
                returned_restockable_cogs += rev_cogs

            pt["net_revenue_ex_tax"] -= item_ret_ex_tax
            pt["cogs"] -= rev_cogs

            orig_prod = rit.invoice_item.product if rit.invoice_item else None
            pp = prod_profit_map.setdefault(
                rit.product_id,
                {
                    "product_id": rit.product_id,
                    "product_name": rit.product_name_snapshot,
                    "product_sku": rit.product_sku_snapshot,
                    "unit": rit.unit_snapshot,
                    "is_archived": bool(orig_prod.is_archived) if orig_prod else False,
                    "quantity_sold": Decimal("0.000"),
                    "quantity_returned": Decimal("0.000"),
                    "net_revenue_ex_tax": Decimal("0.00"),
                    "cogs": Decimal("0.00"),
                },
            )
            pp["quantity_returned"] += Decimal(rit.quantity_returned)
            pp["net_revenue_ex_tax"] -= item_ret_ex_tax
            pp["cogs"] -= rev_cogs

    net_sales_incl_tax = _money(gross_sales_incl_tax - sales_returns_amount)
    net_revenue_ex_tax = _money(gross_rev_ex_tax - ret_rev_ex_tax)
    net_cogs = _money(gross_cogs - returned_restockable_cogs)
    gross_profit = _money(net_revenue_ex_tax - net_cogs)
    gross_profit_margin_pct = (
        _money((gross_profit / net_revenue_ex_tax) * Decimal("100"))
        if net_revenue_ex_tax > 0
        else Decimal("0.00")
    )

    profit_summary = ProfitSummary(
        gross_sales_incl_tax=_money(gross_sales_incl_tax),
        total_discounts=_money(total_discounts),
        total_tax=_money(total_tax),
        sales_returns_amount=_money(sales_returns_amount),
        net_sales_incl_tax=net_sales_incl_tax,
        net_revenue_ex_tax=net_revenue_ex_tax,
        gross_cogs=_money(gross_cogs),
        returned_restockable_cogs=_money(returned_restockable_cogs),
        net_cogs=net_cogs,
        gross_profit=gross_profit,
        gross_profit_margin_pct=gross_profit_margin_pct,
        fallback_cost_items_count=fallback_cost_items_count,
        cost_methodology="historical_weighted_avg_receipt_cost_with_product_cost_fallback",
        methodology_note=(
            "Period-based management estimate: sales and gross COGS use Invoice.created_at; "
            "returns and restockable COGS reversals use SalesReturn.created_at. "
            "Net Revenue (Ex-Tax) excludes pass-through tax and deducts line/order discounts. "
            "COGS uses historical weighted-average PurchaseReceiptItem cost up to each sale timestamp, "
            "falling back to Product.purchase_price when no prior receipt exists. "
            "Non-restockable returns reduce revenue without reversing COGS."
        ),
    )

    profit_trend: list[ProfitTrendPoint] = []
    for k, v in sorted(profit_trend_map.items(), key=lambda x: x[0]):
        rev = _money(v["net_revenue_ex_tax"])
        c = _money(v["cogs"])
        gp = _money(rev - c)
        mpct = _money((gp / rev) * Decimal("100")) if rev > 0 else Decimal("0.00")
        profit_trend.append(
            ProfitTrendPoint(
                period_label=k,
                net_revenue_ex_tax=rev,
                cogs=c,
                gross_profit=gp,
                margin_pct=mpct,
            )
        )

    all_product_profit_rows: list[ProductProfitabilityRow] = []
    for pp in prod_profit_map.values():
        rev = _money(pp["net_revenue_ex_tax"])
        c = _money(pp["cogs"])
        gp = _money(rev - c)
        mpct = _money((gp / rev) * Decimal("100")) if rev > 0 else Decimal("0.00")
        q_sold = _qty(pp["quantity_sold"])
        q_ret = _qty(pp["quantity_returned"])
        all_product_profit_rows.append(
            ProductProfitabilityRow(
                product_id=pp["product_id"],
                product_name=pp["product_name"],
                product_sku=pp["product_sku"],
                unit=pp["unit"],
                is_archived=pp["is_archived"],
                quantity_sold=q_sold,
                quantity_returned=q_ret,
                net_quantity=_qty(q_sold - q_ret),
                net_revenue_ex_tax=rev,
                cogs=c,
                gross_profit=gp,
                margin_pct=mpct,
            )
        )

    reverse = sort_order == "desc"
    if sort_by == "net_revenue":
        all_product_profit_rows.sort(
            key=lambda r: (r.net_revenue_ex_tax, r.product_name.lower()), reverse=reverse
        )
    elif sort_by == "margin_pct":
        all_product_profit_rows.sort(
            key=lambda r: (r.margin_pct, r.gross_profit), reverse=reverse
        )
    elif sort_by == "cogs":
        all_product_profit_rows.sort(
            key=lambda r: (r.cogs, r.product_name.lower()), reverse=reverse
        )
    elif sort_by == "quantity_sold":
        all_product_profit_rows.sort(
            key=lambda r: (r.quantity_sold, r.product_name.lower()), reverse=reverse
        )
    elif sort_by == "product_name":
        all_product_profit_rows.sort(key=lambda r: r.product_name.lower(), reverse=reverse)
    else:
        all_product_profit_rows.sort(
            key=lambda r: (r.gross_profit, r.net_revenue_ex_tax), reverse=reverse
        )

    product_profit_total = len(all_product_profit_rows)
    product_profit_total_pages = (
        max(1, math.ceil(product_profit_total / page_size)) if product_profit_total else 1
    )
    safe_page = min(page, product_profit_total_pages)
    start_idx = (safe_page - 1) * page_size
    paginated_profit_rows = all_product_profit_rows[start_idx : start_idx + page_size]

    return PurchaseProfitReportResponse(
        purchase_summary=purchase_summary,
        purchase_trend=purchase_trend,
        supplier_breakdown=supplier_breakdown,
        status_breakdown=status_breakdown,
        profit_summary=profit_summary,
        profit_trend=profit_trend,
        product_profitability=paginated_profit_rows,
        product_profit_total=product_profit_total,
        product_profit_page=safe_page,
        product_profit_page_size=page_size,
        product_profit_total_pages=product_profit_total_pages,
    )
