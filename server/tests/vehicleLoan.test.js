import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getVehicleCondition,
  normalizeVehicleCondition,
  normalizeVehicleLoanFields,
  normalizeVehicleLoanState,
  validateVehicleLoanFields,
} from '../lib/vehicleLoan.js';
import { getVehicleCondition as getUiVehicleCondition, normalizeSearchText } from '../../src/utils/vehicleCondition.js';

test('vehicle conditions normalize across new payloads and legacy loan records', () => {
  assert.equal(normalizeVehicleCondition(' used '), 'USED');
  assert.equal(normalizeVehicleCondition('other'), null);
  assert.equal(getVehicleCondition({ loanType: 'vehicle', vehicle: {} }), 'NEW');
  assert.equal(getVehicleCondition({ loanType: 'vehicle', vehicleCondition: 'USED', vehicle: {} }), 'USED');
  assert.equal(getUiVehicleCondition({ loanType: 'vehicle', vehicle: { condition: 'used' } }), 'USED');

  const state = { loans: [{ loanType: 'vehicle', vehicle: { regNo: 'TN-01-1234' } }] };
  assert.equal(normalizeVehicleLoanState(state), true);
  assert.equal(state.loans[0].vehicleCondition, 'NEW');
  assert.equal(state.loans[0].vehicle.vehicleCondition, 'NEW');
  assert.equal(normalizeVehicleLoanState(state), false);
});

test('vehicle details normalize monetary and integer fields and reject invalid values', () => {
  const normalized = normalizeVehicleLoanFields({
    exShowroomPrice: '650000.25',
    mfgYear: '2021',
    odometerKm: '42400',
    previousOwner: 'முருகன்',
  });
  assert.equal(normalized.exShowroomPrice, 650000.25);
  assert.equal(normalized.mfgYear, 2021);
  assert.equal(normalized.odometerKm, 42400);
  assert.equal(normalized.previousOwner, 'முருகன்');
  assert.deepEqual(validateVehicleLoanFields({
    vehicleCondition: 'USED',
    marketValuation: '-1',
    odometerKm: '12.5',
  }), {
    marketValuation: 'Enter a valid non-negative number.',
    odometerKm: 'Enter a valid non-negative whole number.',
  });
});

test('search normalization preserves Tamil and matches canonically equivalent Unicode', () => {
  assert.equal(normalizeSearchText('முருகன்'), 'முருகன்');
  assert.equal(normalizeSearchText('é'), normalizeSearchText('e\u0301'));
});
