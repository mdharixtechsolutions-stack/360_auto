import { getDistricts } from 'india-state-district';
import { INDIAN_STATES } from '../../shared/indianValidation.js';

const STATE_CODE_ALIASES = { TS: 'TG', DH: 'DN' };

export function getDistrictsForState(stateNameOrCode = '') {
  const query = String(stateNameOrCode).trim().toLowerCase();
  const state = INDIAN_STATES.find(
    (item) => item.name.toLowerCase() === query || item.code.toLowerCase() === query,
  );
  if (!state) return [];
  const stateCode = STATE_CODE_ALIASES[state.code] || state.code;
  return getDistricts(stateCode);
}
