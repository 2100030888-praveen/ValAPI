# Valkey Knowledge Reference

## What is Valkey?

Valkey is an open-source, in-memory key/value datastore used mainly for:
- caching
- session storage
- rate limiting
- job/queue workflows
- pub/sub messaging
- lightweight real-time counters

It is fast because data lives in RAM, not on disk.

---

## How Valkey works

Valkey stores values by key.

Example idea:
- `facts:valkey` -> JSON payload
- `session:user123` -> session data
- `counter:requests` -> integer

A cache typically uses:
- `SET` to store a value
- `GET` to read it
- `DEL` to remove it
- `EXPIRE` or TTL to auto-delete it later

---

## How to run Valkey locally

The workshop uses Docker.

### Start Valkey
```bash
docker compose -f ../docker-compose.yml up -d
```

### Check status
```bash
docker compose -f ../docker-compose.yml ps
```

### Verify it responds
```bash
docker compose -f ../docker-compose.yml exec valkey valkey-cli ping
```

Expected output:
```bash
PONG
```

### Stop it
```bash
docker compose -f ../docker-compose.yml down
```

---

## How to connect from Python

Install the client:
```bash
pip install valkey
```

Example:
```python
import valkey

r = valkey.Valkey(
    host="localhost",
    port=6379,
    decode_responses=True,
)

print(r.ping())
```

If `ping()` returns `True`, the connection is working.

---

## Common commands

### Strings
```python
r.set("name", "Alice")
r.get("name")
r.delete("name")
```

### TTL / expiration
```python
r.set("token", "abc123", ex=30)
r.ttl("token")
```

### Incrementing counters
```python
r.incr("page_views")
```

### JSON storage
```python
import json

payload = {"topic": "valkey", "count": 1}
r.set("facts:valkey", json.dumps(payload), ex=60)
```

### Cache-aside pattern
1. Try `GET`
2. If missing, fetch from source
3. Save result with `SET` + `EX`

---

## Data types Valkey supports

Valkey supports more than plain strings:
- strings
- hashes
- lists
- sets
- sorted sets
- streams

For a simple cache, strings are often enough.

---

## Availability / practical use cases

Valkey is commonly available in these scenarios:
- local development with Docker
- cloud-hosted cache services
- app-backed caches for APIs and web apps
- session stores for login state
- distributed counters and rate limiters
- task queue/message distribution systems

In this workshop, the main availability concern is whether the app can reach the Valkey host and port.

---

## Cache behavior you should know

### Cache hit
The value is found and returned quickly.

### Cache miss
The value is not found, so the app fetches data from the slower source.

### Cache expiration (TTL)
The key is removed automatically after the set time.

### Cache invalidation
The app manually deletes the key when data changes.

---

## Environment variables used in the workshop

Typical values:
- `VALKEY_HOST=localhost`
- `VALKEY_PORT=6379`
- `CACHE_ENABLED=true`
- `CACHE_TTL_SECONDS=30`

These are read by the app at startup.

---

## Connection troubleshooting

If the app cannot reach Valkey:
- confirm the container is running
- confirm the port is correct (`6379` by default)
- check that the app is using the correct host
- restart the Flask app after changing `.env`

Common quick check:
```bash
python -c "import valkey; r = valkey.Valkey(); print(r.ping())"
```

---

## Best practices

- use clear key prefixes such as `facts:`, `session:`, `rate:`
- set TTLs when data can go stale
- keep cache values small and serializable
- treat the cache as an optimization, not the source of truth
- handle connection failures gracefully

---

## Quick summary

Valkey is easy to use once you know the flow:
1. start the server
2. connect with a client
3. use `SET` / `GET` / `DEL`
4. set expiration when needed
5. use it to speed up repeated reads
