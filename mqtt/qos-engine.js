/**
 * CrisisSync Stage 2 — QoS Priority Engine
 * 
 * Implements a priority queue that ensures CRITICAL events (QoS 2)
 * are processed before HIGH (QoS 1) and INFO (QoS 0) events.
 * 
 * Networking concepts demonstrated:
 * - Quality of Service levels (QoS 0, 1, 2)
 * - Priority queuing / scheduling
 * - Exactly-once delivery tracking
 * - Rate limiting for low-priority messages
 */

const logger = require('../utils/logger');
const mqttConfig = require('../config/mqtt');

class QoSPriorityEngine {
  constructor() {
    // Three priority queues
    this.queues = {
      critical: [], // QoS 2 — exactly once
      high: [],     // QoS 1 — at least once
      normal: [],   // QoS 0 — at most once
    };

    // Exactly-once delivery tracking for QoS 2
    this.qos2Delivered = new Map(); // eventId → { timestamp, subscribers[] }
    
    // Rate limiting
    this.rateLimits = {
      info: { maxPerSecond: 10, count: 0, lastReset: Date.now() },
      low: { maxPerSecond: 20, count: 0, lastReset: Date.now() },
    };

    // Processing state
    this.processing = false;
    this.processCallback = null;

    // Stats
    this.stats = {
      totalEnqueued: 0,
      totalProcessed: 0,
      criticalCount: 0,
      highCount: 0,
      normalCount: 0,
      throttled: 0,
      qos2Guaranteed: 0,
    };

    // Rate limit reset interval
    this._rateLimitInterval = setInterval(() => this._resetRateLimits(), 1000);
  }

  /**
   * Set the callback for processing events from the queue
   * @param {function} callback - async function(event) called for each dequeued event
   */
  onProcess(callback) {
    this.processCallback = callback;
  }

  /**
   * Enqueue a crisis event with appropriate priority
   * @param {object} event - Crisis event from Stage 1
   * @returns {object} - { queued: boolean, qos: number, position: string }
   */
  enqueue(event) {
    const severity = event.severity || 'info';
    const qos = mqttConfig.qosMap[severity] ?? 0;

    // Rate limiting for low-priority events
    if (severity === 'info' || severity === 'low') {
      if (this._isRateLimited(severity)) {
        this.stats.throttled++;
        logger.debug(`Throttled ${severity} event: ${event.eventId}`);
        return { queued: false, qos, position: 'throttled' };
      }
    }

    // Tag event with QoS metadata
    const queuedEvent = {
      ...event,
      _qos: qos,
      _enqueuedAt: Date.now(),
      _priority: severity === 'critical' ? 0 : severity === 'high' ? 1 : 2,
    };

    // Route to appropriate queue
    let position;
    if (qos === 2) {
      this.queues.critical.push(queuedEvent);
      this.stats.criticalCount++;
      position = 'critical';
      logger.log('mqtt', `🔴 CRITICAL event queued (QoS 2 — exactly once): ${event.eventId}`);
    } else if (qos === 1) {
      this.queues.high.push(queuedEvent);
      this.stats.highCount++;
      position = 'high';
      logger.log('mqtt', `🟠 HIGH event queued (QoS 1 — at least once): ${event.eventId}`);
    } else {
      this.queues.normal.push(queuedEvent);
      this.stats.normalCount++;
      position = 'normal';
      logger.log('mqtt', `🟢 Normal event queued (QoS 0 — at most once): ${event.eventId}`);
    }

    this.stats.totalEnqueued++;

    // Trigger processing
    this._processNext();

    return { queued: true, qos, position };
  }

  /**
   * Process the next event from the highest-priority non-empty queue
   */
  async _processNext() {
    if (this.processing || !this.processCallback) return;

    // Priority order: critical → high → normal
    let event = null;
    let queue = null;

    if (this.queues.critical.length > 0) {
      event = this.queues.critical.shift();
      queue = 'critical';
    } else if (this.queues.high.length > 0) {
      event = this.queues.high.shift();
      queue = 'high';
    } else if (this.queues.normal.length > 0) {
      event = this.queues.normal.shift();
      queue = 'normal';
    }

    if (!event) return;

    this.processing = true;

    try {
      const processingTime = Date.now() - event._enqueuedAt;
      logger.log('mqtt', `⚡ Processing ${queue} event: ${event.eventId} (waited ${processingTime}ms in queue)`);

      // QoS 2 exactly-once check
      if (event._qos === 2) {
        if (this.qos2Delivered.has(event.eventId)) {
          logger.warn(`QoS 2 duplicate prevented: ${event.eventId} already delivered`);
          this.processing = false;
          setImmediate(() => this._processNext());
          return;
        }
        this.qos2Delivered.set(event.eventId, {
          timestamp: Date.now(),
          delivered: true,
        });
        this.stats.qos2Guaranteed++;
      }

      await this.processCallback(event);
      this.stats.totalProcessed++;

    } catch (err) {
      logger.error(`QoS engine processing error: ${err.message}`, { eventId: event.eventId });

      // QoS 1+ retry: re-enqueue on failure
      if (event._qos >= 1) {
        event._retryCount = (event._retryCount || 0) + 1;
        if (event._retryCount <= 3) {
          logger.warn(`Re-enqueueing event ${event.eventId} (retry ${event._retryCount}/3)`);
          const targetQueue = event._qos === 2 ? 'critical' : 'high';
          this.queues[targetQueue].push(event);
        } else {
          logger.error(`Event ${event.eventId} failed after 3 retries — dropped`);
        }
      }
    } finally {
      this.processing = false;
      // Process next in queue
      if (this._hasEvents()) {
        setImmediate(() => this._processNext());
      }
    }
  }

  /**
   * Check if rate limited
   */
  _isRateLimited(severity) {
    const limit = this.rateLimits[severity];
    if (!limit) return false;
    limit.count++;
    return limit.count > limit.maxPerSecond;
  }

  /**
   * Reset rate limit counters
   */
  _resetRateLimits() {
    const now = Date.now();
    for (const key of Object.keys(this.rateLimits)) {
      this.rateLimits[key].count = 0;
      this.rateLimits[key].lastReset = now;
    }
  }

  /**
   * Check if any queue has events
   */
  _hasEvents() {
    return (
      this.queues.critical.length > 0 ||
      this.queues.high.length > 0 ||
      this.queues.normal.length > 0
    );
  }

  /**
   * Get current queue lengths and stats
   */
  getStatus() {
    return {
      queues: {
        critical: this.queues.critical.length,
        high: this.queues.high.length,
        normal: this.queues.normal.length,
      },
      stats: { ...this.stats },
      qos2TrackedEvents: this.qos2Delivered.size,
    };
  }

  /**
   * Cleanup QoS 2 tracking (remove entries older than 5 minutes)
   */
  cleanup() {
    const cutoff = Date.now() - 5 * 60 * 1000;
    for (const [id, data] of this.qos2Delivered) {
      if (data.timestamp < cutoff) {
        this.qos2Delivered.delete(id);
      }
    }
  }

  destroy() {
    clearInterval(this._rateLimitInterval);
    this.queues.critical = [];
    this.queues.high = [];
    this.queues.normal = [];
    this.qos2Delivered.clear();
  }
}

module.exports = new QoSPriorityEngine();
