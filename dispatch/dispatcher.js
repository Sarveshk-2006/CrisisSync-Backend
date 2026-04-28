/**
 * CrisisSync Stage 2 — Role Dispatcher
 * 
 * Takes triage results and publishes personalised, role-specific instructions
 * to each staff member, guest zone, and admin via MQTT and WebSocket.
 * 
 * This is what separates CrisisSync from a simple alerting system —
 * instead of broadcasting "FIRE ON FLOOR 3" to everyone, each person
 * gets a personalised, actionable instruction.
 */

const logger = require('../utils/logger');
const publisher = require('../mqtt/publisher');
const ackTracker = require('./ack-tracker');
const { triggerEscalations } = require('../triage/escalation');

// WebSocket broadcast function (set by ws-server)
let wsBroadcast = null;

/**
 * Set the WebSocket broadcast function
 */
function setWsBroadcast(fn) {
  wsBroadcast = fn;
}

/**
 * Dispatch triage results to all relevant channels
 * @param {object} triageResult - Output from the triage engine
 */
async function dispatch(triageResult) {
  const startTime = Date.now();
  logger.log('dispatch', `📤 DISPATCH START: Event ${triageResult.eventId} — ${triageResult.assignments.length} assignments`);

  // 1. Dispatch to individual staff members
  await dispatchToStaff(triageResult);

  // 2. Dispatch guest alerts
  await dispatchToGuests(triageResult);

  // 3. Dispatch admin dashboard update
  await dispatchToAdmin(triageResult);

  // 4. Trigger external escalations (fire dept, EMS, police)
  if (triageResult.escalations && triageResult.escalations.length > 0) {
    await triggerEscalations(triageResult.escalations);
  }

  // 5. Start acknowledgement tracking
  for (const assignment of triageResult.assignments) {
    if (assignment.staffId) {
      ackTracker.trackAssignment(
        assignment.staffId,
        triageResult.eventId,
        assignment.role,
        assignment.task
      );
    }
  }

  // 6. Broadcast via WebSocket (for Stage 3 real-time updates)
  if (wsBroadcast) {
    wsBroadcast({
      type: 'crisis_dispatch',
      data: {
        eventId: triageResult.eventId,
        severity: triageResult.effectiveSeverity,
        crisisType: triageResult.type,
        sector: triageResult.sector,
        zone: triageResult.zone,
        assignments: triageResult.assignments.map(a => ({
          role: a.role,
          staffName: a.staffName,
          status: a.status,
          task: a.task,
        })),
        guestInstruction: triageResult.guestInstruction,
        adminBrief: triageResult.adminBrief,
        escalations: triageResult.escalations,
        timestamp: triageResult.timestamp,
      },
    });
  }

  const dispatchTime = Date.now() - startTime;
  logger.log('dispatch', `✅ DISPATCH COMPLETE: Event ${triageResult.eventId} — ${dispatchTime}ms total`);

  return { dispatched: true, latencyMs: dispatchTime };
}

/**
 * Send personalised instructions to each assigned staff member
 */
async function dispatchToStaff(triageResult) {
  const { instructions, sector } = triageResult;
  
  for (const staffInstr of instructions.staff) {
    const qos = triageResult.effectiveSeverity === 'critical' ? 2 : 1;
    
    publisher.publishDispatch(
      sector,
      staffInstr.role,
      staffInstr.staffId,
      {
        type: 'crisis_task',
        eventId: staffInstr.eventId,
        severity: staffInstr.severity,
        crisisType: staffInstr.type,
        zone: staffInstr.zone,
        message: staffInstr.message,
        task: staffInstr.task,
        checklist: staffInstr.checklist,
        requiresAck: true,
      },
      qos
    );

    logger.log('dispatch', `  📱 Staff: ${staffInstr.staffName} (${staffInstr.role}) → ${staffInstr.task}`);
  }
}

/**
 * Send evacuation/shelter instructions to guests in affected zone
 */
async function dispatchToGuests(triageResult) {
  const { instructions, sector, zone } = triageResult;
  const qos = triageResult.effectiveSeverity === 'critical' ? 2 : 1;

  publisher.publishGuestAlert(
    sector,
    zone,
    {
      type: 'guest_alert',
      eventId: triageResult.eventId,
      severity: triageResult.effectiveSeverity,
      crisisType: triageResult.type,
      message: instructions.guest.message,
      zone,
      nearestExit: _getNearestExit(sector, zone),
    },
    qos
  );

  logger.log('dispatch', `  📢 Guest alert sent to ${sector}/${zone}`);
}

/**
 * Send admin dashboard update with full event summary
 */
async function dispatchToAdmin(triageResult) {
  publisher.publishAdminUpdate(
    triageResult.sector,
    {
      type: 'admin_update',
      eventId: triageResult.eventId,
      severity: triageResult.effectiveSeverity,
      crisisType: triageResult.type,
      zone: triageResult.zone,
      message: triageResult.adminBrief,
      assignments: triageResult.assignments,
      escalations: triageResult.escalations,
      triageLatencyMs: triageResult.triageLatencyMs,
      confidence: triageResult.confidence,
    },
    1
  );

  logger.log('dispatch', `  📊 Admin update sent for ${triageResult.sector}`);
}

/**
 * Get nearest exit for a zone (simplified mapping)
 */
function _getNearestExit(sector, zone) {
  const exits = {
    hospitality: { floor1: 'Main Lobby Exit', floor2: 'East Stairwell B', floor3: 'West Stairwell A', lobby: 'Front Entrance', default: 'Nearest Fire Exit' },
    healthcare: { ward1: 'North Stairwell', ward2: 'South Stairwell', icu: 'Emergency Corridor', default: 'Nearest Exit' },
    education: { blockA: 'Main Gate', blockB: 'Side Gate B', library: 'Library Emergency Exit', default: 'Assembly Ground' },
    industrial: { zoneA: 'Gate 1', zoneB: 'Gate 2', warehouse: 'Loading Bay Exit', default: 'Nearest Assembly Point' },
    transport: { terminal1: 'Exit A', terminal2: 'Exit B', gate1: 'Terminal Exit', default: 'Nearest Terminal Exit' },
    public: { hall1: 'Exit Gate 1', hall2: 'Exit Gate 2', entrance: 'Main Gate', default: 'Nearest Exit' },
  };

  const sectorExits = exits[sector] || {};
  return sectorExits[zone] || sectorExits.default || 'Nearest Emergency Exit';
}

module.exports = { dispatch, setWsBroadcast };
