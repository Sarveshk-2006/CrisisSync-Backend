/**
 * CrisisSync Stage 2 — Stage 1 Event Simulator
 * 
 * Simulates crisis events from Stage 1's sensor fusion engine.
 * Publishes MQTT events in the exact format Stage 2 expects.
 * 
 * Usage: node test/simulate-stage1.js
 */

require('dotenv').config();

const mqtt = require('mqtt');
const { v4: uuidv4 } = require('uuid');

const BROKER_URL = `mqtt://127.0.0.1:${process.env.MQTT_PORT || 1883}`;

// Scenario definitions
const scenarios = [
  {
    name: '🔥 Hotel Fire — Floor 2 (CRITICAL)',
    event: {
      sector: 'hospitality', zone: 'floor2', type: 'fire', severity: 'critical',
      confidence: 0.95, sources: ['smoke_sensor', 'thermal_camera', 'manual_alarm'],
      nodeId: 'ESP32-HTL-F2-01', location: { building: 'Main Hotel', floor: 2, wing: 'East' },
    },
    delay: 0,
  },
  {
    name: '🏥 Hospital Medical Emergency — ICU (HIGH)',
    event: {
      sector: 'healthcare', zone: 'icu', type: 'medical', severity: 'high',
      confidence: 0.88, sources: ['patient_monitor', 'nurse_call'],
      nodeId: 'ESP32-HCA-ICU-01', location: { building: 'City Hospital', floor: 1, wing: 'ICU' },
    },
    delay: 3000,
  },
  {
    name: '🏫 Campus Security Threat — Block A (CRITICAL)',
    event: {
      sector: 'education', zone: 'blockA', type: 'security', severity: 'critical',
      confidence: 0.92, sources: ['cctv_ai', 'panic_button', 'app_report'],
      nodeId: 'ESP32-EDU-BA-01', location: { building: 'University Campus', block: 'A', floor: 'Ground' },
    },
    delay: 6000,
  },
  {
    name: '🏭 Factory Infrastructure Failure — Zone C (HIGH)',
    event: {
      sector: 'industrial', zone: 'zoneC', type: 'infrastructure', severity: 'high',
      confidence: 0.82, sources: ['vibration_sensor', 'power_monitor'],
      nodeId: 'ESP32-IND-ZC-01', location: { building: 'Plant 3', zone: 'C', section: 'Assembly' },
    },
    delay: 9000,
  },
  {
    name: '🏟️ Stadium Crowd Surge — Gate 2 (HIGH)',
    event: {
      sector: 'public', zone: 'gate2', type: 'crowd', severity: 'high',
      confidence: 0.90, sources: ['crowd_density_cam', 'pressure_sensor', 'turnstile_counter'],
      nodeId: 'ESP32-PUB-G2-01', location: { building: 'National Stadium', gate: 2, section: 'East Stand' },
    },
    delay: 12000,
  },
  {
    name: '⚗️ Factory Chemical Leak — Zone A (CRITICAL)',
    event: {
      sector: 'industrial', zone: 'zoneA', type: 'chemical', severity: 'critical',
      confidence: 0.97, sources: ['gas_sensor', 'chemical_detector', 'thermal_camera'],
      nodeId: 'ESP32-IND-ZA-01', location: { building: 'Chemical Plant', zone: 'A', section: 'Storage' },
    },
    delay: 15000,
  },
  {
    name: '📡 Routine Sensor Ping — Hospital Floor 1 (INFO)',
    event: {
      sector: 'healthcare', zone: 'floor1', type: 'infrastructure', severity: 'info',
      confidence: 1.0, sources: ['heartbeat_ping'],
      nodeId: 'ESP32-HCA-F1-01', location: { building: 'City Hospital', floor: 1 },
    },
    delay: 18000,
  },
];

// ═══════════════════════════════════════════
// Run Simulation
// ═══════════════════════════════════════════

console.log(`
╔═══════════════════════════════════════════════════════════╗
║    CrisisSync — Stage 1 Event Simulator                  ║
║    Simulating ${scenarios.length} crisis events from sensor fusion        ║
╚═══════════════════════════════════════════════════════════╝
`);

const client = mqtt.connect(BROKER_URL, {
  clientId: 'stage1-simulator-' + Date.now(),
  clean: true,
});

client.on('connect', () => {
  console.log(`✅ Connected to MQTT broker at ${BROKER_URL}\n`);
  console.log('Starting simulation in 2 seconds...\n');
  console.log('─'.repeat(60));

  setTimeout(() => {
    scenarios.forEach((scenario, index) => {
      setTimeout(() => {
        const event = {
          ...scenario.event,
          eventId: `EVT-${uuidv4().slice(0, 8).toUpperCase()}`,
          timestamp: new Date().toISOString(),
        };

        const topic = `crisis/${event.sector}/${event.zone}/${event.type}/${event.severity}`;
        const qos = event.severity === 'critical' ? 2 : event.severity === 'high' ? 1 : 0;

        console.log(`\n[${index + 1}/${scenarios.length}] ${scenario.name}`);
        console.log(`  Topic:    ${topic}`);
        console.log(`  QoS:      ${qos}`);
        console.log(`  EventId:  ${event.eventId}`);
        console.log(`  Sources:  ${event.sources.join(', ')}`);
        console.log(`  Confidence: ${(event.confidence * 100).toFixed(0)}%`);

        client.publish(topic, JSON.stringify(event), { qos }, (err) => {
          if (err) {
            console.log(`  ❌ Publish failed: ${err.message}`);
          } else {
            console.log(`  ✅ Published successfully`);
          }
        });

        // After last scenario
        if (index === scenarios.length - 1) {
          setTimeout(() => {
            console.log('\n' + '─'.repeat(60));
            console.log(`\n✅ Simulation complete — ${scenarios.length} events published`);
            console.log('Check the Stage 2 server logs for triage and dispatch output\n');
            console.log('You can also check:');
            console.log(`  📊 Dashboard:  http://localhost:${process.env.API_PORT || 3002}/dashboard`);
            console.log(`  🔍 Health:     http://localhost:${process.env.API_PORT || 3002}/api/health`);
            console.log(`  📋 Events:     http://localhost:${process.env.API_PORT || 3002}/api/events/active\n`);
            client.end();
          }, 3000);
        }
      }, scenario.delay);
    });
  }, 2000);
});

client.on('error', (err) => {
  console.error(`❌ Connection error: ${err.message}`);
  console.error('Make sure the Stage 2 server is running: npm start');
  process.exit(1);
});
