/**
 * CrisisSync Stage 2 — Acknowledgement Tracker
 * 
 * Monitors which staff have acknowledged their assigned tasks.
 * Unacknowledged tasks are re-assigned after timeout.
 */

const logger = require('../utils/logger');
const { getRedis } = require('../config/redis');

class AckTracker {
  constructor() {
    this.pending = new Map(); // `${staffId}:${eventId}` → assignment data
    this.ackTimeout = parseInt(process.env.TRIAGE_ACK_TIMEOUT_MS) || 30000;
    this.maxReassign = parseInt(process.env.TRIAGE_REASSIGN_MAX) || 3;
    this.stats = { tracked: 0, acknowledged: 0, timedOut: 0, reassigned: 0 };
    
    // Check for timeouts every 5 seconds
    this._timeoutInterval = setInterval(() => this._checkTimeouts(), 5000);
  }

  /**
   * Start tracking an assignment
   */
  trackAssignment(staffId, eventId, role, task) {
    const key = `${staffId}:${eventId}`;
    this.pending.set(key, {
      staffId,
      eventId,
      role,
      task,
      assignedAt: Date.now(),
      reassignCount: 0,
      status: 'pending',
    });

    this.stats.tracked++;
    logger.log('dispatch', `⏱️ ACK tracking started: ${staffId} for event ${eventId} (timeout: ${this.ackTimeout}ms)`);

    // Store in Redis
    this._storeInRedis(key);
  }

  /**
   * Process an acknowledgement from a staff member
   */
  processAck(staffId, eventId, timestamp) {
    const key = `${staffId}:${eventId}`;
    const assignment = this.pending.get(key);

    if (!assignment) {
      logger.warn(`ACK received for unknown assignment: ${key}`);
      return false;
    }

    const ackTime = Date.now() - assignment.assignedAt;
    assignment.status = 'acknowledged';
    assignment.acknowledgedAt = timestamp || new Date().toISOString();
    assignment.ackTimeMs = ackTime;

    this.pending.delete(key);
    this.stats.acknowledged++;

    logger.info(`✅ ACK RECEIVED: ${staffId} acknowledged event ${eventId} (${ackTime}ms)`);

    // Update Redis
    this._updateRedis(key, assignment);

    return true;
  }

  /**
   * Check for timed-out acknowledgements
   */
  _checkTimeouts() {
    const now = Date.now();

    for (const [key, assignment] of this.pending) {
      if (now - assignment.assignedAt > this.ackTimeout) {
        logger.warn(`⚠️ ACK TIMEOUT: ${assignment.staffId} did not acknowledge event ${assignment.eventId}`);
        
        this.stats.timedOut++;
        
        if (assignment.reassignCount < this.maxReassign) {
          assignment.reassignCount++;
          assignment.assignedAt = now; // Reset timer
          this.stats.reassigned++;
          
          logger.warn(`🔄 Task re-assigned (attempt ${assignment.reassignCount}/${this.maxReassign}): ${assignment.role} for event ${assignment.eventId}`);
        } else {
          logger.error(`❌ CRITICAL: Task ${assignment.task} for event ${assignment.eventId} unacknowledged after ${this.maxReassign} attempts`);
          assignment.status = 'failed';
          this.pending.delete(key);
        }
      }
    }
  }

  /**
   * Get all pending acknowledgements
   */
  getPending() {
    return Array.from(this.pending.values());
  }

  /**
   * Get acknowledgement status for an event
   */
  getEventStatus(eventId) {
    const assignments = [];
    for (const [key, data] of this.pending) {
      if (data.eventId === eventId) {
        assignments.push(data);
      }
    }
    return assignments;
  }

  /**
   * Get stats
   */
  getStats() {
    return { ...this.stats, pendingCount: this.pending.size };
  }

  async _storeInRedis(key) {
    try {
      const redis = getRedis();
      const data = this.pending.get(key);
      if (data) {
        await redis.hset('ack:pending', key, JSON.stringify(data));
      }
    } catch (err) { /* best effort */ }
  }

  async _updateRedis(key, data) {
    try {
      const redis = getRedis();
      await redis.hdel('ack:pending', key);
      await redis.hset('ack:completed', key, JSON.stringify(data));
    } catch (err) { /* best effort */ }
  }

  destroy() {
    clearInterval(this._timeoutInterval);
    this.pending.clear();
  }
}

module.exports = new AckTracker();
