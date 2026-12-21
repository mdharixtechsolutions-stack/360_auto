export function buildQueryString(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (item !== undefined && item !== null && item !== '') search.append(key, String(item));
      });
    } else {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export function filterRecords(records, { search = '', fields = [], filters = {}, predicate } = {}) {
  const normalize = (value) => String(value ?? '').normalize('NFC').toLowerCase();
  const needle = normalize(search).trim();
  return (Array.isArray(records) ? records : []).filter((record) => {
    const matchesSearch = !needle
      || fields.some((field) => normalize(record?.[field]).includes(needle))
      || (typeof predicate === 'function' && predicate(record, needle));
    if (!matchesSearch) return false;
    return Object.entries(filters).every(([field, value]) => (
      value === undefined || value === null || value === '' || record?.[field] === value
    ));
  });
}
