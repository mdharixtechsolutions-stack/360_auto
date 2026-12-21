export const VEHICLE_TEXT_FIELDS = [
  'proformaInvoiceNo',
  'expectedDeliveryDate',
  'previousOwner',
  'rcNo',
  'rcDate',
  'fcExpiry',
  'permitExpiry',
  'insuranceExpiry',
  'hypothecationStatus',
  'nocStatus',
];

export const VEHICLE_MONEY_FIELDS = [
  'exShowroomPrice',
  'onRoadPrice',
  'roadTaxRegAmount',
  'downPayment',
  'marketValuation',
  'ltvPct',
  'brokerPayout',
  'sellerPayout',
];

export const VEHICLE_INTEGER_FIELDS = ['mfgYear', 'odometerKm'];

export function normalizeVehicleCondition(value) {
  const condition = String(value || '').trim().toUpperCase();
  return condition === 'NEW' || condition === 'USED' ? condition : null;
}

export function normalizeVehicleLoanState(state) {
  let changed = false;
  for (const loan of state.loans || []) {
    if (loan.loanType !== 'vehicle' || !loan.vehicle) continue;
    const condition = normalizeVehicleCondition(
      loan.vehicleCondition || loan.vehicle.vehicleCondition || loan.vehicle.condition,
    ) || 'NEW';
    if (loan.vehicleCondition !== condition) {
      loan.vehicleCondition = condition;
      changed = true;
    }
    if (loan.vehicle.vehicleCondition !== condition) {
      loan.vehicle.vehicleCondition = condition;
      changed = true;
    }
    if (loan.vehicle.condition !== undefined) {
      delete loan.vehicle.condition;
      changed = true;
    }
  }
  return changed;
}

export function getVehicleCondition(loan) {
  if (!loan?.vehicle && loan?.loanType !== 'vehicle') return null;
  return normalizeVehicleCondition(
    loan.vehicleCondition || loan.vehicle?.vehicleCondition || loan.vehicle?.condition,
  ) || 'NEW';
}

export function validateVehicleLoanFields(input = {}) {
  const errors = {};
  const condition = input.vehicleCondition ?? input.vehicle_condition;
  if (condition !== undefined && !normalizeVehicleCondition(condition)) {
    errors.vehicleCondition = 'Choose either New Vehicle or Used Vehicle.';
  }

  for (const field of VEHICLE_MONEY_FIELDS) {
    const value = input[field];
    if (value === undefined || value === null || value === '') continue;
    if (!Number.isFinite(Number(value)) || Number(value) < 0) {
      errors[field] = 'Enter a valid non-negative number.';
    }
  }

  for (const field of VEHICLE_INTEGER_FIELDS) {
    const value = input[field];
    if (value === undefined || value === null || value === '') continue;
    if (!Number.isInteger(Number(value)) || Number(value) < 0) {
      errors[field] = 'Enter a valid non-negative whole number.';
    }
  }

  return errors;
}

export function normalizeVehicleLoanFields(input = {}, existing = {}) {
  const fields = {};
  for (const field of VEHICLE_TEXT_FIELDS) {
    if (input[field] !== undefined) fields[field] = String(input[field] || '');
    else if (existing[field] !== undefined) fields[field] = existing[field];
  }
  for (const field of VEHICLE_MONEY_FIELDS) {
    if (input[field] !== undefined) {
      fields[field] = input[field] === '' || input[field] === null ? null : Number(input[field]);
    } else if (existing[field] !== undefined) {
      fields[field] = existing[field];
    }
  }
  for (const field of VEHICLE_INTEGER_FIELDS) {
    if (input[field] !== undefined) {
      fields[field] = input[field] === '' || input[field] === null ? null : Number(input[field]);
    } else if (existing[field] !== undefined) {
      fields[field] = existing[field];
    }
  }
  return fields;
}
