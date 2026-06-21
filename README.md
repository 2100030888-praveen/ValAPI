# ValAPI

This repository now includes a starter structure for a real-time territory game prototype.

## Project layout
- [client](client) — browser frontend and canvas game UI
- [server](server) — backend WebSocket server and API
- [server/src](server/src) — backend source files
- [server/src/cache](server/src/cache) — Valkey integration helpers
- [server/src/game](server/src/game) — game engine and rules
- [docs](docs) — notes and planning docs

## Getting started

### 1. Create and activate a virtual environment
```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 2. Install Python dependencies
```bash
pip install -r server/requirements.txt
```

### 3. Start Valkey locally with Docker
```bash
docker compose up -d
```

### 4. Start the backend
```bash
source .venv/bin/activate
python -m uvicorn server.app:app --host 0.0.0.0 --port 8000 --reload
```

### 5. Open the client
Open [client/index.html](client/index.html) in a browser.

## Notes
- The backend exposes a WebSocket endpoint at `/ws`.
- The backend also has a health check route at `/health`.
- The current setup is intentionally minimal so you can focus on real-time gameplay and caching behavior.


## Reference Notes

- A consolidated Valkey reference is available in [VALKEY_KNOWLEDGE.md](VALKEY_KNOWLEDGE.md).
- This note is intended to be the fallback source for future questions about setup, connection, commands, and troubleshooting.
