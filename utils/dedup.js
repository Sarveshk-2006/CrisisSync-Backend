/**
 * CrisisSync Stage 2 — Event Deduplication
 * Prevents processing the same event multiple times (especially important for QoS 1)
 */

const logger = require('./logger');

class EventDeduplicator {
  constructor(ttlMs = 60000) {
    this.seen = new Map(); // eventId → timestamp
    this.ttlMs = ttlMs;

    // Cleanup every 30 seconds
    this._cleanupInterval = setInterval(() => this._cleanup(), 30000);
  }

  /**
   * Check if an event has already been seen
   * @param {string} eventId
   * @returns {boolean} true if duplicate, false if new
   */
  isDuplicate(eventId) {
    if (!eventId) return false;

    if (this.seen.has(eventId)) {
      logger.debug(`Duplicate event suppressed: ${eventId}`);
      return true;
    }

    this.seen.set(eventId, Date.now());
    return false;
  }

  /**
   * Mark an event as processed
   * @param {string} eventId
   */
  mark(eventId) {
    this.seen.set(eventId, Date.now());
  }

  /**
   * Get count of tracked events
   */
  get size() {
    return this.seen.size;
  }

  /**
   * Remove expired entries
   */
  _cleanup() {
    const now = Date.now();
    let cleaned = 0;
    for (const [id, ts] of this.seen) {
      if (now - ts > this.ttlMs) {
        this.seen.delete(id);
        cleaned++;
      }
    }
    if (cleaned > 0) {
      logger.debug(`Dedup cleanup: removed ${cleaned} expired entries, ${this.seen.size} active`);
    }
  }

  destroy() {
    clearInterval(this._cleanupInterval);
    this.seen.clear();
  }
}

module.exports = new EventDeduplicator();
