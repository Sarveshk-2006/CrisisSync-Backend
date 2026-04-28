/**
 * CrisisSync Stage 2 — Payload Validators
 * Validates incoming Stage 1 event payloads and outbound dispatch payloads
 */

const mqttConfig = require('../config/mqtt');

/**
 * Validate a Stage 1 crisis event payload
 * @param {object} payload - Event payload from Stage 1
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validateCrisisEvent(payload) {
  const errors = [];

  if (!payload) {
    return { valid: false, errors: ['Payload is null or undefined'] };
  }

  // Required fields
  const required = ['eventId', 'sector', 'zone', 'type', 'severity', 'confidence', 'sources', 'timestamp'];
  for (const field of required) {
    if (payload[field] === undefined || payload[field] === null) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  // Validate sector
  if (payload.sector && !mqttConfig.validSectors.includes(payload.sector)) {
    errors.push(`Invalid sector: ${payload.sector}. Must be one of: ${mqttConfig.validSectors.join(', ')}`);
  }

  // Validate type
  if (payload.type && !mqttConfig.validTypes.includes(payload.type)) {
    errors.push(`Invalid type: ${payload.type}. Must be one of: ${mqttConfig.validTypes.join(', ')}`);
  }

  // Validate severity
  if (payload.severity && !mqttConfig.validSeverities.includes(payload.severity)) {
    errors.push(`Invalid severity: ${payload.severity}. Must be one of: ${mqttConfig.validSeverities.join(', ')}`);
  }

  // Validate confidence (0-1 range)
  if (payload.confidence !== undefined) {
    const conf = parseFloat(payload.confidence);
    if (isNaN(conf) || conf < 0 || conf > 1) {
      errors.push(`Invalid confidence: ${payload.confidence}. Must be between 0 and 1`);
    }
  }

  // Validate sources is array
  if (payload.sources && !Array.isArray(payload.sources)) {
    errors.push('Sources must be an array');
  }

  // Validate timestamp
  if (payload.timestamp) {
    const ts = new Date(payload.timestamp);
    if (isNaN(ts.getTime())) {
      errors.push(`Invalid timestamp: ${payload.timestamp}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Parse MQTT topic into components
 * @param {string} topic - e.g., 'crisis/factory/zoneB/fire/critical'
 * @returns {object|null}
 */
function parseCrisisTopic(topic) {
  const parts = topic.split('/');
  if (parts.length < 5 || parts[0] !== 'crisis') return null;

  return {
    sector: parts[1],
    zone: parts[2],
    type: parts[3],
    severity: parts[4],
  };
}

/**
 * Build MQTT topic from event data
 * @param {object} event
 * @returns {string}
 */
function buildCrisisTopic(event) {
  return `crisis/${event.sector}/${event.zone}/${event.type}/${event.severity}`;
}

/**
 * Build dispatch topic for a specific staff member
 * @param {string} sector
 * @param {string} role
 * @param {string} staffId
 * @returns {string}
 */
function buildDispatchTopic(sector, role, staffId) {
  return `dispatch/${sector}/${role}/${staffId}`;
}

/**
 * Build guest alert topic
 * @param {string} sector
 * @param {string} zone
 * @returns {string}
 */
function buildGuestAlertTopic(sector, zone) {
  return `alert/${sector}/${zone}/guest`;
}

/**
 * Build admin dashboard topic
 * @param {string} sector
 * @returns {string}
 */
function buildAdminTopic(sector) {
  return `admin/${sector}/dashboard`;
}

module.exports = {
  validateCrisisEvent,
  parseCrisisTopic,
  buildCrisisTopic,
  buildDispatchTopic,
  buildGuestAlertTopic,
  buildAdminTopic,
};
