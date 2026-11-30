from datetime import date, datetime, time, timezone
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from app.models.invoice import Invoice, InvoiceItem, Payment
from app.models.sales_return import SalesReturn, SalesReturnItem
from app.schemas.invoice import PaymentMethodFilter
from app.schemas.sales_report import (
    CustomerSalesRow,
    PaymentMethodBreakdownRow,
    ProductSalesRow,
    SalesReportGroupBy,
    SalesReportResponse,
    SalesReportSortBy,
    SalesReportSummary,
    SalesTrendPoint,
    SortOrder,
)


def _money(value: object) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _qty(value: object) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


def get_sales_report(
    db: Session,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
    customer_id: int | None = None,
    product_id: int | None = None,
    payment_method: PaymentMethodFilter = "all",
    group_by: SalesReportGroupBy = "day",
    sort_by: SalesReportSortBy = "net_sales",
    sort_order: SortOrder = "desc",
) -> SalesReportResponse:
    """Compute authoritative sales, product, customer, trend, and payment reports."""
    inv_filters = [Invoice.status == "completed"]
    if date_from is not None:
        inv_filters.append(
            Invoice.created_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        )
    if date_to is not None:
        inv_filters.append(
            Invoice.created_at <= datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        )
    if customer_id is not None:
        inv_filters.append(Invoice.customer_id == customer_id)
    if payment_method != "all":
        inv_filters.append(
            exists(
                select(Payment.id).where(
                    Payment.invoice_id == Invoice.id,
                    Payment.payment_method == payment_method,
                )
            )
        )
    if product_id is not None:
        inv_filters.append(
            exists(
                select(InvoiceItem.id).where(
                    InvoiceItem.invoice_id == Invoice.id,
                    InvoiceItem.product_id == product_id,
                )
            )
        )

    matching_inv_ids_sub = select(Invoice.id).where(*inv_filters).subquery()

    # 1. Summary
    inv_agg = db.execute(
        select(
            func.count(Invoice.id),
            func.coalesce(func.sum(Invoice.total_amount), 0),
            func.coalesce(func.sum(Invoice.discount_amount), 0),
            func.coalesce(func.sum(Invoice.tax_amount), 0),
        ).where(Invoice.id.in_(select(matching_inv_ids_sub.c.id)))
    ).one()

    total_invoices = int(inv_agg[0] or 0)
    gross_sales = _money(inv_agg[1])
    order_discounts = _money(inv_agg[2])
    total_tax = _money(inv_agg[3])

    item_filters = [InvoiceItem.invoice_id.in_(select(matching_inv_ids_sub.c.id))]
    if product_id is not None:
        item_filters.append(InvoiceItem.product_id == product_id)

    item_agg = db.execute(
        select(
            func.coalesce(func.sum(InvoiceItem.quantity), 0),
            func.coalesce(func.sum(InvoiceItem.discount_amount), 0),
        ).where(*item_filters)
    ).one()
    total_qty_sold = _qty(item_agg[0])
    line_discounts = _money(item_agg[1])
    total_discounts = _money(order_discounts + line_discounts)

    ret_filters = [SalesReturn.invoice_id.in_(select(matching_inv_ids_sub.c.id))]
    total_returns = _money(
        db.scalar(
            select(func.coalesce(func.sum(SalesReturn.total_return_amount), 0)).where(
                *ret_filters
            )
        )
    )

    ret_item_filters = [
        SalesReturn.invoice_id.in_(select(matching_inv_ids_sub.c.id)),
    ]
    if product_id is not None:
        ret_item_filters.append(SalesReturnItem.product_id == product_id)

    total_qty_returned = _qty(
        db.scalar(
            select(func.coalesce(func.sum(SalesReturnItem.quantity_returned), 0))
            .join(SalesReturn, SalesReturnItem.sales_return_id == SalesReturn.id)
            .where(*ret_item_filters)
        )
    )

    net_sales = _money(gross_sales - total_returns)
    avg_invoice = (
        _money(gross_sales / Decimal(total_invoices))
        if total_invoices > 0
        else Decimal("0.00")
    )

    summary = SalesReportSummary(
        gross_sales=gross_sales,
        total_discounts=total_discounts,
        total_tax=total_tax,
        total_returns=total_returns,
        net_sales=net_sales,
        total_invoices=total_invoices,
        average_invoice_value=avg_invoice,
        total_quantity_sold=total_qty_sold,
        total_quantity_returned=total_qty_returned,
    )

    # 2. Sales Trend
    trunc_unit = "day" if group_by == "day" else "week" if group_by == "week" else "month"
    inv_bucket = func.date_trunc(trunc_unit, Invoice.created_at)
    inv_trend_rows = db.execute(
        select(
            inv_bucket.label("bucket"),
            func.coalesce(func.sum(Invoice.total_amount), 0).label("gross"),
            func.count(Invoice.id).label("cnt"),
        )
        .where(Invoice.id.in_(select(matching_inv_ids_sub.c.id)))
        .group_by(inv_bucket)
        .order_by(inv_bucket.asc())
    ).all()

    ret_bucket = func.date_trunc(trunc_unit, SalesReturn.created_at)
    ret_trend_rows = db.execute(
        select(
            ret_bucket.label("bucket"),
            func.coalesce(func.sum(SalesReturn.total_return_amount), 0).label("ret_amt"),
        )
        .where(*ret_filters)
        .group_by(ret_bucket)
    ).all()
    ret_by_bucket = {
        str(row.bucket.date()): _money(row.ret_amt) for row in ret_trend_rows if row.bucket
    }

    trend_map: dict[str, SalesTrendPoint] = {}
    for row in inv_trend_rows:
        if not row.bucket:
            continue
        label = str(row.bucket.date())
        g = _money(row.gross)
        r = ret_by_bucket.get(label, Decimal("0.00"))
        trend_map[label] = SalesTrendPoint(
            period_label=label,
            gross_sales=g,
            returns_amount=r,
            net_sales=_money(g - r),
            invoice_count=int(row.cnt or 0),
        )
    trend = [trend_map[k] for k in sorted(trend_map.keys())]

    # 3. Sales by Product
    prod_rows = db.execute(
        select(
            InvoiceItem.product_id,
            func.max(InvoiceItem.product_name_snapshot).label("name"),
            func.max(InvoiceItem.product_sku_snapshot).label("sku"),
            func.max(InvoiceItem.unit_snapshot).label("unit"),
            func.coalesce(func.sum(InvoiceItem.quantity), 0).label("qty_sold"),
            func.coalesce(func.sum(InvoiceItem.line_total), 0).label("gross"),
        )
        .where(*item_filters)
        .group_by(InvoiceItem.product_id)
    ).all()

    prod_ret_rows = db.execute(
        select(
            SalesReturnItem.product_id,
            func.coalesce(func.sum(SalesReturnItem.quantity_returned), 0).label("qty_ret"),
            func.coalesce(func.sum(SalesReturnItem.line_refund_subtotal), 0).label("ret_amt"),
        )
        .join(SalesReturn, SalesReturnItem.sales_return_id == SalesReturn.id)
        .where(*ret_item_filters)
        .group_by(SalesReturnItem.product_id)
    ).all()
    prod_ret_map = {
        row.product_id: (_qty(row.qty_ret), _money(row.ret_amt)) for row in prod_ret_rows
    }

    by_product: list[ProductSalesRow] = []
    for row in prod_rows:
        q_ret, r_amt = prod_ret_map.get(row.product_id, (Decimal("0.000"), Decimal("0.00")))
        g_amt = _money(row.gross)
        by_product.append(
            ProductSalesRow(
                product_id=row.product_id,
                product_name=row.name,
                product_sku=row.sku,
                unit=row.unit,
                quantity_sold=_qty(row.qty_sold),
                gross_sales=g_amt,
                quantity_returned=q_ret,
                return_amount=r_amt,
                net_sales=_money(g_amt - r_amt),
            )
        )

    reverse = sort_order == "desc"
    by_product.sort(key=lambda r: getattr(r, sort_by), reverse=reverse)

    # 4. Sales by Customer
    cust_rows = db.execute(
        select(
            Invoice.customer_id,
            func.max(Invoice.customer_name_snapshot).label("name"),
            func.count(Invoice.id).label("cnt"),
            func.coalesce(func.sum(Invoice.total_amount), 0).label("gross"),
        )
        .where(Invoice.id.in_(select(matching_inv_ids_sub.c.id)))
        .group_by(Invoice.customer_id)
    ).all()

    cust_ret_rows = db.execute(
        select(
            SalesReturn.customer_id,
            func.coalesce(func.sum(SalesReturn.total_return_amount), 0).label("ret_amt"),
        )
        .where(*ret_filters)
        .group_by(SalesReturn.customer_id)
    ).all()
    cust_ret_map = {row.customer_id: _money(row.ret_amt) for row in cust_ret_rows}

    by_customer: list[CustomerSalesRow] = []
    for row in cust_rows:
        cnt = int(row.cnt or 0)
        g_amt = _money(row.gross)
        r_amt = cust_ret_map.get(row.customer_id, Decimal("0.00"))
        by_customer.append(
            CustomerSalesRow(
                customer_id=row.customer_id,
                customer_name=row.name,
                invoice_count=cnt,
                gross_sales=g_amt,
                return_amount=r_amt,
                net_sales=_money(g_amt - r_amt),
                average_invoice_value=_money(g_amt / Decimal(cnt)) if cnt > 0 else Decimal("0.00"),
            )
        )
    by_customer.sort(key=lambda c: c.net_sales, reverse=True)

    # 5. Payment Method Breakdown
    pay_filters = [Payment.invoice_id.in_(select(matching_inv_ids_sub.c.id))]
    if payment_method != "all":
        pay_filters.append(Payment.payment_method == payment_method)

    pay_rows = db.execute(
        select(
            Payment.payment_method,
            func.count(Payment.id).label("cnt"),
            func.coalesce(func.sum(Payment.amount), 0).label("amt"),
            func.count(Payment.id).filter(Payment.is_verified.is_(True)).label("verified"),
            func.count(Payment.id).filter(Payment.is_verified.is_(False)).label("unverified"),
        )
        .where(*pay_filters)
        .group_by(Payment.payment_method)
        .order_by(func.sum(Payment.amount).desc())
    ).all()

    by_payment_method = [
        PaymentMethodBreakdownRow(
            payment_method=row.payment_method,
            payment_count=int(row.cnt or 0),
            total_amount=_money(row.amt),
            verified_count=int(row.verified or 0),
            unverified_count=int(row.unverified or 0),
        )
        for row in pay_rows
    ]

    return SalesReportResponse(
        summary=summary,
        trend=trend,
        by_product=by_product,
        by_customer=by_customer,
        by_payment_method=by_payment_method,
    )
