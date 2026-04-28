/**
 * CrisisSync Stage 2 — Edge AI Triage Engine
 * 
 * Processes crisis events locally (edge computing — no cloud dependency).
 * Scores severity, looks up playbooks, identifies nearest staff, generates tasks.
 * 
 * Key design: runs on Raspberry Pi / local server for zero-latency triage.
 */

const logger = require('../utils/logger');
const { getPlaybook } = require('./playbooks');
const { getRedis } = require('../config/redis');
const sectorConfig = require('../config/sectors');

class TriageEngine {
  constructor() {
    this.activeEvents = new Map(); // eventId → event data
    this.zoneAlertCounts = new Map(); // zone → count (for multi-zone escalation)
    this.escalationThreshold = parseInt(process.env.TRIAGE_ESCALATION_THRESHOLD) || 2;
    this.stats = { triaged: 0, escalated: 0, rolesAssigned: 0 };
  }

  /**
   * Main triage function — called for each crisis event from the QoS engine
   * @param {object} event - Crisis event payload from Stage 1
   * @returns {object} Triage result with role assignments and instructions
   */
  async triage(event) {
    const startTime = Date.now();
    logger.log('triage', `🧠 TRIAGE START: [${event.severity}] ${event.type} in ${event.sector}/${event.zone} (event: ${event.eventId})`);

    // Step 1: Check for multi-zone escalation
    const escalatedSeverity = this._checkMultiZoneEscalation(event);
    const effectiveSeverity = escalatedSeverity || event.severity;

    if (escalatedSeverity && escalatedSeverity !== event.severity) {
      logger.log('triage', `⬆️ ESCALATED: ${event.severity} → ${escalatedSeverity} (multi-zone alert detected)`);
      this.stats.escalated++;
    }

    // Step 2: Look up sector-specific playbook
    const playbook = getPlaybook(event.sector, event.type);
    logger.log('triage', `📋 Playbook loaded: ${event.sector}/${event.type} — ${playbook.roles.length} roles defined`);

    // Step 3: Find nearest available staff for each role
    const assignments = await this._assignStaff(event, playbook, effectiveSeverity);

    // Step 4: Generate personalised instructions
    const instructions = this._generateInstructions(event, playbook, assignments, effectiveSeverity);

    // Step 5: Determine external escalation
    const escalations = this._determineEscalation(event, playbook, effectiveSeverity);

    // Step 6: Build triage result
    const triageResult = {
      eventId: event.eventId,
      originalSeverity: event.severity,
      effectiveSeverity,
      sector: event.sector,
      zone: event.zone,
      type: event.type,
      confidence: event.confidence,
      playbook: `${event.sector}/${event.type}`,
      assignments,
      instructions,
      escalations,
      guestInstruction: playbook.guestInstruction,
      adminBrief: playbook.adminBrief
        .replace('{zone}', event.zone)
        .replace('{staffCount}', assignments.length.toString()),
      timestamp: new Date().toISOString(),
      triageLatencyMs: Date.now() - startTime,
    };

    // Track active event
    this.activeEvents.set(event.eventId, triageResult);
    this.stats.triaged++;
    this.stats.rolesAssigned += assignments.length;

    // Store in Redis
    try {
      const redis = getRedis();
      await redis.set(`event:${event.eventId}`, JSON.stringify(triageResult), 'EX', 3600);
      await redis.lpush('events:recent', JSON.stringify({
        eventId: event.eventId, severity: effectiveSeverity,
        type: event.type, sector: event.sector, zone: event.zone,
        timestamp: event.timestamp,
      }));
    } catch (err) {
      logger.warn(`Redis store failed for event ${event.eventId}: ${err.message}`);
    }

    logger.log('triage', `✅ TRIAGE COMPLETE: ${event.eventId} — ${assignments.length} staff assigned, ${escalations.length} escalations, ${triageResult.triageLatencyMs}ms`);
    return triageResult;
  }

  /**
   * Check if multiple zones are affected simultaneously → escalate severity
   */
  _checkMultiZoneEscalation(event) {
    const key = `${event.sector}:${event.type}`;
    const now = Date.now();

    if (!this.zoneAlertCounts.has(key)) {
      this.zoneAlertCounts.set(key, []);
    }

    const alerts = this.zoneAlertCounts.get(key);
    // Add current zone alert
    alerts.push({ zone: event.zone, timestamp: now });
    // Remove alerts older than 5 minutes
    const cutoff = now - 5 * 60 * 1000;
    const recent = alerts.filter(a => a.timestamp > cutoff);
    this.zoneAlertCounts.set(key, recent);

    // Count unique zones with recent alerts
    const uniqueZones = new Set(recent.map(a => a.zone));

    if (uniqueZones.size >= this.escalationThreshold) {
      // Multiple zones affected — escalate to critical
      if (event.severity !== 'critical') {
        return 'critical';
      }
    }

    return event.severity;
  }

  /**
   * Assign nearest available staff for each role in the playbook
   */
  async _assignStaff(event, playbook, severity) {
    const assignments = [];
    const sector = event.sector;
    const zone = event.zone;

    // Get available staff (from Redis or default config)
    let staffPool;
    try {
      const redis = getRedis();
      const staffData = await redis.hgetall(`staff:${sector}`);
      if (Object.keys(staffData).length > 0) {
        staffPool = Object.values(staffData).map(s => JSON.parse(s));
      }
    } catch (err) { /* fallback below */ }

    if (!staffPool || staffPool.length === 0) {
      staffPool = sectorConfig.defaultStaff[sector] || [];
    }

    // For each role in the playbook, find the nearest available staff
    for (const roleSpec of playbook.roles) {
      const candidates = staffPool.filter(s => 
        s.role === roleSpec.role && s.available !== false
      );

      if (candidates.length === 0) {
        logger.warn(`No available ${roleSpec.role} in ${sector} — role unassigned`);
        assignments.push({
          role: roleSpec.role,
          staffId: null,
          staffName: 'UNASSIGNED',
          task: roleSpec.task,
          checklist: roleSpec.checklist,
          priority: roleSpec.priority,
          status: 'unassigned',
        });
        continue;
      }

      // Find nearest staff to the affected zone (simple zone distance heuristic)
      const nearest = this._findNearest(candidates, zone, sector);
      
      assignments.push({
        role: roleSpec.role,
        staffId: nearest.id,
        staffName: nearest.name,
        staffZone: nearest.zone,
        task: roleSpec.task,
        checklist: roleSpec.checklist,
        priority: roleSpec.priority,
        status: 'assigned',
        assignedAt: new Date().toISOString(),
      });

      // Mark staff as unavailable
      try {
        const redis = getRedis();
        nearest.available = false;
        await redis.hset(`staff:${sector}`, nearest.id, JSON.stringify(nearest));
      } catch (err) { /* best effort */ }

      logger.log('triage', `👤 Assigned: ${nearest.name} (${roleSpec.role}) → ${roleSpec.task}`);
    }

    return assignments;
  }

  /**
   * Find nearest staff to target zone (simplified distance scoring)
   */
  _findNearest(candidates, targetZone, sector) {
    const sectorDef = sectorConfig.sectors[sector];
    if (!sectorDef) return candidates[0];

    const zoneIndex = (zone) => {
      const idx = sectorDef.zones.indexOf(zone);
      return idx >= 0 ? idx : 999;
    };

    const targetIdx = zoneIndex(targetZone);
    
    candidates.sort((a, b) => {
      const distA = Math.abs(zoneIndex(a.zone) - targetIdx);
      const distB = Math.abs(zoneIndex(b.zone) - targetIdx);
      return distA - distB;
    });

    return candidates[0];
  }

  /**
   * Generate personalised instruction messages
   */
  _generateInstructions(event, playbook, assignments, severity) {
    const instructions = {
      staff: [],
      guest: null,
      admin: null,
    };

    // Staff instructions
    for (const assignment of assignments) {
      if (assignment.status === 'unassigned') continue;

      instructions.staff.push({
        staffId: assignment.staffId,
        staffName: assignment.staffName,
        role: assignment.role,
        message: `${event.zone} ${event.type} confirmed [${severity.toUpperCase()}]. You are the nearest ${assignment.role}. Your task: ${assignment.task}. ${assignment.checklist.length} items on your checklist. Acknowledge this task.`,
        task: assignment.task,
        checklist: assignment.checklist,
        eventId: event.eventId,
        severity,
        zone: event.zone,
        sector: event.sector,
        type: event.type,
      });
    }

    // Guest instruction
    instructions.guest = {
      message: playbook.guestInstruction,
      severity,
      zone: event.zone,
      eventId: event.eventId,
      type: event.type,
    };

    // Admin instruction
    instructions.admin = {
      message: playbook.adminBrief
        .replace('{zone}', event.zone)
        .replace('{staffCount}', assignments.filter(a => a.status === 'assigned').length.toString()),
      severity,
      zone: event.zone,
      eventId: event.eventId,
      type: event.type,
      assignmentSummary: assignments.map(a => ({
        role: a.role, staff: a.staffName, status: a.status,
      })),
    };

    return instructions;
  }

  /**
   * Determine which external services need to be escalated to
   */
  _determineEscalation(event, playbook, severity) {
    if (severity !== 'critical' && severity !== 'high') return [];

    return (playbook.externalEscalation || [])
      .filter(e => e.autoCall)
      .map(e => ({
        service: e.service,
        triggered: true,
        eventId: event.eventId,
        details: {
          type: event.type,
          severity,
          sector: event.sector,
          zone: event.zone,
          timestamp: event.timestamp,
          location: event.location || 'N/A',
        },
      }));
  }

  /**
   * Get active events
   */
  getActiveEvents() {
    return Array.from(this.activeEvents.values());
  }

  /**
   * Get triage stats
   */
  getStats() {
    return { ...this.stats, activeEvents: this.activeEvents.size };
  }
}

module.exports = new TriageEngine();
