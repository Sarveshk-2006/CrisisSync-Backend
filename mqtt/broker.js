/**
 * CrisisSync Stage 2 — MQTT Broker (Aedes)
 * 
 * In-process MQTT broker that handles all pub-sub routing.
 * Uses Aedes — a pure Node.js MQTT broker — eliminating the need
 * for external Mosquitto installation during development.
 * 
 * Networking concepts demonstrated:
 * - MQTT publish-subscribe protocol
 * - Topic-based message routing
 * - QoS 0/1/2 delivery guarantees
 * - Client authentication and authorization
 */

const aedes = require('aedes');
const net = require('net');
const ws = require('ws');
const http = require('http');
const logger = require('../utils/logger');
const mqttConfig = require('../config/mqtt');

let aedesInstance = null;
let tcpServer = null;
let wsServer = null;
let httpServer = null;

/**
 * Start the MQTT broker on TCP and WebSocket transports
 */
function startBroker() {
  return new Promise((resolve, reject) => {
    try {
      // Create Aedes broker instance
      aedesInstance = aedes({
        id: 'CrisisSync-Stage2-Broker',
        heartbeatInterval: 60000,
        connectTimeout: 30000,
      });

      // ── Authentication handler ──
      aedesInstance.authenticate = (client, username, password, callback) => {
        logger.log('mqtt', `Client connecting: ${client.id} (user: ${username || 'anonymous'})`);
        // In production, validate credentials against user database
        // For now, accept all connections
        callback(null, true);
      };

      // ── Authorization — publish ──
      aedesInstance.authorizePublish = (client, packet, callback) => {
        const topic = packet.topic;
        logger.log('mqtt', `PUBLISH authorized: ${client?.id || 'broker'} → ${topic} [QoS ${packet.qos}]`);
        callback(null);
      };

      // ── Authorization — subscribe ──
      aedesInstance.authorizeSubscribe = (client, sub, callback) => {
        logger.log('mqtt', `SUBSCRIBE authorized: ${client.id} → ${sub.topic} [QoS ${sub.qos}]`);
        callback(null, sub);
      };

      // ── Event: Client connected ──
      aedesInstance.on('client', (client) => {
        logger.info(`📡 MQTT client connected: ${client.id}`);
      });

      // ── Event: Client disconnected ──
      aedesInstance.on('clientDisconnect', (client) => {
        logger.info(`📡 MQTT client disconnected: ${client.id}`);
      });

      // ── Event: Message published ──
      aedesInstance.on('publish', (packet, client) => {
        // Filter out internal $SYS topics
        if (packet.topic.startsWith('$SYS')) return;
        
        const clientId = client ? client.id : 'broker';
        logger.log('mqtt', `📨 Message on ${packet.topic} from ${clientId} [QoS ${packet.qos}] (${packet.payload.length} bytes)`);
      });

      // ── Event: Subscription ──
      aedesInstance.on('subscribe', (subscriptions, client) => {
        const topics = subscriptions.map(s => s.topic).join(', ');
        logger.log('mqtt', `📋 ${client.id} subscribed to: ${topics}`);
      });

      // ── TCP Server (port 1883) ──
      const port = mqttConfig.broker.port;
      tcpServer = net.createServer(aedesInstance.handle);
      
      tcpServer.listen(port, mqttConfig.broker.host, () => {
        logger.info(`🚀 MQTT Broker (TCP) listening on port ${port}`);
      });

      // ── WebSocket Server (port 8083) for browser clients ──
      const wsPort = mqttConfig.broker.wsPort;
      httpServer = http.createServer();
      wsServer = new ws.Server({ server: httpServer });

      wsServer.on('connection', (socket, req) => {
        const stream = ws.createWebSocketStream(socket);
        aedesInstance.handle(stream);
        logger.log('mqtt', `🌐 WebSocket MQTT client connected from ${req.socket.remoteAddress}`);
      });

      httpServer.listen(wsPort, mqttConfig.broker.host, () => {
        logger.info(`🚀 MQTT Broker (WebSocket) listening on port ${wsPort}`);
        resolve(aedesInstance);
      });

      // ── Error handling ──
      tcpServer.on('error', (err) => {
        logger.error(`MQTT TCP server error: ${err.message}`);
        reject(err);
      });

      httpServer.on('error', (err) => {
        logger.error(`MQTT WebSocket server error: ${err.message}`);
      });

    } catch (err) {
      logger.error(`Failed to start MQTT broker: ${err.message}`);
      reject(err);
    }
  });
}

/**
 * Get the Aedes broker instance
 */
function getBroker() {
  return aedesInstance;
}

/**
 * Publish a message from the broker itself (server-side publish)
 * @param {string} topic
 * @param {object|string} payload
 * @param {number} qos - QoS level (0, 1, or 2)
 */
function brokerPublish(topic, payload, qos = 0) {
  if (!aedesInstance) {
    logger.error('Cannot publish — broker not started');
    return;
  }

  const message = typeof payload === 'string' ? payload : JSON.stringify(payload);

  aedesInstance.publish({
    topic,
    payload: Buffer.from(message),
    qos,
    retain: false,
  }, (err) => {
    if (err) {
      logger.error(`Broker publish error on ${topic}: ${err.message}`);
    }
  });
}

/**
 * Get connected client count
 */
function getClientCount() {
  if (!aedesInstance) return 0;
  return aedesInstance.connectedClients;
}

/**
 * Stop the MQTT broker gracefully
 */
function stopBroker() {
  return new Promise((resolve) => {
    if (aedesInstance) {
      aedesInstance.close(() => {
        logger.info('MQTT broker closed');
        if (tcpServer) tcpServer.close();
        if (httpServer) httpServer.close();
        resolve();
      });
    } else {
      resolve();
    }
  });
}

module.exports = {
  startBroker,
  getBroker,
  brokerPublish,
  getClientCount,
  stopBroker,
};
