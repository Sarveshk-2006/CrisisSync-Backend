/**
 * CrisisSync Stage 2 — WebSocket Server
 * 
 * Provides real-time push channel to Stage 3 app clients.
 * Each client subscribes to role-based channels.
 * Fallback transport when MQTT WebSocket is not available.
 */

const WebSocket = require('ws');
const logger = require('../utils/logger');

let wss = null;
const channels = new Map(); // channelName → Set of ws clients

/**
 * Start the WebSocket server
 * @param {http.Server} httpServer - Express HTTP server to attach to
 */
function startWebSocketServer(httpServer) {
  wss = new WebSocket.Server({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const clientIp = req.socket.remoteAddress;
    const clientId = `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    ws._clientId = clientId;
    ws._channels = new Set();

    logger.info(`🌐 WebSocket client connected: ${clientId} from ${clientIp}`);

    // Send welcome message
    ws.send(JSON.stringify({
      type: 'connected',
      clientId,
      message: 'Connected to CrisisSync Stage 2 WebSocket server',
      timestamp: new Date().toISOString(),
    }));

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        handleClientMessage(ws, msg);
      } catch (err) {
        logger.warn(`Invalid WebSocket message from ${clientId}: ${err.message}`);
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
      }
    });

    ws.on('close', () => {
      logger.info(`🌐 WebSocket client disconnected: ${clientId}`);
      // Remove from all channels
      for (const channel of ws._channels) {
        const subscribers = channels.get(channel);
        if (subscribers) {
          subscribers.delete(ws);
          if (subscribers.size === 0) channels.delete(channel);
        }
      }
    });

    ws.on('error', (err) => {
      logger.error(`WebSocket error for ${clientId}: ${err.message}`);
    });
  });

  logger.info(`🌐 WebSocket server started on path /ws`);
  return wss;
}

/**
 * Handle incoming client messages
 */
function handleClientMessage(ws, msg) {
  switch (msg.type) {
    case 'subscribe':
      // Client subscribes to a role channel
      if (msg.channel) {
        if (!channels.has(msg.channel)) channels.set(msg.channel, new Set());
        channels.get(msg.channel).add(ws);
        ws._channels.add(msg.channel);
        
        logger.info(`📋 WS client ${ws._clientId} subscribed to: ${msg.channel}`);
        ws.send(JSON.stringify({ type: 'subscribed', channel: msg.channel }));
      }
      break;

    case 'unsubscribe':
      if (msg.channel) {
        const subs = channels.get(msg.channel);
        if (subs) {
          subs.delete(ws);
          ws._channels.delete(msg.channel);
        }
        ws.send(JSON.stringify({ type: 'unsubscribed', channel: msg.channel }));
      }
      break;

    case 'ack':
      // Staff acknowledges a task
      if (msg.staffId && msg.eventId) {
        logger.info(`✅ WS ACK: ${msg.staffId} → event ${msg.eventId}`);
        const ackTracker = require('../dispatch/ack-tracker');
        ackTracker.processAck(msg.staffId, msg.eventId, new Date().toISOString());
      }
      break;

    case 'ping':
      ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
      break;

    default:
      ws.send(JSON.stringify({ type: 'error', message: `Unknown message type: ${msg.type}` }));
  }
}

/**
 * Broadcast a message to all connected clients
 * @param {object} data - Message data to broadcast
 */
function broadcast(data) {
  if (!wss) return;

  const message = JSON.stringify(data);
  let sent = 0;

  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
      sent++;
    }
  });

  if (sent > 0) {
    logger.log('dispatch', `🌐 WS broadcast to ${sent} clients`);
  }
}

/**
 * Send message to a specific channel
 * @param {string} channelName
 * @param {object} data
 */
function sendToChannel(channelName, data) {
  const subscribers = channels.get(channelName);
  if (!subscribers || subscribers.size === 0) return;

  const message = JSON.stringify({ channel: channelName, ...data });

  subscribers.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

/**
 * Get WebSocket server status
 */
function getStatus() {
  return {
    clients: wss ? wss.clients.size : 0,
    channels: Object.fromEntries(
      Array.from(channels.entries()).map(([k, v]) => [k, v.size])
    ),
  };
}

module.exports = {
  startWebSocketServer,
  broadcast,
  sendToChannel,
  getStatus,
};
