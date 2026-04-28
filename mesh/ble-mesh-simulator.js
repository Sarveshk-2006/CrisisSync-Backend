/**
 * CrisisSync Stage 2 — BLE Mesh Simulator
 * 
 * Simulates BLE (Bluetooth Low Energy) mesh networking for offline-first
 * crisis alert propagation. When Wi-Fi is down, alerts flood through the
 * mesh network using TTL-limited broadcast.
 * 
 * Networking concepts demonstrated:
 * - Mesh networking (flooding with TTL)
 * - Store-and-forward routing
 * - Delay-tolerant networking (DTN)
 * - Infrastructure failure resilience
 */

const logger = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

class BLEMeshSimulator {
  constructor() {
    this.enabled = process.env.BLE_MESH_ENABLED !== 'false';
    this.maxTTL = parseInt(process.env.BLE_MESH_TTL) || 5;
    this.peerCount = parseInt(process.env.BLE_MESH_PEER_COUNT) || 8;
    this.delayMs = parseInt(process.env.BLE_MESH_DELAY_MS) || 200;

    // Simulated mesh peers (ESP32 nodes + mobile phones)
    this.peers = [];
    this.messagesSeen = new Set();
    this.storeForwardQueue = []; // Messages waiting for Wi-Fi reconnection
    this.wifiStatus = true;

    // Stats
    this.stats = {
      messagesBroadcast: 0,
      hopsTotal: 0,
      storeForwardCount: 0,
      reconnections: 0,
    };

    if (this.enabled) {
      this._initializePeers();
    }
  }

  /**
   * Initialize simulated mesh peers
   */
  _initializePeers() {
    for (let i = 0; i < this.peerCount; i++) {
      const isEsp32 = i < Math.ceil(this.peerCount / 2);
      this.peers.push({
        id: isEsp32 ? `ESP32-${String(i + 1).padStart(3, '0')}` : `PHONE-${String(i + 1).padStart(3, '0')}`,
        type: isEsp32 ? 'esp32' : 'mobile',
        zone: `zone${String.fromCharCode(65 + (i % 6))}`, // zoneA - zoneF
        hasWifi: true,
        neighbors: [],
        messageQueue: [],
      });
    }

    // Build neighbor graph (each peer connects to 2-3 nearby peers)
    for (let i = 0; i < this.peers.length; i++) {
      const peer = this.peers[i];
      // Connect to adjacent peers
      if (i > 0) peer.neighbors.push(this.peers[i - 1].id);
      if (i < this.peers.length - 1) peer.neighbors.push(this.peers[i + 1].id);
      // Connect to one random peer for redundancy
      const randomIdx = Math.floor(Math.random() * this.peers.length);
      if (randomIdx !== i) peer.neighbors.push(this.peers[randomIdx].id);
    }

    logger.log('mesh', `📶 BLE Mesh initialized: ${this.peers.length} peers, TTL=${this.maxTTL}`);
  }

  /**
   * Broadcast a crisis alert via BLE mesh
   * Simulates flooding with TTL-limited propagation
   * 
   * @param {object} event - Crisis event to broadcast
   * @returns {object} - Broadcast result with hop count and delivery info
   */
  async broadcastAlert(event) {
    if (!this.enabled) {
      return { sent: false, reason: 'BLE mesh disabled' };
    }

    const meshMessageId = `mesh-${uuidv4().slice(0, 8)}`;
    this.messagesSeen.clear(); // Reset for new broadcast

    logger.log('mesh', `📶 BLE MESH BROADCAST: ${event.eventId} (TTL=${this.maxTTL})`);

    // Start from the first peer (originating device)
    const originPeer = this.peers[0];
    const result = await this._floodMessage(originPeer, {
      meshId: meshMessageId,
      eventId: event.eventId,
      payload: event,
      ttl: this.maxTTL,
      originPeer: originPeer.id,
      hops: 0,
      path: [originPeer.id],
    });

    this.stats.messagesBroadcast++;

    // Check if any peer with Wi-Fi received it
    const wifiPeer = this._findWifiPeer();
    if (wifiPeer) {
      logger.log('mesh', `📡 Peer ${wifiPeer.id} has Wi-Fi — publishing to MQTT broker on behalf of mesh`);
      result.mqttRelay = true;
      result.relayPeer = wifiPeer.id;
    } else {
      // Store-and-forward: queue for later
      this.storeForwardQueue.push({
        event,
        storedAt: Date.now(),
        meshId: meshMessageId,
      });
      this.stats.storeForwardCount++;
      logger.log('mesh', `💾 No Wi-Fi peers available — message stored for forward (queue: ${this.storeForwardQueue.length})`);
      result.mqttRelay = false;
      result.storedForForward = true;
    }

    return result;
  }

  /**
   * Simulate flooding algorithm with TTL
   */
  async _floodMessage(peer, message) {
    const result = {
      sent: true,
      totalHops: 0,
      peersReached: [],
      maxDepth: 0,
    };

    // Already seen this message
    if (this.messagesSeen.has(`${peer.id}:${message.meshId}`)) {
      return result;
    }
    this.messagesSeen.add(`${peer.id}:${message.meshId}`);
    result.peersReached.push(peer.id);

    // TTL expired
    if (message.ttl <= 0) {
      logger.log('mesh', `  ⛔ TTL expired at ${peer.id} — message not forwarded`);
      return result;
    }

    // Simulate BLE transmission delay
    await new Promise(resolve => setTimeout(resolve, this.delayMs));

    logger.log('mesh', `  📶 ${peer.id} received alert (TTL=${message.ttl}, hop=${message.hops})`);

    // Rebroadcast to neighbors
    for (const neighborId of peer.neighbors) {
      const neighbor = this.peers.find(p => p.id === neighborId);
      if (!neighbor) continue;

      if (this.messagesSeen.has(`${neighborId}:${message.meshId}`)) continue;

      const childResult = await this._floodMessage(neighbor, {
        ...message,
        ttl: message.ttl - 1,
        hops: message.hops + 1,
        path: [...message.path, neighborId],
      });

      result.totalHops += childResult.totalHops + 1;
      result.peersReached.push(...childResult.peersReached);
      result.maxDepth = Math.max(result.maxDepth, message.hops + 1);
    }

    this.stats.hopsTotal += result.totalHops;
    return result;
  }

  /**
   * Find first peer with Wi-Fi connectivity
   */
  _findWifiPeer() {
    return this.peers.find(p => p.hasWifi);
  }

  /**
   * Simulate Wi-Fi going down (all peers lose connectivity)
   */
  simulateWifiDown() {
    this.wifiStatus = false;
    this.peers.forEach(p => p.hasWifi = false);
    logger.log('mesh', `📵 Wi-Fi DOWN — all peers switched to BLE mesh only`);
  }

  /**
   * Simulate Wi-Fi reconnection → flush store-and-forward queue
   */
  simulateWifiReconnect() {
    this.wifiStatus = true;
    // Reconnect random subset of peers
    const reconnectCount = Math.ceil(this.peers.length * 0.6);
    for (let i = 0; i < reconnectCount; i++) {
      this.peers[i].hasWifi = true;
    }

    logger.log('mesh', `📡 Wi-Fi RESTORED — ${reconnectCount} peers reconnected`);
    this.stats.reconnections++;

    // Flush stored messages
    const flushed = this.storeForwardQueue.length;
    const messages = [...this.storeForwardQueue];
    this.storeForwardQueue = [];

    if (flushed > 0) {
      logger.log('mesh', `📤 Flushing ${flushed} stored messages to MQTT broker`);
    }

    return messages;
  }

  /**
   * Get mesh status
   */
  getStatus() {
    return {
      enabled: this.enabled,
      peerCount: this.peers.length,
      wifiStatus: this.wifiStatus,
      storeForwardQueueLength: this.storeForwardQueue.length,
      stats: { ...this.stats },
      peers: this.peers.map(p => ({
        id: p.id, type: p.type, zone: p.zone,
        hasWifi: p.hasWifi, neighborCount: p.neighbors.length,
      })),
    };
  }

  destroy() {
    this.peers = [];
    this.messagesSeen.clear();
    this.storeForwardQueue = [];
  }
}

module.exports = new BLEMeshSimulator();
