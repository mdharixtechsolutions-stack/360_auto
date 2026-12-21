const GENERIC_BRANCH_NAME_WORDS = new Set(['branch', 'office', 'head', 'regional', 'main', 'and']);

function branchPrefix(name) {
  const words = String(name || '').toUpperCase().match(/[A-Z0-9]+/g) || [];
  const placeWord = words.find((word) => !GENERIC_BRANCH_NAME_WORDS.has(word.toLowerCase())) || words[0] || '';
  if (!placeWord) return '';
  const consonants = placeWord[0] + placeWord.slice(1).replace(/[AEIOU]/g, '');
  return (consonants.slice(0, 3) || placeWord.slice(0, 3)).padEnd(3, 'X');
}

export function generateBranchCode(name, branches = [], excludeId = null) {
  const prefix = branchPrefix(name) || 'BR';
  const usedCodes = new Set((branches || [])
    .filter((branch) => String(branch.id) !== String(excludeId))
    .map((branch) => String(branch.code || '').trim().toUpperCase()));
  let sequence = 1;
  let code = `${prefix}-${String(sequence).padStart(2, '0')}`;
  while (usedCodes.has(code)) {
    sequence += 1;
    code = `${prefix}-${String(sequence).padStart(2, '0')}`;
  }
  return code;
}
