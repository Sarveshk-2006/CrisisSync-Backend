/**
 * CrisisSync Stage 2 — Sector-Specific Response Playbooks
 * Defines response protocols for each (sector, crisis type) combination
 */

const playbooks = {
  'hospitality/fire': {
    roles: [
      { role: 'fire_warden', priority: 1, task: 'Evacuate assigned zone immediately',
        checklist: ['Activate nearest fire alarm pull station', 'Guide guests to nearest emergency exit', 'Verify headcount against room registry', 'Report zone-clear status to admin'] },
      { role: 'security', priority: 2, task: 'Seal exits and manage evacuation flow',
        checklist: ['Lock all elevators on fire mode', 'Open all fire exit doors', 'Direct guests away from fire zone', 'Prevent re-entry to evacuated floors'] },
      { role: 'manager', priority: 3, task: 'Coordinate response and liaise with fire department',
        checklist: ['Confirm fire department auto-contacted', 'Brief arriving fire team on building layout', 'Authorise floor shutdown', 'Begin guest relocation'] },
    ],
    guestInstruction: 'EVACUATE NOW. Follow the green arrows on your screen. Use stairs only — do not use lifts. Your nearest exit will be shown on the map.',
    adminBrief: 'CRITICAL FIRE — Zone {zone}. Fire dept auto-contacted. {staffCount} staff assigned. Monitor acknowledgement status.',
    externalEscalation: [{ service: 'fire_dept', autoCall: true }, { service: 'ems', autoCall: true }],
  },
  'healthcare/fire': {
    roles: [
      { role: 'fire_warden', priority: 1, task: 'Evacuate mobile patients from affected zone',
        checklist: ['Activate fire alarm on affected floor', 'Begin horizontal evacuation', 'Account for all patients using ward registry'] },
      { role: 'nurse', priority: 1, task: 'Prepare immobile patients for evacuation',
        checklist: ['Disconnect non-essential medical equipment', 'Prepare evacuation chairs', 'Bring portable oxygen', 'Maintain patient medication records'] },
      { role: 'doctor', priority: 2, task: 'Triage patients by evacuation priority',
        checklist: ['Classify patients: ambulatory, wheelchair, stretcher', 'Prioritise ICU/critical patients', 'Ensure ongoing treatments safely paused'] },
      { role: 'security', priority: 3, task: 'Control access and manage visitor evacuation',
        checklist: ['Lock elevators to fire service mode', 'Direct visitors to assembly point', 'Clear corridors for patient evacuation'] },
    ],
    guestInstruction: 'FIRE ALERT. If you can walk, proceed to nearest stairwell exit. Staff will assist patients who need help.',
    adminBrief: 'CRITICAL FIRE — {zone}. Patient evacuation in progress. {staffCount} staff assigned.',
    externalEscalation: [{ service: 'fire_dept', autoCall: true }, { service: 'ems', autoCall: true }],
  },
  'industrial/fire': {
    roles: [
      { role: 'fire_warden', priority: 1, task: 'Emergency shutdown and evacuate zone',
        checklist: ['Hit emergency shutdown for machinery', 'Activate fire suppression', 'Guide workers to assembly point', 'Verify headcount'] },
      { role: 'safety_officer', priority: 1, task: 'Assess hazardous material risk',
        checklist: ['Check if fire involves chemical storage', 'Determine wind direction', 'Advise on PPE for responders'] },
      { role: 'security', priority: 2, task: 'Seal facility and manage evacuation gates',
        checklist: ['Open all emergency exits', 'Block vehicle entry', 'Direct emergency vehicles'] },
    ],
    guestInstruction: 'EMERGENCY EVACUATION. Shut down your equipment and proceed to the nearest assembly point immediately.',
    adminBrief: 'CRITICAL FIRE — {zone}. Emergency shutdown activated. {staffCount} staff assigned.',
    externalEscalation: [{ service: 'fire_dept', autoCall: true }, { service: 'ems', autoCall: true }],
  },
  'education/fire': {
    roles: [
      { role: 'fire_warden', priority: 1, task: 'Evacuate classrooms in affected block',
        checklist: ['Sound fire alarm', 'Direct students to assembly ground', 'Check all classrooms and restrooms', 'Report block-clear status'] },
      { role: 'teacher', priority: 1, task: 'Lead your class to assembly point',
        checklist: ['Take attendance register', 'Lead students in single file', 'Take roll call at assembly point', 'Report missing students'] },
      { role: 'security', priority: 2, task: 'Manage gates and prevent re-entry',
        checklist: ['Open all emergency exits', 'Prevent re-entry to building', 'Guide fire department vehicles'] },
      { role: 'principal', priority: 3, task: 'Coordinate with emergency services',
        checklist: ['Confirm fire department auto-contacted', 'Prepare parent notification SMS', 'Brief arriving emergency teams'] },
    ],
    guestInstruction: 'FIRE EVACUATION. Leave the building immediately. Proceed to assembly ground. Teachers will guide you.',
    adminBrief: 'CRITICAL FIRE — {zone}. Student evacuation in progress. {staffCount} staff assigned.',
    externalEscalation: [{ service: 'fire_dept', autoCall: true }, { service: 'ems', autoCall: true }],
  },
  'hospitality/medical': {
    roles: [
      { role: 'first_aid', priority: 1, task: 'Provide immediate first aid',
        checklist: ['Assess consciousness and breathing', 'Begin CPR if needed', 'Apply AED if available', 'Do not move patient unless in danger'] },
      { role: 'manager', priority: 2, task: 'Coordinate ambulance arrival',
        checklist: ['Confirm ambulance auto-called', 'Clear path to patient', 'Assign staff to guide paramedics'] },
    ],
    guestInstruction: 'Medical emergency in progress. Please stay clear of the area. Medical staff are responding.',
    adminBrief: 'MEDICAL EMERGENCY — {zone}. First aid responder assigned. Ambulance auto-contacted.',
    externalEscalation: [{ service: 'ems', autoCall: true }],
  },
  'healthcare/medical': {
    roles: [
      { role: 'doctor', priority: 1, task: 'Attend to medical emergency',
        checklist: ['Assess patient condition', 'Administer emergency treatment', 'Order diagnostics if needed'] },
      { role: 'nurse', priority: 1, task: 'Assist doctor with emergency',
        checklist: ['Prepare emergency medication', 'Set up monitoring equipment', 'Document vitals'] },
    ],
    guestInstruction: 'Medical team is responding. Please remain in your area and keep corridors clear.',
    adminBrief: 'MEDICAL EMERGENCY — {zone}. {staffCount} medical staff assigned.',
    externalEscalation: [],
  },
  'hospitality/security': {
    roles: [
      { role: 'security', priority: 1, task: 'Lockdown affected zone',
        checklist: ['Lock all entry/exit points', 'Activate CCTV monitoring', 'Position at all exits', 'Report threat status'] },
      { role: 'manager', priority: 2, task: 'Coordinate shelter-in-place',
        checklist: ['Issue shelter-in-place instruction', 'Confirm police auto-contacted', 'Brief arriving police'] },
    ],
    guestInstruction: 'SECURITY ALERT. Shelter in place. Lock your door and stay away from windows.',
    adminBrief: 'CRITICAL SECURITY — {zone}. Lockdown in progress. Police auto-contacted. {staffCount} security deployed.',
    externalEscalation: [{ service: 'police', autoCall: true }],
  },
  'education/security': {
    roles: [
      { role: 'security', priority: 1, task: 'Initiate campus lockdown',
        checklist: ['Lock all campus gates', 'Activate lockdown alarm', 'Position at primary entry points', 'Scan CCTV'] },
      { role: 'teacher', priority: 1, task: 'Secure classroom — lockdown protocol',
        checklist: ['Lock classroom door', 'Move students away from doors/windows', 'Turn off lights', 'Take roll call silently'] },
      { role: 'principal', priority: 2, task: 'Coordinate with police',
        checklist: ['Confirm police auto-contacted', 'Communicate via app only', 'Prepare parent notification'] },
    ],
    guestInstruction: 'LOCKDOWN. Stay in your current room. Lock door. Move away from windows. Stay silent.',
    adminBrief: 'CRITICAL SECURITY — {zone}. Campus lockdown activated. Police auto-contacted.',
    externalEscalation: [{ service: 'police', autoCall: true }],
  },
  'hospitality/infrastructure': {
    roles: [
      { role: 'maintenance', priority: 1, task: 'Identify and isolate the fault',
        checklist: ['Locate infrastructure failure', 'Isolate affected systems', 'Assess repair timeline', 'Report to admin'] },
      { role: 'manager', priority: 2, task: 'Guest communication and alternatives',
        checklist: ['Notify affected guests', 'Arrange alternatives if needed', 'Coordinate with utility providers'] },
    ],
    guestInstruction: 'Temporary infrastructure issue. Our maintenance team is working on it. We apologise for the inconvenience.',
    adminBrief: 'INFRASTRUCTURE — {zone}. Maintenance team assigned. Repair timeline: pending.',
    externalEscalation: [],
  },
  'industrial/infrastructure': {
    roles: [
      { role: 'maintenance', priority: 1, task: 'Emergency equipment repair',
        checklist: ['Identify failed equipment', 'Activate backup systems', 'Begin emergency repair', 'Estimate downtime'] },
      { role: 'operator', priority: 2, task: 'Switch to manual protocols',
        checklist: ['Activate manual operation mode', 'Monitor parameters manually', 'Report secondary failures'] },
      { role: 'supervisor', priority: 3, task: 'Manage production impact',
        checklist: ['Assess production impact', 'Reroute production if possible', 'Notify supply chain'] },
    ],
    guestInstruction: 'Equipment maintenance in progress. Follow staff instructions and stay clear of marked areas.',
    adminBrief: 'INFRASTRUCTURE FAILURE — {zone}. Maintenance dispatched. Backup systems activating.',
    externalEscalation: [],
  },
  'public/crowd': {
    roles: [
      { role: 'crowd_control', priority: 1, task: 'Reroute crowd and open secondary exits',
        checklist: ['Open all secondary gates', 'Deploy barriers to redirect flow', 'Announce rerouting via PA', 'Monitor crowd density'] },
      { role: 'security', priority: 1, task: 'Manage crowd pressure points',
        checklist: ['Identify bottleneck locations', 'Position at high-density points', 'Prevent crushing at exits'] },
      { role: 'police', priority: 2, task: 'Perimeter control',
        checklist: ['Control external crowd', 'Manage traffic around venue', 'Ready backup officers'] },
      { role: 'paramedic', priority: 2, task: 'Stand by for injuries',
        checklist: ['Position at medical tent', 'Prepare for crush/trauma injuries', 'Ready ambulance'] },
    ],
    guestInstruction: 'CROWD MANAGEMENT ALERT. Follow staff directions. Secondary exits are now open. Move calmly.',
    adminBrief: 'CROWD ALERT — {zone}. {staffCount} crowd management deployed. Secondary exits opened.',
    externalEscalation: [{ service: 'police', autoCall: true }, { service: 'ems', autoCall: true }],
  },
  'transport/crowd': {
    roles: [
      { role: 'ground_staff', priority: 1, task: 'Open secondary gates and manage flow',
        checklist: ['Open additional boarding gates', 'Activate overflow waiting areas', 'Announce rerouting'] },
      { role: 'security', priority: 1, task: 'Crowd pressure management',
        checklist: ['Position at gate entry points', 'Prevent overcrowding', 'Manage queue discipline'] },
      { role: 'controller', priority: 2, task: 'Coordinate terminal operations',
        checklist: ['Assess schedule impact', 'Coordinate gate reassignments', 'Notify operators'] },
    ],
    guestInstruction: 'High passenger volume. Please proceed to the alternate gate shown on your screen.',
    adminBrief: 'CROWD ALERT — {zone}. Terminal capacity critical. {staffCount} ground staff deployed.',
    externalEscalation: [],
  },
  'industrial/chemical': {
    roles: [
      { role: 'hazmat', priority: 1, task: 'Contain chemical spill/leak',
        checklist: ['Don full hazmat PPE', 'Identify chemical agent', 'Contain spill', 'Set up decontamination zone'] },
      { role: 'safety_officer', priority: 1, task: 'Establish exclusion zone',
        checklist: ['Determine wind direction', 'Establish upwind exclusion perimeter', 'Coordinate decontamination'] },
      { role: 'fire_warden', priority: 2, task: 'Evacuate non-essential personnel',
        checklist: ['Evacuate all non-hazmat personnel', 'Guide to upwind assembly point', 'Verify headcount'] },
    ],
    guestInstruction: 'CHEMICAL ALERT. Evacuate immediately. Move UPWIND. Cover nose and mouth. Proceed to assembly point.',
    adminBrief: 'CRITICAL CHEMICAL — {zone}. Hazmat team deployed. Exclusion zone established.',
    externalEscalation: [{ service: 'fire_dept', autoCall: true }, { service: 'ems', autoCall: true }, { service: 'ndma', autoCall: true }],
  },
  'public/weather': {
    roles: [
      { role: 'security', priority: 1, task: 'Move people to indoor shelter',
        checklist: ['Open all indoor shelter areas', 'Guide outdoor attendees inside', 'Secure outdoor equipment'] },
      { role: 'crowd_control', priority: 1, task: 'Manage orderly movement to shelter',
        checklist: ['Announce shelter locations via PA', 'Prevent stampede', 'Ensure capacity not exceeded'] },
      { role: 'manager', priority: 2, task: 'Event suspension decision',
        checklist: ['Assess weather severity', 'Decide: pause, postpone, or cancel', 'Communicate decision'] },
    ],
    guestInstruction: 'SEVERE WEATHER WARNING. Move to nearest indoor sheltered area immediately. Event temporarily paused.',
    adminBrief: 'WEATHER ALERT — Severe weather detected. {staffCount} staff managing crowd. Shelter areas opened.',
    externalEscalation: [],
  },
};

/**
 * Get the playbook for a given sector and crisis type
 * Falls back to a generic playbook if no sector-specific one exists
 */
function getPlaybook(sector, type) {
  const key = `${sector}/${type}`;
  if (playbooks[key]) return playbooks[key];
  
  // Try to find any playbook for this type across sectors
  const fallbackKey = Object.keys(playbooks).find(k => k.endsWith(`/${type}`));
  if (fallbackKey) return playbooks[fallbackKey];
  
  // Ultimate fallback — generic emergency
  return {
    roles: [
      { role: 'security', priority: 1, task: 'Assess and secure the situation',
        checklist: ['Identify the threat/issue', 'Secure the area', 'Report status to admin'] },
      { role: 'manager', priority: 2, task: 'Coordinate response',
        checklist: ['Assess severity', 'Assign additional staff', 'Communicate with affected parties'] },
    ],
    guestInstruction: 'An emergency situation is being handled. Please follow staff instructions.',
    adminBrief: 'ALERT — {zone}. {staffCount} staff assigned. Monitoring situation.',
    externalEscalation: [],
  };
}

module.exports = { playbooks, getPlaybook };
