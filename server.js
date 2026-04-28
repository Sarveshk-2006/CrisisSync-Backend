/**
 * ═══════════════════════════════════════════════════════════════
 * CrisisSync Stage 2 — Network Intelligence Layer
 * ═══════════════════════════════════════════════════════════════
 * 
 * Main entry point. Orchestrates all subsystems:
 *   1. MQTT Broker (Aedes) — pub-sub message routing
 *   2. QoS Priority Engine — severity-based queuing
 *   3. Edge AI Triage — local severity scoring & role assignment
 *   4. Role Dispatcher — personalised instruction delivery
 *   5. BLE Mesh Simulator — offline-first fallback
 *   6. WebSocket Server — real-time push to Stage 3
 *   7. REST API — HTTP fallback + admin dashboard API
 * 
 * NETWORKING CONCEPTS: MQTT, QoS 0/1/2, BLE mesh, store-and-forward,
 * DTN, WebSocket, HTTP fallback, priority queuing, pub-sub, dedup
 * ═══════════════════════════════════════════════════════════════
 */

require('dotenv').config();

const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const fs = require('fs');

// Core modules
const logger = require('./utils/logger');
const { startBroker, stopBroker } = require('./mqtt/broker');
const { startSubscriber, stopSubscriber } = require('./mqtt/subscriber');
const { startPublisher, stopPublisher } = require('./mqtt/publisher');
const qosEngine = require('./mqtt/qos-engine');
const triageEngine = require('./triage/triage-engine');
const { dispatch, setWsBroadcast } = require('./dispatch/dispatcher');
const bleMesh = require('./mesh/ble-mesh-simulator');
const { startWebSocketServer, broadcast } = require('./websocket/ws-server');
const apiRoutes = require('./api/routes');
const { getRedis } = require('./config/redis');
const sectorConfig = require('./config/sectors');

// Ensure logs directory exists
const logsDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// ═══════════════════════════════════════════
// Express + HTTP Server
// ═══════════════════════════════════════════
const app = express();
const API_PORT = process.env.PORT || process.env.API_PORT || 3002;

app.use(cors());
app.use(express.json());

// Serve admin dashboard
app.use('/dashboard', express.static(path.join(__dirname, 'dashboard')));

// API routes
app.use('/api', apiRoutes);

// Root info
app.get('/', (req, res) => {
  const host = req.get('host');
  const protocol = req.protocol;
  const wsProtocol = protocol === 'https' ? 'wss' : 'ws';
  
  res.json({
    service: 'CrisisSync Stage 2 — Network Intelligence Layer',
    status: 'online',
    version: '2.0.0',
    endpoints: {
      dashboard: `${protocol}://${host}/dashboard`,
      health: `${protocol}://${host}/api/health`,
      systemOverview: `${protocol}://${host}/api/system/overview`,
      submitEvent: `POST ${protocol}://${host}/api/event`,
      activeEvents: `${protocol}://${host}/api/events/active`,
      websocket: `${wsProtocol}://${host}/ws`,
    }
  });
});
      topicSchema: 'crisis/{sector}/{zone}/{type}/{severity}',
    },
  });
});

const httpServer = http.createServer(app);

// ═══════════════════════════════════════════
// Main Startup Sequence
// ═══════════════════════════════════════════
async function start() {
  console.log(`
  ╔══════════════════════════════════════════════════════════════╗
  ║                                                              ║
  ║     ██████╗██████╗ ██╗███████╗██╗███████╗███████╗██╗   ██╗  ║
  ║    ██╔════╝██╔══██╗██║██╔════╝██║██╔════╝██╔════╝╚██╗ ██╔╝  ║
  ║    ██║     ██████╔╝██║███████╗██║███████╗███████╗ ╚████╔╝   ║
  ║    ██║     ██╔══██╗██║╚════██║██║╚════██║╚════██║  ╚██╔╝    ║
  ║    ╚██████╗██║  ██║██║███████║██║███████║███████║   ██║     ║
  ║     ╚═════╝╚═╝  ╚═╝╚═╝╚══════╝╚═╝╚══════╝╚══════╝   ╚═╝     ║
  ║                                                              ║
  ║          Stage 2 — Network Intelligence Layer                ║
  ║    MQTT · QoS · Edge AI Triage · Role Dispatch · BLE Mesh   ║
  ║                                                              ║
  ╚══════════════════════════════════════════════════════════════╝
  `);

  try {
    // Step 1: Initialize Redis (or in-memory fallback)
    logger.info('═══ Step 1/7: Initializing state store ═══');
    getRedis(); // Trigger connection attempt
    
    // Wait for Redis connection or fallback to activate
    await new Promise(resolve => setTimeout(resolve, 2000));
    const redis = getRedis(); // Now returns in-memory store if Redis unavailable
    
    // Seed default staff data
    await seedStaffData(redis);

    // Step 2: Start MQTT Broker
    logger.info('═══ Step 2/7: Starting MQTT Broker ═══');
    await startBroker();

    // Step 3: Connect QoS engine to triage
    logger.info('═══ Step 3/7: Configuring QoS → Triage pipeline ═══');
    qosEngine.onProcess(async (event) => {
      // QoS engine feeds events into the triage engine
      const triageResult = await triageEngine.triage(event);
      // Triage result goes to dispatcher
      await dispatch(triageResult);
      // Also broadcast via BLE mesh for redundancy
      if (event.severity === 'critical') {
        await bleMesh.broadcastAlert(event);
      }
    });
    logger.info('✅ QoS → Triage → Dispatch pipeline connected');

    // Step 4: Start MQTT Subscriber (listens for Stage 1 events)
    logger.info('═══ Step 4/7: Starting MQTT Subscriber ═══');
    await startSubscriber();

    // Step 5: Start MQTT Publisher (sends to Stage 3)
    logger.info('═══ Step 5/7: Starting MQTT Publisher ═══');
    await startPublisher();

    // Step 6: Start WebSocket Server
    logger.info('═══ Step 6/7: Starting WebSocket Server ═══');
    startWebSocketServer(httpServer);
    setWsBroadcast(broadcast);

    // Step 7: Start HTTP Server
    logger.info('═══ Step 7/7: Starting HTTP Server ═══');
    httpServer.listen(API_PORT, () => {
      logger.info(`\n${'═'.repeat(60)}`);
      logger.info(`  CrisisSync Stage 2 — ALL SYSTEMS OPERATIONAL`);
      logger.info(`${'═'.repeat(60)}`);
      logger.info(`  📡 MQTT Broker:    mqtt://localhost:${process.env.MQTT_PORT || 1883}`);
      logger.info(`  🌐 MQTT WS:        ws://localhost:${process.env.MQTT_WS_PORT || 8083}`);
      logger.info(`  🔌 WebSocket:      ws://localhost:${API_PORT}/ws`);
      logger.info(`  🌍 REST API:       http://localhost:${API_PORT}/api`);
      logger.info(`  📊 Dashboard:      http://localhost:${API_PORT}/dashboard`);
      logger.info(`  📶 BLE Mesh:       ${bleMesh.enabled ? 'ACTIVE' : 'DISABLED'} (${bleMesh.peerCount} peers)`);
      logger.info(`${'═'.repeat(60)}`);
      logger.info(`  Waiting for Stage 1 events on: crisis/#`);
      logger.info(`  Run 'npm run simulate' to test with simulated events`);
      logger.info(`${'═'.repeat(60)}\n`);
    });

  } catch (err) {
    logger.error(`Fatal startup error: ${err.message}`);
    logger.error(err.stack);
    process.exit(1);
  }
}

/**
 * Seed default staff data into Redis
 */
async function seedStaffData(redis) {
  try {
    for (const [sector, staffList] of Object.entries(sectorConfig.defaultStaff)) {
      for (const staff of staffList) {
        await redis.hset(`staff:${sector}`, staff.id, JSON.stringify(staff));
      }
    }
    logger.info('✅ Default staff data seeded to state store');
  } catch (err) {
    logger.warn(`Staff seeding failed (non-critical): ${err.message}`);
  }
}

// ═══════════════════════════════════════════
// Graceful Shutdown
// ═══════════════════════════════════════════
async function shutdown(signal) {
  logger.info(`\n${signal} received — shutting down gracefully...`);
  
  try {
    await stopSubscriber();
    await stopPublisher();
    await stopBroker();
    httpServer.close();
    
    qosEngine.destroy();
    bleMesh.destroy();
    
    logger.info('All services stopped. Goodbye.');
    process.exit(0);
  } catch (err) {
    logger.error(`Error during shutdown: ${err.message}`);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (err) => {
  logger.error(`Uncaught exception: ${err.message}`);
  logger.error(err.stack);
});

// Start the system
start();
