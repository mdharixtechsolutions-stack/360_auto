import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAadhaar,
  formatVehicleRegistration,
  normalizeAadhaar,
  normalizeIndianMobile,
  normalizePan,
  validateAadhaar,
  validateIndianMobile,
  validatePan,
  validateVehicleRegistration,
} from '../../shared/indianValidation.js';
import { getLocationSuggestions } from '../../src/utils/locationCatalog.js';
import { calculateLoanSchedule as calculateServerLoanSchedule } from '../lib/financeEngine.js';
import { calculateLoanSchedule as calculateClientLoanSchedule } from '../../src/utils/financeEngine.js';

test('Indian mobile, Aadhaar, and PAN formatters validate canonical input', () => {
  assert.equal(normalizeIndianMobile('98765-43210'), '9876543210');
  assert.equal(validateIndianMobile('9876543210'), '');
  assert.match(validateIndianMobile('1234567890'), /valid 10-digit/);
  assert.equal(normalizeAadhaar('1234 5678 9012'), '123456789012');
  assert.equal(formatAadhaar('123456789012'), '1234 5678 9012');
  assert.equal(validateAadhaar('1234 5678 9012'), '');
  assert.match(validateAadhaar('1234 5678 901'), /exactly 12/);
  assert.equal(normalizePan('abcde1234f'), 'ABCDE1234F');
  assert.equal(validatePan('ABCDE1234F'), '');
  assert.match(validatePan('ABCDE12345'), /format ABCDE1234F/);
});

test('vehicle registration normalization enforces Indian state prefixes and configured codes', () => {
  assert.equal(formatVehicleRegistration('tn09ab1234'), 'TN-09-AB-1234');
  assert.equal(validateVehicleRegistration('TN 09 AB 1234'), '');
  assert.equal(validateVehicleRegistration('KL-07-1234'), '');
  assert.match(validateVehicleRegistration('XX-09-AB-1234'), /valid Indian state/);
  assert.match(validateVehicleRegistration('TN-999-AB-1234'), /registration such as/);
  assert.equal(validateVehicleRegistration('ZZ-01-AA-1234', { ZZ: { name: 'Custom State', pattern: 'ZZ-##-AA-####' } }), '');
});

test('location suggestions cascade through Indian states and Tamil Nadu districts/cities', () => {
  const locations = [{ state: 'Kerala', district: 'Ernakulam', city: 'Kochi', place: 'Fort Kochi', area: 'Mattancherry' }];
  assert.ok(getLocationSuggestions(locations, 'state').includes('Tamil Nadu'));
  assert.ok(getLocationSuggestions(locations, 'state').includes('Kerala'));
  assert.ok(getLocationSuggestions(locations, 'district', { state: 'Tamil Nadu' }).includes('Chennai'));
  assert.ok(getLocationSuggestions(locations, 'district', { state: 'Kerala' }).includes('Wayanad'));
  assert.ok(getLocationSuggestions(locations, 'district', { state: 'TS' }).includes('Hyderabad'));
  assert.ok(getLocationSuggestions(locations, 'city', { state: 'Tamil Nadu', district: 'Coimbatore' }).includes('Pollachi'));
  assert.deepEqual(getLocationSuggestions(locations, 'city', { state: 'Kerala', district: 'Ernakulam' }), ['Kochi']);
  assert.deepEqual(getLocationSuggestions(locations, 'area'), ['Mattancherry']);
});

test('server and frontend pre-interest plans deduct one month plus fees and retain regular installments', () => {
  const input = {
    principal: 120000,
    annualRate: 12,
    tenure: 12,
    frequency: 'monthly',
    interestType: 'flat',
    interestTiming: 'pre',
    processingFee: 1500,
    docFee: 1200,
    firstEmiDate: '2027-01-01',
  };
  const serverPlan = calculateServerLoanSchedule(input);
  const clientPlan = calculateClientLoanSchedule(input);
  for (const plan of [serverPlan, clientPlan]) {
    assert.equal(plan.preInterestDeducted, 1200);
    assert.equal(plan.netDisbursedAmount, 116100);
    assert.equal(plan.totalInterest, 14400);
    assert.equal(plan.totalPayable, 134400);
    assert.equal(plan.emiAmount, 11200);
    assert.equal(plan.schedule[0].interestComponent, 1200);
    assert.equal(plan.schedule[0].principalComponent, 10000);
  }
});

test('server and frontend apply monthly EMI rounding to the interest component identically', () => {
  const input = {
    principal: 50000,
    annualRate: 24,
    tenure: 12,
    frequency: 'monthly',
    interestType: 'flat',
    firstEmiDate: '2027-01-01',
  };
  const serverPlan = calculateServerLoanSchedule(input);
  const clientPlan = calculateClientLoanSchedule(input);
  for (const plan of [serverPlan, clientPlan]) {
    assert.equal(plan.emiAmount, 5167);
    assert.equal(plan.schedule[0].principalComponent, 4166.67);
    assert.equal(plan.schedule[0].interestComponent, 1000.33);
    assert.equal(plan.totalInterest, 12004);
    assert.equal(plan.totalPayable, 62004);
  }
  assert.deepEqual(serverPlan.schedule, clientPlan.schedule);
});

test('monthly reducing-balance EMI rounding delta is assigned to interest', () => {
  const plan = calculateServerLoanSchedule({
    principal: 50000,
    annualRate: 24,
    tenure: 12,
    frequency: 'monthly',
    interestType: 'reducing',
    firstEmiDate: '2027-01-01',
  });
  assert.equal(plan.emiAmount, 4728);
  assert.equal(plan.schedule[0].interestComponent, 1000.02);
  assert.equal(plan.schedule[0].principalComponent, 3727.98);
  assert.equal(plan.schedule[0].emiAmount, 4728);
});
