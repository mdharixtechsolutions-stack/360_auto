export function findSeizureById(state, seizureId) {
  return (state.seizures || []).find((seizure) => String(seizure.id) === String(seizureId)) || null;
}
