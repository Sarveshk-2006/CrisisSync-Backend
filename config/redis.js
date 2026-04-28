/**
 * CrisisSync Stage 2 — Redis Configuration
 * State store for staff locations, active events, acknowledgement tracking
 */

const Redis = require('ioredis');
const logger = require('../utils/logger');

let redis = null;
let useInMemory = false;

// In-memory fallback store when Redis is not available
const memoryStore = {
  _data: new Map(),
  _expiry: new Map(),

  async get(key) {
    const exp = this._expiry.get(key);
    if (exp && Date.now() > exp) {
      this._data.delete(key);
      this._expiry.delete(key);
      return null;
    }
    return this._data.get(key) || null;
  },

  async set(key, value, ...args) {
    this._data.set(key, value);
    if (args[0] === 'EX' && args[1]) {
      this._expiry.set(key, Date.now() + args[1] * 1000);
    }
    return 'OK';
  },

  async del(key) {
    this._data.delete(key);
    this._expiry.delete(key);
    return 1;
  },

  async hset(key, field, value) {
    let hash = this._data.get(key);
    if (!hash || typeof hash !== 'object') {
      hash = {};
      this._data.set(key, hash);
    }
    hash[field] = value;
    return 1;
  },

  async hget(key, field) {
    const hash = this._data.get(key);
    return hash && typeof hash === 'object' ? hash[field] || null : null;
  },

  async hgetall(key) {
    const hash = this._data.get(key);
    return hash && typeof hash === 'object' ? hash : {};
  },

  async hdel(key, field) {
    const hash = this._data.get(key);
    if (hash && typeof hash === 'object') {
      delete hash[field];
      return 1;
    }
    return 0;
  },

  async keys(pattern) {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    return Array.from(this._data.keys()).filter(k => regex.test(k));
  },

  async sadd(key, ...members) {
    let set = this._data.get(key);
    if (!set || !(set instanceof Set)) {
      set = new Set();
      this._data.set(key, set);
    }
    members.forEach(m => set.add(m));
    return members.length;
  },

  async smembers(key) {
    const set = this._data.get(key);
    return set instanceof Set ? Array.from(set) : [];
  },

  async srem(key, ...members) {
    const set = this._data.get(key);
    if (set instanceof Set) {
      members.forEach(m => set.delete(m));
      return members.length;
    }
    return 0;
  },

  async lpush(key, ...values) {
    let list = this._data.get(key);
    if (!Array.isArray(list)) {
      list = [];
      this._data.set(key, list);
    }
    list.unshift(...values);
    return list.length;
  },

  async lrange(key, start, stop) {
    const list = this._data.get(key);
    if (!Array.isArray(list)) return [];
    const end = stop === -1 ? list.length : stop + 1;
    return list.slice(start, end);
  },

  async publish(channel, message) {
    return 0;
  },

  async flushdb() {
    this._data.clear();
    this._expiry.clear();
    return 'OK';
  },

  status: 'ready',
};

/**
 * Initialize Redis connection with graceful fallback to in-memory store
 */
function getRedis() {
  if (redis) return redis;

  if (useInMemory) return memoryStore;

  try {
    redis = new Redis({
      host: process.env.REDIS_HOST || '127.0.0.1',
      port: parseInt(process.env.REDIS_PORT) || 6379,
      password: process.env.REDIS_PASSWORD || undefined,
      db: parseInt(process.env.REDIS_DB) || 0,
      retryStrategy: (times) => {
        if (times > 3) {
          logger.warn('Redis unavailable after 3 retries — switching to in-memory store');
          useInMemory = true;
          redis = null;
          return null; // stop retrying
        }
        return Math.min(times * 200, 2000);
      },
      maxRetriesPerRequest: 3,
      connectTimeout: 5000,
      lazyConnect: true,
    });

    redis.on('error', (err) => {
      if (!useInMemory) {
        logger.warn(`Redis error: ${err.message} — falling back to in-memory store`);
        useInMemory = true;
        redis = null;
      }
    });

    redis.on('connect', () => {
      logger.info('✅ Redis connected successfully');
    });

    // Attempt connection
    redis.connect().catch(() => {
      logger.warn('Redis connection failed — using in-memory fallback');
      useInMemory = true;
      redis = null;
    });

    return redis;
  } catch (err) {
    logger.warn(`Redis init failed: ${err.message} — using in-memory store`);
    useInMemory = true;
    return memoryStore;
  }
}

module.exports = { getRedis, memoryStore };
