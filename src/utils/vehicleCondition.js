export function getVehicleCondition(loan) {
  if (!loan?.vehicle && loan?.loanType !== 'vehicle') return null;
  const condition = String(
    loan.vehicleCondition || loan.vehicle?.vehicleCondition || loan.vehicle?.condition || '',
  ).trim().toUpperCase();
  return condition === 'USED' ? 'USED' : 'NEW';
}

export function normalizeSearchText(value) {
  return String(value || '').normalize('NFC').toLowerCase();
}
