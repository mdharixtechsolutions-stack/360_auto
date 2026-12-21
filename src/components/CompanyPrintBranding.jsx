import React from 'react';

export default function CompanyPrintBranding({ company }) {
  if (!company?.logoUrl && !company?.name && !company?.legalName) return null;
  return (
    <div className="company-print-branding" aria-hidden="true">
      {company.logoUrl && (
        <img src={company.logoUrl} alt="" className="company-print-branding-logo" />
      )}
      <div className="min-w-0">
        <div className="font-bold">{company.name || '360Auto Finance'}</div>
        {company.legalName && company.legalName !== company.name && (
          <div className="company-print-branding-legal">{company.legalName}</div>
        )}
      </div>
    </div>
  );
}
