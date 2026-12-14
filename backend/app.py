import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
from pymongo import MongoClient
from pymongo.errors import DuplicateKeyError, PyMongoError
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import account, admin, auth, catalog, orders
from .common import DB, reply
from .seed import seed

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "frontend" / "dist"
UPLOADS = Path(os.environ.get("QUICKBITE_UPLOAD_DIR", ROOT / "uploads"))
LOCAL_HOSTS = ("127.0.0.1", "localhost")


@asynccontextmanager
async def lifespan(app):
    uri = os.environ.get("QUICKBITE_MONGODB_URI", "mongodb://127.0.0.1:27017")
    database_name = os.environ.get("QUICKBITE_MONGODB_DATABASE", "quickbite_python")
    if database_name.lower() == "quickbite":
        raise RuntimeError("Choose a separate MongoDB database for the Python edition, such as quickbite_python.")
    with MongoClient(uri, serverSelectionTimeoutMS=3500, tz_aware=True) as client:
        try:
            client.admin.command("ping")
            app.state.db = client[database_name]
            seed(app.state.db)
        except PyMongoError as error:
            raise RuntimeError("QuickBite could not connect to or set up MongoDB. Check the MongoDB service and connection settings.") from error
        UPLOADS.mkdir(parents=True, exist_ok=True)
        app.state.uploads = UPLOADS
        yield


app = FastAPI(title="QuickBite Python API", version="1.0.0", lifespan=lifespan)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=list(LOCAL_HOSTS))


def problem(status, message):
    return JSONResponse({"ok": False, "message": message}, status_code=status)


@app.middleware("http")
async def request_checks(request, call_next):
    if request.url.path.startswith("/api/") and request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        if origin:
            allowed = {f"http://{name}:{port}" for name in LOCAL_HOSTS for port in (request.url.port or 80, 5173)}
            if origin not in allowed:
                return problem(403, "Request origin is not allowed.")
        elif request.headers.get("sec-fetch-site") == "cross-site":
            return problem(403, "Request origin is not allowed.")
        size = request.headers.get("content-length", "")
        maximum = 6 * 1024 * 1024 if request.url.path == "/api/admin/upload" else 64 * 1024
        if size.isdigit() and int(size) > maximum:
            return problem(413, "The request is too large.")
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(StarletteHTTPException)
async def handle_http_error(request, error):
    return problem(error.status_code, error.detail)


@app.exception_handler(RequestValidationError)
@app.exception_handler(ValidationError)
async def handle_validation_error(request, error):
    details = [".".join(str(part) for part in item["loc"] if part not in ("body", "query", "path"))
               + " — " + item["msg"] for item in error.errors()]
    return problem(400, " ".join(details))


@app.exception_handler(DuplicateKeyError)
async def handle_duplicate(request, error):
    return problem(409, "That record already exists.")


@app.exception_handler(PyMongoError)
async def handle_database_error(request, error):
    logging.getLogger(__name__).warning("MongoDB request failed (%s)", type(error).__name__)
    return problem(503, "MongoDB could not complete this request. Try again.")


@app.get("/api/health", tags=["service"])
def health(db: DB):
    db.client.admin.command("ping")
    return reply({"database": "connected", "app": "quickbite-python"})


for router in (auth.router, catalog.router, account.router, orders.router, admin.router):
    app.include_router(router)

app.mount("/uploads", StaticFiles(directory=UPLOADS, check_dir=False), name="uploads")
app.mount("/food", StaticFiles(directory=WEB / "food", check_dir=False), name="photos")
app.mount("/assets", StaticFiles(directory=WEB / "assets", check_dir=False), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def website(path: str):
    if path == "api" or path.startswith("api/"):
        raise HTTPException(404, "This API endpoint does not exist.")
    if "." in path.split("/")[-1]:
        if path == "favicon.svg":
            return FileResponse(WEB / path)
        raise HTTPException(404, "This file does not exist.")
    if not (WEB / "index.html").is_file():
        raise HTTPException(503, "The frontend is missing. Run npm.cmd ci and npm.cmd run build from frontend.")
    return FileResponse(WEB / "index.html", headers={"Cache-Control": "no-cache"})
