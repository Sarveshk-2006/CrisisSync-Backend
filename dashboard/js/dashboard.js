/**
 * CrisisSync Stage 2 — Dashboard JavaScript
 * Real-time dashboard with WebSocket + REST polling
 */

const API_BASE = window.location.origin + '/api';
const WS_URL = `ws://${window.location.host}/ws`;

let ws = null;
let feedPaused = false;
let eventCards = [];

// ═══ Initialize ═══
document.addEventListener('DOMContentLoaded', () => {
  updateClock();
  setInterval(updateClock, 1000);
  connectWebSocket();
  fetchSystemData();
  setInterval(fetchSystemData, 3000);
  setupButtons();
});

// ═══ Clock ═══
function updateClock() {
  const now = new Date();
  document.getElementById('navClock').textContent = now.toLocaleTimeString('en-GB');
}

// ═══ WebSocket Connection ═══
function connectWebSocket() {
  ws = new WebSocket(WS_URL);

  ws.onopen = () => {
    console.log('WebSocket connected');
    setStatus('online', 'All Systems Operational');
    ws.send(JSON.stringify({ type: 'subscribe', channel: 'admin' }));
    ws.send(JSON.stringify({ type: 'subscribe', channel: 'events' }));
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === 'crisis_dispatch') {
        addEventCard(data.data);
      }
    } catch (e) { console.error('WS parse error:', e); }
  };

  ws.onclose = () => {
    setStatus('offline', 'Reconnecting...');
    setTimeout(connectWebSocket, 3000);
  };

  ws.onerror = () => { setStatus('offline', 'Connection Error'); };
}

function setStatus(status, text) {
  const dot = document.querySelector('.status-dot');
  const label = document.querySelector('.status-text');
  dot.className = 'status-dot ' + (status === 'online' ? 'online' : '');
  label.textContent = text;
}

// ═══ Fetch System Data (REST polling) ═══
async function fetchSystemData() {
  try {
    const res = await fetch(API_BASE + '/system/overview');
    if (!res.ok) return;
    const data = await res.json();
    updateStats(data);
    updateQoS(data.qos);
    updateMesh(data.mesh);
  } catch (e) { /* retry next cycle */ }

  try {
    const ackRes = await fetch(API_BASE + '/ack/pending');
    if (ackRes.ok) {
      const ackData = await ackRes.json();
      updateAcks(ackData);
    }
  } catch (e) { /* retry */ }

  try {
    const escRes = await fetch(API_BASE + '/escalations');
    if (escRes.ok) {
      const escData = await escRes.json();
      updateEscalations(escData);
    }
  } catch (e) { /* retry */ }

  try {
    const evtRes = await fetch(API_BASE + '/events/active');
    if (evtRes.ok) {
      const evtData = await evtRes.json();
      if (evtData.events && evtData.events.length > 0) {
        evtData.events.forEach(evt => {
          if (!eventCards.includes(evt.eventId)) {
            fetchAndDisplayEvent(evt.eventId);
          }
        });
      }
    }
  } catch (e) { /* retry */ }
}

async function fetchAndDisplayEvent(eventId) {
  try {
    const res = await fetch(API_BASE + '/events/' + eventId);
    if (res.ok) {
      const data = await res.json();
      addEventCard(data);
    }
  } catch (e) { /* skip */ }
}

// ═══ Update Stats Cards ═══
function updateStats(data) {
  const qos = data.qos || {};
  const stats = qos.stats || {};
  document.getElementById('criticalCount').textContent = stats.criticalCount || 0;
  document.getElementById('highCount').textContent = stats.highCount || 0;
  document.getElementById('normalCount').textContent = stats.normalCount || 0;
  document.getElementById('mqttClients').textContent = data.mqtt?.clients || 0;

  const ack = data.ack || {};
  const total = (ack.acknowledged || 0) + (ack.pendingCount || 0);
  const rate = total > 0 ? Math.round((ack.acknowledged / total) * 100) : 0;
  document.getElementById('ackRate').textContent = rate + '%';

  const mesh = data.mesh || {};
  document.getElementById('meshPeers').textContent = mesh.peerCount || 0;
}

// ═══ Update QoS Panel ═══
function updateQoS(qos) {
  if (!qos) return;
  const queues = qos.queues || {};
  const stats = qos.stats || {};
  const maxQ = Math.max(queues.critical || 0, queues.high || 0, queues.normal || 0, 1);

  document.getElementById('queueCritical').style.width = ((queues.critical || 0) / maxQ * 100) + '%';
  document.getElementById('queueHigh').style.width = ((queues.high || 0) / maxQ * 100) + '%';
  document.getElementById('queueNormal').style.width = ((queues.normal || 0) / maxQ * 100) + '%';
  document.getElementById('queueCriticalCount').textContent = queues.critical || 0;
  document.getElementById('queueHighCount').textContent = queues.high || 0;
  document.getElementById('queueNormalCount').textContent = queues.normal || 0;
  document.getElementById('qosProcessed').textContent = stats.totalProcessed || 0;
  document.getElementById('qosThrottled').textContent = stats.throttled || 0;
  document.getElementById('qos2Count').textContent = stats.qos2Guaranteed || 0;
}

// ═══ Update Mesh Panel ═══
function updateMesh(mesh) {
  if (!mesh) return;
  const grid = document.getElementById('meshGrid');
  const peers = mesh.peers || [];

  if (grid.children.length === 0 || grid.children.length !== peers.length) {
    grid.innerHTML = peers.map(p => `
      <div class="mesh-peer ${p.hasWifi ? 'wifi-on' : 'wifi-off'}" id="peer-${p.id}">
        <div class="peer-icon">${p.type === 'esp32' ? '🔧' : '📱'}</div>
        <div class="peer-id">${p.id}</div>
        <div class="peer-wifi">${p.hasWifi ? '📶 WiFi' : '📵 BLE'}</div>
      </div>
    `).join('');
  } else {
    peers.forEach(p => {
      const el = document.getElementById('peer-' + p.id);
      if (el) {
        el.className = 'mesh-peer ' + (p.hasWifi ? 'wifi-on' : 'wifi-off');
        el.querySelector('.peer-wifi').textContent = p.hasWifi ? '📶 WiFi' : '📵 BLE';
      }
    });
  }

  const wifiEl = document.getElementById('meshWifi');
  wifiEl.textContent = mesh.wifiStatus ? 'ONLINE' : 'OFFLINE';
  wifiEl.className = mesh.wifiStatus ? 'status-on' : 'status-off';
  document.getElementById('meshQueue').textContent = mesh.storeForwardQueueLength || 0;
  document.getElementById('meshBroadcasts').textContent = mesh.stats?.messagesBroadcast || 0;
}

// ═══ Update Ack Panel ═══
function updateAcks(data) {
  const list = document.getElementById('ackList');
  const pending = data.pending || [];

  if (pending.length === 0) {
    const stats = data.stats || {};
    list.innerHTML = `<div class="ack-empty">Acked: ${stats.acknowledged || 0} | Pending: ${stats.pendingCount || 0} | Timed out: ${stats.timedOut || 0}</div>`;
    return;
  }

  list.innerHTML = pending.map(a => `
    <div class="ack-item">
      <div class="ack-info">
        <span class="ack-role">${a.role} — ${a.staffId}</span>
        <span class="ack-task">${a.task}</span>
      </div>
      <span class="ack-status-badge ${a.status}">${a.status}</span>
    </div>
  `).join('');
}

// ═══ Update Escalation Panel ═══
function updateEscalations(data) {
  const list = document.getElementById('escalationList');
  const escs = data.escalations || [];

  if (escs.length === 0) {
    list.innerHTML = '<div class="esc-empty">No escalations triggered</div>';
    return;
  }

  list.innerHTML = escs.map(e => `
    <div class="esc-item">
      <span class="esc-service">${getServiceIcon(e.service)} ${e.service}</span>
      <span class="esc-details">${e.details?.type || ''} in ${e.details?.sector || ''}/${e.details?.zone || ''}</span>
      <span class="esc-time">${e.responseTime || 0}ms</span>
    </div>
  `).join('');
}

function getServiceIcon(service) {
  const icons = { fire_dept: '🚒', ems: '🚑', police: '🚓', ndma: '🏛️' };
  return icons[service] || '📞';
}

// ═══ Add Event Card ═══
function addEventCard(data) {
  if (feedPaused) return;
  if (eventCards.includes(data.eventId)) return;
  eventCards.push(data.eventId);

  const feed = document.getElementById('eventFeed');
  const empty = feed.querySelector('.feed-empty');
  if (empty) empty.remove();

  const severity = data.effectiveSeverity || data.severity || 'info';
  const crisisType = data.type || data.crisisType || 'unknown';
  const sector = data.sector || 'unknown';
  const zone = data.zone || 'unknown';
  const time = data.timestamp ? new Date(data.timestamp).toLocaleTimeString('en-GB') : new Date().toLocaleTimeString('en-GB');

  const card = document.createElement('div');
  card.className = `event-card severity-${severity}`;
  card.innerHTML = `
    <div class="event-header">
      <span class="event-severity ${severity}">${severity}</span>
      <span class="event-time">${time}</span>
    </div>
    <div class="event-title">${getTypeIcon(crisisType)} ${crisisType.charAt(0).toUpperCase() + crisisType.slice(1)} — ${sector}/${zone}</div>
    <div class="event-meta">
      <span>📋 Event: ${data.eventId || 'N/A'}</span>
      <span>🎯 Confidence: ${data.confidence ? (data.confidence * 100).toFixed(0) + '%' : 'N/A'}</span>
      <span>⏱️ Triage: ${data.triageLatencyMs || 'N/A'}ms</span>
    </div>
    ${renderAssignments(data.assignments)}
  `;

  feed.insertBefore(card, feed.firstChild);
  if (feed.children.length > 50) feed.removeChild(feed.lastChild);
}

function getTypeIcon(type) {
  const icons = { fire: '🔥', medical: '🏥', security: '🔒', infrastructure: '⚙️', crowd: '👥', chemical: '⚗️', weather: '🌪️' };
  return icons[type] || '⚠️';
}

function renderAssignments(assignments) {
  if (!assignments || assignments.length === 0) return '';
  return `<div class="event-assignments">${assignments.map(a => `
    <div class="assignment-item">
      <span class="assignment-status ${a.status}"></span>
      <strong>${a.role}</strong> → ${a.staffName || a.staff || 'Unassigned'}: ${a.task || ''}
    </div>`).join('')}</div>`;
}

// ═══ Button Handlers ═══
function setupButtons() {
  document.getElementById('btnClearFeed').addEventListener('click', () => {
    document.getElementById('eventFeed').innerHTML = '<div class="feed-empty"><div class="empty-icon">📡</div><p>Feed cleared. Waiting for new events...</p></div>';
    eventCards = [];
  });

  document.getElementById('btnPauseFeed').addEventListener('click', (e) => {
    feedPaused = !feedPaused;
    e.target.textContent = feedPaused ? '▶️' : '⏸️';
    e.target.title = feedPaused ? 'Resume feed' : 'Pause feed';
  });

  document.getElementById('btnWifiDown').addEventListener('click', async () => {
    try {
      await fetch(API_BASE + '/mesh/wifi-down', { method: 'POST' });
    } catch (e) { console.error(e); }
  });

  document.getElementById('btnWifiRestore').addEventListener('click', async () => {
    try {
      await fetch(API_BASE + '/mesh/wifi-reconnect', { method: 'POST' });
    } catch (e) { console.error(e); }
  });
}
