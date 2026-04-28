/**
 * CrisisSync Stage 2 — MQTT Configuration
 * Defines broker settings, topic schema, and QoS mappings
 */

module.exports = {
  broker: {
    port: parseInt(process.env.MQTT_PORT) || 1883,
    wsPort: parseInt(process.env.MQTT_WS_PORT) || 8083,
    host: process.env.MQTT_HOST || '0.0.0.0',
  },

  /**
   * Topic Schema: crisis/{sector}/{zone}/{type}/{severity}
   * 
   * Sectors: hospitality, healthcare, education, industrial, transport, public
   * Zones: floor1..N, zoneA..Z, gate1..N, block1..N
   * Types: fire, medical, security, infrastructure, crowd, chemical, weather
   * Severity: critical, high, medium, low, info
   */
  topics: {
    // Inbound from Stage 1
    crisisWildcard: 'crisis/#',
    crisisPattern: 'crisis/{sector}/{zone}/{type}/{severity}',

    // Outbound to Stage 3
    roleDispatch: 'dispatch/{sector}/{role}/{staffId}',
    guestAlert: 'alert/{sector}/{zone}/guest',
    adminPanel: 'admin/{sector}/dashboard',
    nodeHealth: 'health/nodes/{nodeId}',
    systemStatus: 'system/status',

    // Internal
    triageResult: 'internal/triage/{eventId}',
    ackChannel: 'ack/{staffId}/{eventId}',
    meshRelay: 'mesh/relay/{nodeId}',
  },

  /**
   * QoS Mapping — severity to MQTT QoS level
   * 
   * QoS 0 (at most once)  → info, low severity
   * QoS 1 (at least once) → medium, high severity  
   * QoS 2 (exactly once)  → critical severity
   */
  qosMap: {
    critical: 2,
    high: 1,
    medium: 1,
    low: 0,
    info: 0,
  },

  // Valid values for topic segments
  validSectors: ['hospitality', 'healthcare', 'education', 'industrial', 'transport', 'public'],
  validTypes: ['fire', 'medical', 'security', 'infrastructure', 'crowd', 'chemical', 'weather'],
  validSeverities: ['critical', 'high', 'medium', 'low', 'info'],
};
