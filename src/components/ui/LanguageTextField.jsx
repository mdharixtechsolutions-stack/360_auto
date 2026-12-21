import React, { useEffect, useState } from 'react';
import { Field, inputCls } from './Primitives.jsx';

export default function LanguageTextField({
  label,
  value,
  onChange,
  required = false,
  multiline = false,
  rows = 2,
  className = '',
  ...inputProps
}) {
  const [language, setLanguage] = useState('en-IN');
  const Input = multiline ? 'textarea' : 'input';

  useEffect(() => {
    const handleInputLanguage = (event) => setLanguage(event.detail || 'en-IN');
    window.addEventListener('360auto:input-language', handleInputLanguage);
    return () => window.removeEventListener('360auto:input-language', handleInputLanguage);
  }, []);

  return (
    <Field label={label} required={required}>
      <div className="space-y-1">
        <div className="flex justify-end">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            Typing language
            <select
              aria-label={`${label} typing language`}
              className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-700"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="en-IN">English</option>
              <option value="ta-IN">தமிழ்</option>
            </select>
          </label>
        </div>
        <Input
          {...inputProps}
          rows={multiline ? rows : undefined}
          lang={language}
          className={`${inputCls} ${className}`.trim()}
          value={value ?? ''}
          onChange={onChange}
          required={required}
        />
      </div>
    </Field>
  );
}
