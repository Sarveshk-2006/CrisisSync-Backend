/**
 * CrisisSync Stage 2 — REST API Routes
 * 
 * HTTP fallback endpoints + admin API for the dashboard.
 * This is the third layer of the failover chain: MQTT → BLE mesh → HTTP/WS
 */

const express = require('express');
const router = express.Router();
const logger = require('../utils/logger');
const triageEngine = require('../triage/triage-engine');
const qosEngine = require('../mqtt/qos-engine');
const ackTracker = require('../dispatch/ack-tracker');
const bleMesh = require('../mesh/ble-mesh-simulator');
const wsServer = require('../websocket/ws-server');
const { getEscalationLog } = require('../triage/escalation');
const { validateCrisisEvent } = require('../utils/validators');
const { getRedis } = require('../config/redis');
const sectorConfig = require('../config/sectors');
const { brokerPublish, getClientCount } = require('../mqtt/broker');

// ═══════════════════════════════════════════
// Health Check
// ═══════════════════════════════════════════
router.get('/health', (req, res) => {
  res.json({
    status: 'operational',
    service: 'CrisisSync Stage 2 — Network Intelligence Layer',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    components: {
      mqttBroker: 'running',
      mqttClients: getClientCount(),
      qosEngine: qosEngine.getStatus(),
      triageEngine: triageEngine.getStats(),
      ackTracker: ackTracker.getStats(),
      bleMesh: bleMesh.getStatus(),
      websocket: wsServer.getStatus(),
    },
  });
});

// ═══════════════════════════════════════════
// HTTP Fallback — Submit Crisis Event
// (Used when MQTT is unavailable)
// ═══════════════════════════════════════════
router.post('/event', (req, res) => {
  const event = req.body;

  // Validate
  const validation = validateCrisisEvent(event);
  if (!validation.valid) {
    return res.status(400).json({ error: 'Invalid event payload', details: validation.errors });
  }

  logger.info(`📮 HTTP FALLBACK: Crisis event received via REST: ${event.eventId}`);

  // Publish to MQTT broker as a RAW Stage 1 event (intercepted by Fusion Engine)
  const topic = `raw/app/${event.sector}/${event.zone}/${event.type}/${event.severity}`;
  brokerPublish(topic, event, 2);

  res.json({
    accepted: true,
    eventId: event.eventId,
    route: 'http-fallback → mqtt-broker',
    message: 'Event accepted and published to MQTT broker',
  });
});

// ═══════════════════════════════════════════
// Dashboard API — Active Events
// ═══════════════════════════════════════════
router.get('/events/active', (req, res) => {
  const events = triageEngine.getActiveEvents();
  res.json({
    count: events.length,
    events: events.map(e => ({
      eventId: e.eventId,
      severity: e.effectiveSeverity,
      type: e.type,
      sector: e.sector,
      zone: e.zone,
      assignments: e.assignments.length,
      timestamp: e.timestamp,
      triageLatencyMs: e.triageLatencyMs,
    })),
  });
});

// ═══════════════════════════════════════════
// Dashboard API — Recent Events (from Redis)
// ═══════════════════════════════════════════
router.get('/events/recent', async (req, res) => {
  try {
    const redis = getRedis();
    const recent = await redis.lrange('events:recent', 0, 49);
    res.json({
      count: recent.length,
      events: recent.map(e => JSON.parse(e)),
    });
  } catch (err) {
    res.json({ count: 0, events: [], error: err.message });
  }
});

// ═══════════════════════════════════════════
// Dashboard API — Event Detail
// ═══════════════════════════════════════════
router.get('/events/:eventId', async (req, res) => {
  try {
    const redis = getRedis();
    const data = await redis.get(`event:${req.params.eventId}`);
    if (!data) {
      return res.status(404).json({ error: 'Event not found' });
    }
    res.json(JSON.parse(data));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════
// Dashboard API — QoS Engine Status
// ═══════════════════════════════════════════
router.get('/qos/status', (req, res) => {
  res.json(qosEngine.getStatus());
});

// ═══════════════════════════════════════════
// Dashboard API — Acknowledgement Status
// ═══════════════════════════════════════════
router.get('/ack/pending', (req, res) => {
  res.json({
    pending: ackTracker.getPending(),
    stats: ackTracker.getStats(),
  });
});

// ═══════════════════════════════════════════
// Dashboard API — Escalation Log
// ═══════════════════════════════════════════
router.get('/escalations', (req, res) => {
  res.json({
    escalations: getEscalationLog(),
    count: getEscalationLog().length,
  });
});

// ═══════════════════════════════════════════
// Dashboard API — BLE Mesh Status
// ═══════════════════════════════════════════
router.get('/mesh/status', (req, res) => {
  res.json(bleMesh.getStatus());
});

// ═══════════════════════════════════════════
// Mesh Control — Simulate Wi-Fi Down
// ═══════════════════════════════════════════
router.post('/mesh/wifi-down', (req, res) => {
  bleMesh.simulateWifiDown();
  res.json({ status: 'wifi_down', message: 'Wi-Fi simulated as down — BLE mesh active' });
});

// ═══════════════════════════════════════════
// Mesh Control — Simulate Wi-Fi Reconnect
// ═══════════════════════════════════════════
router.post('/mesh/wifi-reconnect', (req, res) => {
  const flushed = bleMesh.simulateWifiReconnect();
  res.json({
    status: 'wifi_restored',
    flushedMessages: flushed.length,
    message: `Wi-Fi restored — ${flushed.length} stored messages flushed to MQTT`,
  });
});

// ═══════════════════════════════════════════
// Dashboard API — Staff Registry
// ═══════════════════════════════════════════
router.get('/staff/:sector', async (req, res) => {
  const sector = req.params.sector;
  try {
    const redis = getRedis();
    const staffData = await redis.hgetall(`staff:${sector}`);
    if (Object.keys(staffData).length > 0) {
      res.json({
        sector,
        staff: Object.values(staffData).map(s => JSON.parse(s)),
      });
    } else {
      res.json({
        sector,
        staff: sectorConfig.defaultStaff[sector] || [],
        source: 'default',
      });
    }
  } catch (err) {
    res.json({
      sector,
      staff: sectorConfig.defaultStaff[sector] || [],
      source: 'default',
    });
  }
});

// ═══════════════════════════════════════════
// Dashboard API — Sector Info
// ═══════════════════════════════════════════
router.get('/sectors', (req, res) => {
  res.json({ sectors: sectorConfig.sectors });
});

// ═══════════════════════════════════════════
// Dashboard API — System Overview
// ═══════════════════════════════════════════
router.get('/system/overview', (req, res) => {
  res.json({
    system: 'CrisisSync Stage 2',
    version: '2.0.0',
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    mqtt: { clients: getClientCount() },
    qos: qosEngine.getStatus(),
    triage: triageEngine.getStats(),
    ack: ackTracker.getStats(),
    mesh: bleMesh.getStatus(),
    ws: wsServer.getStatus(),
    escalations: getEscalationLog().length,
  });
});

module.exports = router;
