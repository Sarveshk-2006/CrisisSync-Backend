/**
 * CrisisSync Stage 2 — MQTT Subscriber
 * 
 * Subscribes to Stage 1 crisis events via the internal MQTT broker.
 * Validates payloads, deduplicates, and feeds into the QoS priority engine.
 */

const mqtt = require('mqtt');
const logger = require('../utils/logger');
const mqttConfig = require('../config/mqtt');
const dedup = require('../utils/dedup');
const { validateCrisisEvent, parseCrisisTopic } = require('../utils/validators');
const qosEngine = require('./qos-engine');

let client = null;

/**
 * Connect an internal MQTT client and subscribe to Stage 1 topics
 */
function startSubscriber() {
  return new Promise((resolve, reject) => {
    const brokerUrl = `mqtt://127.0.0.1:${mqttConfig.broker.port}`;

    client = mqtt.connect(brokerUrl, {
      clientId: 'stage2-subscriber-' + Date.now(),
      clean: true,
      reconnectPeriod: 3000,
      connectTimeout: 10000,
    });

    client.on('connect', () => {
      logger.info('📡 Stage 2 subscriber connected to MQTT broker');

      // Subscribe to all crisis events from Stage 1
      client.subscribe(mqttConfig.topics.crisisWildcard, { qos: 2 }, (err) => {
        if (err) {
          logger.error(`Failed to subscribe to ${mqttConfig.topics.crisisWildcard}: ${err.message}`);
          reject(err);
        } else {
          logger.info(`✅ Subscribed to: ${mqttConfig.topics.crisisWildcard} (QoS 2)`);
          resolve(client);
        }
      });

      // Subscribe to acknowledgement channel
      client.subscribe('ack/#', { qos: 1 }, (err) => {
        if (!err) logger.info('✅ Subscribed to: ack/# (QoS 1)');
      });

      // Subscribe to mesh relay channel
      client.subscribe('mesh/relay/#', { qos: 1 }, (err) => {
        if (!err) logger.info('✅ Subscribed to: mesh/relay/# (QoS 1)');
      });
    });

    client.on('message', (topic, message) => {
      try {
        // Parse the topic
        const topicParts = parseCrisisTopic(topic);

        // Handle crisis events
        if (topic.startsWith('crisis/')) {
          handleCrisisEvent(topic, message, topicParts);
          return;
        }

        // Handle acknowledgements
        if (topic.startsWith('ack/')) {
          handleAcknowledgement(topic, message);
          return;
        }

        // Handle mesh relay
        if (topic.startsWith('mesh/relay/')) {
          handleMeshRelay(topic, message);
          return;
        }

      } catch (err) {
        logger.error(`Error processing message on ${topic}: ${err.message}`);
      }
    });

    client.on('error', (err) => {
      logger.error(`MQTT subscriber error: ${err.message}`);
    });

    client.on('reconnect', () => {
      logger.warn('MQTT subscriber reconnecting...');
    });

    client.on('offline', () => {
      logger.warn('MQTT subscriber offline');
    });
  });
}

/**
 * Handle incoming crisis events from Stage 1
 */
function handleCrisisEvent(topic, message, topicParts) {
  let payload;
  try {
    payload = JSON.parse(message.toString());
  } catch (err) {
    logger.error(`Invalid JSON on ${topic}: ${err.message}`);
    return;
  }

  // Validate the payload
  const validation = validateCrisisEvent(payload);
  if (!validation.valid) {
    logger.warn(`Invalid crisis event on ${topic}: ${validation.errors.join(', ')}`);
    return;
  }

  // Deduplicate (important for QoS 1 which may deliver duplicates)
  if (dedup.isDuplicate(payload.eventId)) {
    return; // Already processed
  }

  logger.info(`🚨 CRISIS EVENT RECEIVED: [${payload.severity.toUpperCase()}] ${payload.type} in ${payload.sector}/${payload.zone}`, {
    eventId: payload.eventId,
    confidence: payload.confidence,
    sources: payload.sources,
  });

  // Enrich with topic-derived data if not present
  if (topicParts) {
    payload._topicSector = topicParts.sector;
    payload._topicZone = topicParts.zone;
  }

  // Feed into QoS priority engine
  const result = qosEngine.enqueue(payload);
  
  if (result.queued) {
    logger.log('mqtt', `Event ${payload.eventId} enqueued as ${result.position} (QoS ${result.qos})`);
  }
}

/**
 * Handle staff acknowledgement messages
 */
function handleAcknowledgement(topic, message) {
  try {
    const payload = JSON.parse(message.toString());
    logger.info(`✅ ACK received: staff ${payload.staffId} acknowledged event ${payload.eventId}`);
    
    // Forward to ack tracker (imported dynamically to avoid circular deps)
    const ackTracker = require('../dispatch/ack-tracker');
    ackTracker.processAck(payload.staffId, payload.eventId, payload.timestamp);
  } catch (err) {
    logger.error(`Invalid ack message: ${err.message}`);
  }
}

/**
 * Handle BLE mesh relay messages (events that arrived via mesh when Wi-Fi was down)
 */
function handleMeshRelay(topic, message) {
  try {
    const payload = JSON.parse(message.toString());
    logger.log('mesh', `📶 Mesh relay received from node ${payload.nodeId}: ${payload.eventId}`);
    
    // Process like a normal crisis event (dedup will catch if already processed)
    if (!dedup.isDuplicate(payload.eventId)) {
      qosEngine.enqueue(payload);
    }
  } catch (err) {
    logger.error(`Invalid mesh relay message: ${err.message}`);
  }
}

/**
 * Get subscriber client
 */
function getSubscriber() {
  return client;
}

/**
 * Stop the subscriber
 */
function stopSubscriber() {
  return new Promise((resolve) => {
    if (client) {
      client.end(true, () => {
        logger.info('MQTT subscriber disconnected');
        resolve();
      });
    } else {
      resolve();
    }
  });
}

module.exports = {
  startSubscriber,
  getSubscriber,
  stopSubscriber,
};
