from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.activity import router as activity_router
from app.api.routes.billing import router as billing_router
from app.api.routes.customers import router as customers_router
from app.api.routes.dashboard import router as dashboard_router
from app.api.routes.health import router as health_router
from app.api.routes.insights import router as insights_router
from app.api.routes.inventory import router as inventory_router
from app.api.routes.inventory_reports import router as inventory_reports_router
from app.api.routes.invoices import router as invoices_router
from app.api.routes.products import categories_router, products_router
from app.api.routes.purchase_profit_reports import router as purchase_profit_reports_router
from app.api.routes.purchases import router as purchases_router
from app.api.routes.sales_reports import router as sales_reports_router
from app.api.routes.sales_returns import router as sales_returns_router
from app.api.routes.settings import router as settings_router
from app.api.routes.stock_adjustments import router as stock_adjustments_router
from app.api.routes.stock_movements import router as stock_movements_router
from app.api.routes.suppliers import router as suppliers_router
from app.core.config import get_settings
from app.core.logging import configure_logging


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    configure_logging()
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        docs_url="/api/docs",
        redoc_url="/api/redoc",
        openapi_url="/api/openapi.json",
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(health_router, prefix="/api")
    application.include_router(dashboard_router, prefix="/api")
    application.include_router(products_router, prefix="/api")
    application.include_router(categories_router, prefix="/api")
    application.include_router(inventory_router, prefix="/api")
    application.include_router(stock_adjustments_router, prefix="/api")
    application.include_router(stock_movements_router, prefix="/api")
    application.include_router(suppliers_router, prefix="/api")
    application.include_router(purchases_router, prefix="/api")
    application.include_router(customers_router, prefix="/api")
    application.include_router(billing_router, prefix="/api")
    application.include_router(invoices_router, prefix="/api")
    application.include_router(sales_returns_router, prefix="/api")
    application.include_router(sales_reports_router, prefix="/api")
    application.include_router(inventory_reports_router, prefix="/api")
    application.include_router(purchase_profit_reports_router, prefix="/api")
    application.include_router(insights_router, prefix="/api")
    application.include_router(activity_router, prefix="/api")
    application.include_router(settings_router, prefix="/api")
    return application


app = create_app()
