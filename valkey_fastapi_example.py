import json
import secrets
import time
from typing import Any, Dict, Optional

from fastapi import Cookie, Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel
import valkey

VALKEY_HOST = "localhost"
VALKEY_PORT = 6379
SESSION_TTL = 3600
CACHE_TTL = 60
RATE_LIMIT_WINDOW = 60
RATE_LIMIT_MAX = 10

app = FastAPI(
    title="Valkey FastAPI Integration",
    description="FastAPI example with Valkey-backed caching, sessions, and rate limiting.",
    version="0.1.0",
)


def connect_valkey() -> valkey.Valkey:
    return valkey.Valkey(host=VALKEY_HOST, port=VALKEY_PORT, db=0, decode_responses=True)


class ValkeyCache:
    def __init__(self, client: valkey.Valkey, prefix: str = "cache"):
        self.client = client
        self.prefix = prefix

    def make_key(self, key: str) -> str:
        return f"{self.prefix}:{key}"

    def get(self, key: str) -> Optional[Dict[str, Any]]:
        raw = self.client.get(self.make_key(key))
        if raw is None:
            return None
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return None

    def set(self, key: str, value: Dict[str, Any], ttl: int = CACHE_TTL) -> None:
        self.client.setex(self.make_key(key), ttl, json.dumps(value))

    def invalidate(self, key: str) -> None:
        self.client.delete(self.make_key(key))


class SessionManager:
    def __init__(self, client: valkey.Valkey, prefix: str = "session"):
        self.client = client
        self.prefix = prefix

    def make_key(self, session_id: str) -> str:
        return f"{self.prefix}:{session_id}"

    def create(self, user_id: str, ttl: int = SESSION_TTL) -> str:
        session_id = secrets.token_urlsafe(32)
        session_data = {
            "user_id": user_id,
            "created_at": int(time.time()),
        }
        self.client.setex(self.make_key(session_id), ttl, json.dumps(session_data))
        return session_id

    def get(self, session_id: str) -> Optional[Dict[str, Any]]:
        raw = self.client.get(self.make_key(session_id))
        if raw is None:
            return None
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return None

    def destroy(self, session_id: str) -> None:
        self.client.delete(self.make_key(session_id))


class RateLimiter:
    def __init__(self, client: valkey.Valkey, prefix: str = "rate"):
        self.client = client
        self.prefix = prefix

    def make_key(self, subject: str) -> str:
        return f"{self.prefix}:{subject}"

    def allow(self, subject: str, limit: int = RATE_LIMIT_MAX, window_seconds: int = RATE_LIMIT_WINDOW) -> Dict[str, Any]:
        key = self.make_key(subject)
        count = self.client.incr(key)
        if count == 1:
            self.client.expire(key, window_seconds)
        return {"allowed": count <= limit, "count": int(count), "limit": limit, "window": window_seconds}


class LoginPayload(BaseModel):
    username: str
    password: str


@app.on_event("startup")
def startup_event() -> None:
    app.state.valkey = connect_valkey()
    app.state.cache = ValkeyCache(app.state.valkey)
    app.state.sessions = SessionManager(app.state.valkey)
    app.state.rate_limiter = RateLimiter(app.state.valkey)


@app.on_event("shutdown")
def shutdown_event() -> None:
    try:
        app.state.valkey.close()
    except Exception:
        pass


def get_client_id(request: Request) -> str:
    x_forwarded_for = request.headers.get("x-forwarded-for")
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return request.client.host or "unknown"


def require_session(session_id: Optional[str] = Cookie(None)) -> Dict[str, Any]:
    if not session_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing session cookie")

    session = app.state.sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")
    return session


def rate_limit_dependency(request: Request) -> Dict[str, Any]:
    client_id = get_client_id(request)
    result = app.state.rate_limiter.allow(client_id)
    if not result["allowed"]:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit exceeded: {result['count']}/{result['limit']} in {result['window']} seconds",
        )
    return result


def expensive_fetch(item_id: str) -> Dict[str, Any]:
    time.sleep(2)
    return {
        "item_id": item_id,
        "value": f"fresh-value-for-{item_id}",
        "source": "origin",
        "fetched_at": int(time.time()),
    }


@app.get("/")
def root() -> Dict[str, Any]:
    return {
        "message": "Welcome to the Valkey FastAPI demo",
        "health": "/health",
        "docs": "/docs",
        "openapi": "/openapi.json",
    }


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.post("/sessions/login")
def login(payload: LoginPayload, response: Response) -> Dict[str, Any]:
    if not payload.username.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="username is required")

    session_id = app.state.sessions.create(payload.username)
    response.set_cookie(
        key="session_id",
        value=session_id,
        httponly=True,
        max_age=SESSION_TTL,
        samesite="lax",
    )
    return {"message": "session created", "user": payload.username}


@app.post("/sessions/logout")
def logout(response: Response, session_id: Optional[str] = Cookie(None)) -> Dict[str, str]:
    if session_id:
        app.state.sessions.destroy(session_id)
    response.delete_cookie("session_id")
    return {"message": "logged out"}


@app.get("/sessions/me")
def get_session_info(session: Dict[str, Any] = Depends(require_session)) -> Dict[str, Any]:
    return {"session": session}


@app.get("/items/{item_id}")
def read_item(item_id: str, rate: Dict[str, Any] = Depends(rate_limit_dependency)) -> Dict[str, Any]:
    cache_key = f"item:{item_id}"
    cached = app.state.cache.get(cache_key)
    if cached is not None:
        return {
            "item_id": item_id,
            "cached": True,
            "rate": rate,
            "data": cached,
        }

    item = expensive_fetch(item_id)
    app.state.cache.set(cache_key, item)
    return {
        "item_id": item_id,
        "cached": False,
        "rate": rate,
        "data": item,
    }


@app.post("/items/{item_id}/invalidate")
def invalidate_item(item_id: str) -> Dict[str, str]:
    app.state.cache.invalidate(f"item:{item_id}")
    return {"message": f"cache invalidated for item:{item_id}"}


@app.get("/protected")
def protected_route(
    session: Dict[str, Any] = Depends(require_session),
    rate: Dict[str, Any] = Depends(rate_limit_dependency),
) -> Dict[str, Any]:
    return {
        "message": "request allowed",
        "user": session["user_id"],
        "rate": rate,
    }


@app.get("/rate-limit/status")
def rate_status(request: Request) -> Dict[str, Any]:
    client_id = get_client_id(request)
    key = app.state.rate_limiter.make_key(client_id)
    counter = app.state.valkey.get(key)
    ttl = app.state.valkey.ttl(key)
    return {
        "client_id": client_id,
        "counter": int(counter) if counter else 0,
        "window_ttl": int(ttl) if ttl and int(ttl) >= 0 else 0,
        "limit": RATE_LIMIT_MAX,
    }
