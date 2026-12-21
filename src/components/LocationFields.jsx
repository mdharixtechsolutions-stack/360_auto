import React from 'react';
import { Field, inputCls } from './ui/Primitives.jsx';
import { getLocationSuggestions } from '../utils/locationCatalog.js';

export default function LocationFields({ value = {}, locations = [], onChange, includePlace = true }) {
  const update = (field, nextValue) => {
    const changed = { ...value, [field]: nextValue };
    if (field === 'state') {
      changed.district = '';
      changed.city = '';
    } else if (field === 'district') {
      changed.city = '';
    }
    onChange(changed);
  };
  const input = (field, label, options) => {
    const listId = `location-${field}-options`;
    return (
      <Field key={field} label={label}>
        <input
          className={inputCls}
          list={listId}
          value={value[field] || ''}
          onChange={(event) => update(field, event.target.value)}
          autoComplete="off"
        />
        <datalist id={listId}>{options.map((option) => <option key={option} value={option} />)}</datalist>
      </Field>
    );
  };
  return (
    <>
      {input('state', 'State', getLocationSuggestions(locations, 'state'))}
      {input('district', 'District (DIC)', getLocationSuggestions(locations, 'district', value))}
      {input('city', 'City', getLocationSuggestions(locations, 'city', value))}
      {includePlace && input('place', 'Place', getLocationSuggestions(locations, 'place', value))}
      {includePlace && input('area', 'Area', getLocationSuggestions(locations, 'area', value))}
    </>
  );
}
