/**
 * CrisisSync Stage 2 — External Escalation Service
 * 
 * Simulates auto-contacting external emergency services (fire, EMS, police, NDMA)
 * when a CRITICAL event occurs. In production, these would be real API calls.
 */

const logger = require('../utils/logger');

const escalationEndpoints = {
  fire_dept: process.env.FIRE_DEPT_API || 'http://localhost:9001/fire',
  ems: process.env.EMS_API || 'http://localhost:9001/ems',
  police: process.env.POLICE_API || 'http://localhost:9001/police',
  ndma: process.env.NDMA_API || 'http://localhost:9001/ndma',
};

const escalationLog = [];

/**
 * Trigger external escalation
 * @param {object[]} escalations - Array of escalation objects from triage
 */
async function triggerEscalations(escalations) {
  if (!escalations || escalations.length === 0) return;

  for (const escalation of escalations) {
    const service = escalation.service;
    const endpoint = escalationEndpoints[service];

    logger.info(`🚨 EXTERNAL ESCALATION: Auto-contacting ${service.toUpperCase()} for event ${escalation.eventId}`);
    logger.info(`   → Endpoint: ${endpoint}`);
    logger.info(`   → Type: ${escalation.details.type} | Severity: ${escalation.details.severity}`);
    logger.info(`   → Location: ${escalation.details.sector}/${escalation.details.zone}`);

    // Simulate API call (in production, use fetch/axios)
    const record = {
      service,
      endpoint,
      eventId: escalation.eventId,
      details: escalation.details,
      status: 'simulated',
      triggeredAt: new Date().toISOString(),
      responseTime: Math.floor(Math.random() * 200) + 50, // Simulated response time
    };

    // In production, we would do:
    // try {
    //   const response = await fetch(endpoint, {
    //     method: 'POST',
    //     headers: { 'Content-Type': 'application/json' },
    //     body: JSON.stringify(escalation.details),
    //   });
    //   record.status = response.ok ? 'confirmed' : 'failed';
    //   record.httpStatus = response.status;
    // } catch (err) {
    //   record.status = 'failed';
    //   record.error = err.message;
    // }

    escalationLog.push(record);
    logger.info(`   ✅ ${service.toUpperCase()} contacted successfully (simulated) — ${record.responseTime}ms`);
  }
}

/**
 * Get escalation history
 */
function getEscalationLog() {
  return escalationLog;
}

/**
 * Get escalation status for a specific event
 */
function getEventEscalations(eventId) {
  return escalationLog.filter(e => e.eventId === eventId);
}

module.exports = { triggerEscalations, getEscalationLog, getEventEscalations };
