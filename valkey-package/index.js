const crypto = require('crypto')

class Valkey {
  constructor() {
    this.store = new Map()
  }

  _makeKey(namespace, key) {
    return `${namespace}:${key}`
  }

  cached(fn, opts = {}) {
    const namespace = opts.namespace || 'default'
    const ttl = typeof opts.ttl === 'number' ? opts.ttl : 0

    return async (...args) => {
      const key = args.length ? crypto.createHash('md5').update(JSON.stringify(args)).digest('hex') : 'noargs'
      const full = this._makeKey(namespace, key)

      const entry = this.store.get(full)
      const now = Date.now()
      if (entry) {
        if (!entry.expiresAt || entry.expiresAt > now) {
          return entry.value
        }
        this.store.delete(full)
      }

      const value = await fn(...args)
      this.store.set(full, {
        value,
        expiresAt: ttl > 0 ? now + ttl : null
      })
      return value
    }
  }

  invalidate(namespace, args) {
    if (!args) {
      const prefix = `${namespace}:`
      for (const k of Array.from(this.store.keys())) {
        if (k.startsWith(prefix)) this.store.delete(k)
      }
      return
    }
    const key = crypto.createHash('md5').update(JSON.stringify(args)).digest('hex')
    this.store.delete(this._makeKey(namespace, key))
  }
}

module.exports = new Valkey()
