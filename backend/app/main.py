from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi
from app.api import leaderboard
from app.api.billing import router as billing_router
# ROUTER IMPORTS
from app.routers import admin_users
from app.routers import security
from app.routers import audit_logs
from app.api.auth import router as auth_router
from app.api.documents import router as documents_router
from app.api.investigations import router as investigations_router
from app.api.rag import router as rag_router
from app.api.chat import router as chat_router
from app.api import analytics
from app.api.registration import router as registration_router
from app.database.postgres import create_tables
from app.api import daily_performance
from app.api import billing

# FASTAPI APPLICATION===================

app = FastAPI(
    title="Trustworthy Financial Investigation System",
    version="0.2.0",
    description=("AI-assisted financial investigation, evidence verification, ""provenance tracking, document intelligence, and human-review platform." ),
)

# DATABASE INITIALIZATION
# ============================================================

@app.on_event("startup")
def startup_event():
    create_tables()
    print("Database tables initialized successfully.")


# ============================================================
# HEALTH CHECK
# ============================================================

@app.get("/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "message": "Backend is connected",
        "service": "Trustworthy Financial Investigation System",
        "version": app.version,
    }


# ============================================================
# CORS CONFIGURATION
# ============================================================

ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
    "null",   # file:// বা Electron থেকে চালালে origin "null" হয়
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,

    # Supports localhost and 127.0.0.1 with different ports.
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",

    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[
        "Content-Disposition",
        "Content-Length",
        "Content-Type",
    ],
)


# ============================================================
# API ROUTES
# ============================================================

# Investigation management
app.include_router(investigations_router)

# Authentication and authorization
app.include_router(auth_router)

# Document upload, extraction and management
app.include_router(documents_router)

# RAG document retrieval
app.include_router(rag_router)

# AI chat and document analysis
app.include_router(chat_router)

# Risk analytics dashboard
app.include_router(analytics.router)

# Security monitoring
app.include_router(security.router)

# Audit logs
app.include_router(audit_logs.router)

# Admin user management
app.include_router(admin_users.router)
app.include_router(leaderboard.router)
app.include_router(daily_performance.router)

# Registration APIs
app.include_router( registration_router,prefix="/api",)
app.include_router(documents_router, prefix="/api")
app.include_router(billing.router)
app.include_router(billing_router)


# ============================================================
# CUSTOM OPENAPI CONFIGURATION
# ============================================================

def custom_openapi():

    if app.openapi_schema:
        return app.openapi_schema

    openapi_schema = get_openapi(
        title=app.title,
        version=app.version,
        description=app.description,
        routes=app.routes,
    )

    components = openapi_schema.get("components", {})
    schemas = components.get("schemas", {})

    for schema in schemas.values():

        if not isinstance(schema, dict):
            continue

        properties = schema.get("properties", {})

        if not isinstance(properties, dict):
            continue

        for property_schema in properties.values():

            if not isinstance(property_schema, dict):
                continue

            # Multiple file upload
            if property_schema.get("type") == "array":

                items = property_schema.get("items")

                if not isinstance(items, dict):
                    continue

                if (
                    items.get("type") == "string"
                    and items.get("contentMediaType")
                    == "application/octet-stream"
                ):
                    items.pop("contentMediaType", None)
                    items["format"] = "binary"

            # Single file upload
            elif (
                property_schema.get("type") == "string"
                and property_schema.get("contentMediaType")
                == "application/octet-stream"
            ):
                property_schema.pop("contentMediaType", None)
                property_schema["format"] = "binary"

    app.openapi_schema = openapi_schema

    return app.openapi_schema


# ============================================================
# REGISTER CUSTOM OPENAPI
# ============================================================

app.openapi = custom_openapi
