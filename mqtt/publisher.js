/**
 * CrisisSync Stage 2 — MQTT Publisher
 * 
 * Publishes role-specific dispatch messages, guest alerts, admin updates,
 * and node health data to Stage 3 subscriber channels.
 */

const mqtt = require('mqtt');
const logger = require('../utils/logger');
const mqttConfig = require('../config/mqtt');
const { buildDispatchTopic, buildGuestAlertTopic, buildAdminTopic } = require('../utils/validators');

let client = null;

/**
 * Connect a publisher client to the MQTT broker
 */
function startPublisher() {
  return new Promise((resolve, reject) => {
    const brokerUrl = `mqtt://127.0.0.1:${mqttConfig.broker.port}`;

    client = mqtt.connect(brokerUrl, {
      clientId: 'stage2-publisher-' + Date.now(),
      clean: true,
      reconnectPeriod: 3000,
    });

    client.on('connect', () => {
      logger.info('📤 Stage 2 publisher connected to MQTT broker');
      resolve(client);
    });

    client.on('error', (err) => {
      logger.error(`MQTT publisher error: ${err.message}`);
      reject(err);
    });
  });
}

/**
 * Publish a role-specific dispatch message to a staff member
 * @param {string} sector
 * @param {string} role
 * @param {string} staffId
 * @param {object} instruction - Personalised instruction payload
 * @param {number} qos - QoS level for delivery
 */
function publishDispatch(sector, role, staffId, instruction, qos = 1) {
  const topic = buildDispatchTopic(sector, role, staffId);
  const payload = JSON.stringify({
    ...instruction,
    _dispatchedAt: new Date().toISOString(),
    _topic: topic,
  });

  client.publish(topic, payload, { qos }, (err) => {
    if (err) {
      logger.error(`Failed to publish dispatch to ${topic}: ${err.message}`);
    } else {
      logger.log('dispatch', `📤 Dispatched to ${staffId} (${role}) on ${topic} [QoS ${qos}]`);
    }
  });
}

/**
 * Publish a guest alert to all guests in a specific zone
 * @param {string} sector
 * @param {string} zone
 * @param {object} alert - Guest alert payload
 * @param {number} qos
 */
function publishGuestAlert(sector, zone, alert, qos = 2) {
  const topic = buildGuestAlertTopic(sector, zone);
  const payload = JSON.stringify({
    ...alert,
    _publishedAt: new Date().toISOString(),
    _topic: topic,
  });

  client.publish(topic, payload, { qos }, (err) => {
    if (err) {
      logger.error(`Failed to publish guest alert to ${topic}: ${err.message}`);
    } else {
      logger.log('dispatch', `📢 Guest alert published: ${sector}/${zone} [QoS ${qos}]`);
    }
  });
}

/**
 * Publish admin dashboard update
 * @param {string} sector
 * @param {object} update - Admin dashboard payload
 */
function publishAdminUpdate(sector, update, qos = 1) {
  const topic = buildAdminTopic(sector);
  const payload = JSON.stringify({
    ...update,
    _publishedAt: new Date().toISOString(),
    _topic: topic,
  });

  client.publish(topic, payload, { qos }, (err) => {
    if (err) {
      logger.error(`Failed to publish admin update to ${topic}: ${err.message}`);
    } else {
      logger.log('dispatch', `📊 Admin update published: ${sector} [QoS ${qos}]`);
    }
  });
}

/**
 * Publish hardware node health status (from Stage 1 sensors)
 * @param {string} nodeId
 * @param {object} healthData
 */
function publishNodeHealth(nodeId, healthData) {
  const topic = `health/nodes/${nodeId}`;
  const payload = JSON.stringify({
    nodeId,
    ...healthData,
    _timestamp: new Date().toISOString(),
  });

  client.publish(topic, payload, { qos: 0 }, (err) => {
    if (err) {
      logger.error(`Failed to publish node health for ${nodeId}: ${err.message}`);
    }
  });
}

/**
 * Publish system-wide status update
 * @param {object} status
 */
function publishSystemStatus(status) {
  const topic = mqttConfig.topics.systemStatus;
  client.publish(topic, JSON.stringify(status), { qos: 0 });
}

/**
 * Get publisher client
 */
function getPublisher() {
  return client;
}

/**
 * Stop the publisher
 */
function stopPublisher() {
  return new Promise((resolve) => {
    if (client) {
      client.end(true, () => {
        logger.info('MQTT publisher disconnected');
        resolve();
      });
    } else {
      resolve();
    }
  });
}

module.exports = {
  startPublisher,
  publishDispatch,
  publishGuestAlert,
  publishAdminUpdate,
  publishNodeHealth,
  publishSystemStatus,
  getPublisher,
  stopPublisher,
};
