/**
 * CrisisSync Stage 2 — Sector Definitions
 * Defines sector-specific configurations, roles, and zone mappings
 */

module.exports = {
  sectors: {
    hospitality: {
      name: 'Hospitality',
      description: 'Hotels, resorts, restaurants',
      zones: ['lobby', 'floor1', 'floor2', 'floor3', 'floor4', 'floor5', 'kitchen', 'pool', 'parking', 'conference'],
      roles: ['manager', 'receptionist', 'security', 'housekeeping', 'maintenance', 'fire_warden', 'first_aid'],
      guestCapacity: 500,
    },
    healthcare: {
      name: 'Healthcare',
      description: 'Hospitals, clinics, care homes',
      zones: ['emergency', 'icu', 'ward1', 'ward2', 'ward3', 'floor1', 'floor2', 'floor3', 'ot', 'pharmacy', 'lobby'],
      roles: ['doctor', 'nurse', 'security', 'maintenance', 'admin', 'fire_warden', 'first_aid', 'paramedic'],
      guestCapacity: 300,
    },
    education: {
      name: 'Education',
      description: 'Schools, universities, campuses',
      zones: ['blockA', 'blockB', 'blockC', 'blockD', 'library', 'auditorium', 'sports', 'cafeteria', 'parking', 'gate1', 'gate2'],
      roles: ['principal', 'teacher', 'security', 'maintenance', 'admin', 'fire_warden', 'first_aid', 'counsellor'],
      guestCapacity: 2000,
    },
    industrial: {
      name: 'Industrial',
      description: 'Factories, warehouses, plants',
      zones: ['zoneA', 'zoneB', 'zoneC', 'zoneD', 'warehouse', 'loading', 'control_room', 'parking', 'chemical_store', 'office'],
      roles: ['supervisor', 'operator', 'security', 'maintenance', 'safety_officer', 'fire_warden', 'first_aid', 'hazmat'],
      guestCapacity: 200,
    },
    transport: {
      name: 'Transport',
      description: 'Airports, stations, terminals',
      zones: ['terminal1', 'terminal2', 'gate1', 'gate2', 'gate3', 'gate4', 'runway', 'parking', 'baggage', 'lounge'],
      roles: ['controller', 'security', 'ground_staff', 'maintenance', 'fire_warden', 'first_aid', 'paramedic', 'police'],
      guestCapacity: 5000,
    },
    public: {
      name: 'Public',
      description: 'Stadiums, malls, government buildings',
      zones: ['entrance', 'hall1', 'hall2', 'gate1', 'gate2', 'gate3', 'gate4', 'parking', 'vip', 'food_court'],
      roles: ['manager', 'security', 'crowd_control', 'maintenance', 'fire_warden', 'first_aid', 'police', 'paramedic'],
      guestCapacity: 10000,
    },
  },

  /**
   * Default staff per sector for simulation
   */
  defaultStaff: {
    hospitality: [
      { id: 'HTL-001', name: 'Raj Sharma', role: 'fire_warden', zone: 'floor2', available: true },
      { id: 'HTL-002', name: 'Priya Nair', role: 'security', zone: 'lobby', available: true },
      { id: 'HTL-003', name: 'Amit Patel', role: 'maintenance', zone: 'floor1', available: true },
      { id: 'HTL-004', name: 'Sana Khan', role: 'first_aid', zone: 'floor3', available: true },
      { id: 'HTL-005', name: 'Vikram Singh', role: 'manager', zone: 'lobby', available: true },
    ],
    healthcare: [
      { id: 'HCA-001', name: 'Dr. Meera Iyer', role: 'doctor', zone: 'ward1', available: true },
      { id: 'HCA-002', name: 'Nurse Anita', role: 'nurse', zone: 'icu', available: true },
      { id: 'HCA-003', name: 'Ravi Kumar', role: 'security', zone: 'lobby', available: true },
      { id: 'HCA-004', name: 'Suresh M', role: 'fire_warden', zone: 'floor2', available: true },
      { id: 'HCA-005', name: 'Dr. Pankaj', role: 'paramedic', zone: 'emergency', available: true },
    ],
    education: [
      { id: 'EDU-001', name: 'Prof. Reddy', role: 'principal', zone: 'blockA', available: true },
      { id: 'EDU-002', name: 'Mr. Arun', role: 'security', zone: 'gate1', available: true },
      { id: 'EDU-003', name: 'Ms. Deepa', role: 'teacher', zone: 'blockB', available: true },
      { id: 'EDU-004', name: 'Ganesh R', role: 'fire_warden', zone: 'blockA', available: true },
      { id: 'EDU-005', name: 'Sita Devi', role: 'first_aid', zone: 'sports', available: true },
    ],
    industrial: [
      { id: 'IND-001', name: 'Rajesh Rao', role: 'safety_officer', zone: 'zoneA', available: true },
      { id: 'IND-002', name: 'Mohan K', role: 'fire_warden', zone: 'zoneB', available: true },
      { id: 'IND-003', name: 'Ashok P', role: 'security', zone: 'control_room', available: true },
      { id: 'IND-004', name: 'Dinesh S', role: 'maintenance', zone: 'warehouse', available: true },
      { id: 'IND-005', name: 'Kavita M', role: 'operator', zone: 'zoneC', available: true },
    ],
    transport: [
      { id: 'TRN-001', name: 'Capt. Mehta', role: 'controller', zone: 'terminal1', available: true },
      { id: 'TRN-002', name: 'Arjun K', role: 'security', zone: 'gate1', available: true },
      { id: 'TRN-003', name: 'Pooja S', role: 'ground_staff', zone: 'terminal2', available: true },
      { id: 'TRN-004', name: 'Vijay R', role: 'fire_warden', zone: 'baggage', available: true },
      { id: 'TRN-005', name: 'Dr. Shalini', role: 'paramedic', zone: 'lounge', available: true },
    ],
    public: [
      { id: 'PUB-001', name: 'Inspector Das', role: 'police', zone: 'gate1', available: true },
      { id: 'PUB-002', name: 'Rahul M', role: 'crowd_control', zone: 'hall1', available: true },
      { id: 'PUB-003', name: 'Neha K', role: 'fire_warden', zone: 'entrance', available: true },
      { id: 'PUB-004', name: 'Ajay S', role: 'security', zone: 'parking', available: true },
      { id: 'PUB-005', name: 'Dr. Fatima', role: 'paramedic', zone: 'vip', available: true },
    ],
  },
};
