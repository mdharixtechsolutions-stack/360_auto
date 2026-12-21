import { getNextScheduledEmi } from '../../shared/emiSchedule.js';

const navigationTargets = [
  { view: 'dashboard', terms: ['dashboard', 'home', 'முகப்பு'] },
  { view: 'billing', terms: ['billing', 'receipts', 'collections'] },
  { view: 'customer', terms: ['customers', 'customer'] },
  { view: 'loan-vehicle', terms: ['vehicle loans', 'vehicle loan', 'car loans', 'loan entry'] },
  { view: 'loan-mortgage', terms: ['mortgage loans', 'mortgage loan'] },
  { view: 'loan-fd', terms: ['fixed deposits', 'fd entry'] },
  { view: 'pending-vehicle', terms: ['pending dues', 'overdue loans', 'vehicle dues'] },
  { view: 'reports-active', terms: ['reports', 'active loan report'] },
  { view: 'accounts-ledger', terms: ['accounts', 'ledger'] },
  { view: 'settings-company', terms: ['settings', 'company profile'] },
];

const tamilDigits = {
  '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4',
  '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9',
};

const numberWords = new Map([
  ['zero', 0], ['one', 1], ['a', 1], ['oru', 1], ['onnu', 1], ['ondru', 1], ['ஒன்று', 1], ['ஒரு', 1],
  ['two', 2], ['rendu', 2], ['irandu', 2], ['ரெண்டு', 2], ['இரண்டு', 2],
  ['three', 3], ['moonu', 3], ['moonru', 3], ['மூன்று', 3],
  ['four', 4], ['naalu', 4], ['naangu', 4], ['நான்கு', 4],
  ['five', 5], ['anju', 5], ['ainthu', 5], ['ஐந்து', 5],
  ['six', 6], ['aaru', 6], ['ஆறு', 6],
  ['seven', 7], ['ezhu', 7], ['ஏழு', 7],
  ['eight', 8], ['ettu', 8], ['எட்டு', 8],
  ['nine', 9], ['onbadhu', 9], ['ombadhu', 9], ['ஒன்பது', 9],
  ['ten', 10], ['pathu', 10], ['பத்து', 10],
  ['eleven', 11], ['twelve', 12], ['thirteen', 13], ['fourteen', 14], ['fifteen', 15],
  ['sixteen', 16], ['seventeen', 17], ['eighteen', 18], ['nineteen', 19],
  ['twenty', 20], ['irupathu', 20], ['இருபது', 20],
  ['thirty', 30], ['muppathu', 30], ['முப்பது', 30],
  ['forty', 40], ['nalpathu', 40], ['நாற்பது', 40],
  ['fifty', 50], ['aimpathu', 50], ['ஐம்பது', 50],
  ['sixty', 60], ['arubathu', 60], ['அறுபது', 60],
  ['seventy', 70], ['ezhupathu', 70], ['எழுபது', 70],
  ['eighty', 80], ['enbathu', 80], ['எண்பது', 80],
  ['ninety', 90], ['thonnuru', 90], ['தொண்ணூறு', 90],
]);

const numberScales = new Map([
  ['hundred', 100], ['nooru', 100], ['நூறு', 100],
  ['thousand', 1000], ['thousands', 1000], ['ayiram', 1000], ['aayiram', 1000], ['ஆயிரம்', 1000],
  ['lakh', 100000], ['lakhs', 100000], ['lacs', 100000], ['latcham', 100000], ['லட்சம்', 100000], ['லட்ச', 100000],
  ['million', 1000000],
  ['crore', 10000000], ['crores', 10000000], ['kodi', 10000000], ['கோடி', 10000000],
  ['k', 1000],
]);

function spokenNumberValue(tokens) {
  let total = 0;
  let current = 0;
  for (const token of tokens) {
    if (token === 'and') continue;
    if (/^\d[\d,]*(?:\.\d+)?$/.test(token)) {
      current += Number(token.replace(/,/g, ''));
      continue;
    }
    if (numberWords.has(token)) {
      current += numberWords.get(token);
      continue;
    }
    const scale = numberScales.get(token);
    if (scale === 100) {
      current = (current || 1) * scale;
    } else if (scale) {
      total += (current || 1) * scale;
      current = 0;
    }
  }
  return total + current;
}

function normalizeSpokenNumbers(text) {
  const tokens = [...text.matchAll(/[\p{L}\p{M}]+|\d[\d,]*(?:\.\d+)?/gu)];
  const replacements = [];
  for (let index = 0; index < tokens.length;) {
    const first = tokens[index];
    const normalizedFirst = first[0].toLowerCase();
    if (!numberWords.has(normalizedFirst) && !numberScales.has(normalizedFirst)
      && !/^\d[\d,]*(?:\.\d+)?$/.test(normalizedFirst)) {
      index += 1;
      continue;
    }
    let endIndex = index;
    const phrase = [];
    while (endIndex < tokens.length) {
      const word = tokens[endIndex][0].toLowerCase();
      if (numberWords.has(word) || numberScales.has(word) || word === 'and'
        || /^\d[\d,]*(?:\.\d+)?$/.test(word)) {
        phrase.push(word);
        endIndex += 1;
      } else {
        break;
      }
    }
    const start = first.index;
    const end = tokens[endIndex - 1].index + tokens[endIndex - 1][0].length;
    const before = text.slice(Math.max(0, start - 60), start);
    const after = text.slice(end, end + 36);
    const hasScale = phrase.some((word) => numberScales.has(word));
    const hasSpokenNumber = phrase.some((word) => numberWords.has(word));
    const amountContext = /(?:collect|receipt|payment|pay|settle|amount|₹|rs\.?|rupees?|rooba?i)/i.test(before)
      && !/(?:from|for|customer|loan(?:\s+(?:no|number))?)\s*$/i.test(before);
    const currencyContext = /^(?:\s*)(?:rupees?|rs\.?|rooba?i|cash|upi|bank|from|for)\b/i.test(after);
    if (hasScale || ((amountContext || currencyContext) && hasSpokenNumber)) {
      const value = spokenNumberValue(phrase);
      if (value > 0) replacements.push({ start, end, value: String(value) });
      index = endIndex;
    } else {
      index += 1;
    }
  }

  let normalized = text;
  for (const replacement of replacements.reverse()) {
    normalized = `${normalized.slice(0, replacement.start)}${replacement.value}${normalized.slice(replacement.end)}`;
  }
  return normalized;
}

export function normalizeTanglishTranscript(rawTranscript = '') {
  let normalized = String(rawTranscript)
    .replace(/[௦-௯]/g, (digit) => tamilDigits[digit])
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\b(?:cash\s*la|cashu|kaasu|kaas|panam|பணம்)\b/gi, 'cash')
    .replace(/\b(?:vasool\s+(?:pannu(?:nga)?|seyyu(?:nga)?)|collect\s+pannu(?:nga)?|vasool(?:i)?|vashool|vaangu(?:nga)?)\b/gi, 'collect')
    .replace(/\b(?:raseedhu|rasidhu|rasitu|receipt\s+(?:podu|create|make))\b/gi, 'receipt')
    .replace(/\b(?:settle\s+pannu(?:nga)?|settlement\s+pannu(?:nga)?|loan\s+close|full\s+close|kadan\s+(?:mudichu|mudikka|mudichidu))\b/gi, 'settle')
    .replace(/\b(?:innaiku|innaikku|iniku|indru|today)\b/gi, 'today')
    .replace(/\b(?:evlo|evolo|evalo|ethana|how\s+much)\b/gi, 'how much')
    .replace(/\b(?:baaki|paaki|baaki\s+irukku|niluvai|micham)\b/gi, 'pending dues')
    .replace(/\b(?:late\s+aana|late\s+aaguna|overdue\s+list)\b/gi, 'overdue')
    .replace(/\b(?:kaiyila|kai\s+la|kaiyil)\s+(?:cash|panam)?\b/gi, 'in hand ')
    .replace(/\b(?:roobai|roobaayi|rupa|rupai)\b/gi, 'rupees')
    .replace(/\b(\d+(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?|lakh|crores?|cr)\b/gi, (_match, number, unit) => {
      const multiplier = /^(?:k|thousand)$/i.test(unit) ? 1000
        : /^(?:lakh|lakhs|lac|lacs)$/i.test(unit) ? 100000 : 10000000;
      return String(Math.round(Number(number) * multiplier));
    })
    .replace(/\s+/g, ' ')
    .trim();

  normalized = normalizeSpokenNumbers(normalized);
  return normalized;
}

function extractLoanNumber(text) {
  const formattedLoanNumber = text.match(/\b(?:[A-Z]{1,3}\/\d{4}\/\d{2,}|(?:VL|ML|LN)[-/#]?[A-Z0-9][A-Z0-9/#-]*)\b/i)?.[0];
  if (formattedLoanNumber) return formattedLoanNumber.toUpperCase();
  return (text.match(/\bloan\s*(?:no|number|#)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]*)/i)?.[1] || '').toUpperCase();
}

function extractPhone(text) {
  return text.match(/(?:\+?91[\s-]?)?[6-9]\d{9}\b/)?.[0] || '';
}

function extractAmount(text, reservedValues) {
  const reservedRanges = reservedValues
    .filter(Boolean)
    .map((value) => {
      const start = text.toLowerCase().indexOf(value.toLowerCase());
      return start < 0 ? null : [start, start + value.length];
    })
    .filter(Boolean);
  const matches = [...text.matchAll(/\d[\d,]*(?:\.\d{1,2})?/g)];
  const amountMatch = matches.find((match) => {
    const start = match.index;
    const end = start + match[0].length;
    return !reservedRanges.some(([rangeStart, rangeEnd]) => start < rangeEnd && end > rangeStart)
      && match[0].replace(/\D/g, '').length < 10;
  });
  return amountMatch ? Number(amountMatch[0].replace(/,/g, '')) : null;
}

function extractWaiver(text) {
  const match = text.match(/(?:waive(?:r)?|தள்ளுபடி)\s*(?:amount|of|by)?\s*(?:₹|rs\.?\s*)?([\d,]+(?:\.\d{1,2})?)/i);
  return {
    amount: match ? Number(match[1].replace(/,/g, '')) : 0,
    text: match?.[0] || '',
  };
}

function getPaymentMode(text) {
  if (/\bsplit\b|cash\s*(?:\+|&|and)\s*(?:bank|upi)/i.test(text)) return 'split';
  if (/\bcash\b/i.test(text)) return 'cash';
  if (/\b(?:bank|neft|rtgs|transfer)\b/i.test(text)) return 'bank_transfer';
  return 'upi';
}

function getNavigationTarget(text) {
  const normalized = text.toLowerCase();
  if (!/\b(?:open|show|go to|navigate to|take me to)\b|திற/i.test(normalized)) return null;
  return navigationTargets.find(({ terms }) => terms.some((term) => normalized.includes(term)))?.view || null;
}

function getFinanceQuery(text) {
  if (/cash[- ]?in[- ]?hand|cash balance|cash in hand|\bin hand\b|கையில் பணம்|காசு இருப்பு/i.test(text)) return 'cash';
  if (/today(?:'s)? collection|collection today|இன்றைய வசூல்|இன்றைய கலெக்ஷன்/i.test(text)) return 'today_collection';
  if (/pending dues|total dues|outstanding dues|நிலுவை|பாக்கி/i.test(text)) return 'pending_dues';
  if (/overdue|past due|dpd|காலதாமதம்/i.test(text)) return 'overdue';
  return null;
}

function getSearchTerm(text, phone, loanNumber) {
  if (loanNumber) return loanNumber;
  if (phone) return phone;
  return text
    .replace(/\d[\d,]*(?:\.\d{1,2})?/g, ' ')
    .replace(/\b(?:open|show|go|to|navigate|take|me|the|customer|loan|number|no|from|for|of|ku|kitta|idam|collect|collection|pannu|pannunga|receipt|payment|pay|due|emi|settle|settlement|foreclose|foreclosure|close|waive|waiver|amount|rupees?|rs|cash|bank|transfer|upi|online|split|today|overdue|irukku|iruka|venum)\b/gi, ' ')
    .replace(/(?:கடன்|ரசீது|வசூல்|கட்டணம்|பணம்|ரூபாய்|ரூபா|இஎம்ஐ|செட்டில்மென்ட்|முடிக்க|தள்ளுபடி|இன்றைய|இன்று|நிலுவை|காலதாமதம்)/g, ' ')
    .replace(/[₹,:;#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseFinanceCommand(rawCommand = '') {
  const text = normalizeTanglishTranscript(rawCommand);
  if (!text) return { intent: 'unknown', searchTerm: '' };

  const navigationView = getNavigationTarget(text);
  if (navigationView) return { intent: 'navigate', view: navigationView, searchTerm: '' };

  const financeQuery = getFinanceQuery(text);
  if (financeQuery) return { intent: 'finance_query', query: financeQuery, searchTerm: '' };

  const loanNumber = extractLoanNumber(text);
  const phone = extractPhone(text);
  const waiver = extractWaiver(text);
  const amount = extractAmount(text, [loanNumber, phone, waiver.text]);
  const waiverAmount = waiver.amount;
  const paymentMode = getPaymentMode(text);
  const isSettlement = /settle(?:ment)?|foreclos(?:e|ure)|close loan|செட்டில்மென்ட்|கடன் முடி/i.test(text);
  const isReceipt = /receipt|collect|collection|payment|pay|due|emi|ரசீது|வசூல்|கட்டணம்/i.test(text);

  if (isSettlement) {
    return {
      intent: 'settlement',
      amount,
      waiverAmount,
      paymentMode,
      loanNumber,
      phone,
      searchTerm: getSearchTerm(text, phone, loanNumber),
    };
  }
  if (isReceipt || (amount !== null && (phone || loanNumber))) {
    return {
      intent: 'receipt',
      amount,
      waiverAmount,
      paymentMode,
      loanNumber,
      phone,
      searchTerm: getSearchTerm(text, phone, loanNumber),
    };
  }
  return { intent: 'unknown', searchTerm: getSearchTerm(text, phone, loanNumber) };
}

export function answerFinanceQuery(query, data = {}) {
  const summary = data.summary || {};
  const overdueLoans = (data.loans || []).filter(
    (loan) => ['active', 'overdue'].includes(loan.status) && (Number(loan.dpdDays) > 0 || loan.status === 'overdue'),
  );
  const overdueAmount = overdueLoans.reduce(
    (total, loan) => total + getNextScheduledEmi(loan) + (Number(loan.odPenaltyDue) || 0) + (Number(loan.bounceChargesDue) || 0),
    0,
  );

  if (query === 'cash') return `Cash in hand is ₹${Number(summary.cashInHand || 0).toLocaleString('en-IN')}.`;
  if (query === 'today_collection') return `Today's collection is ₹${Number(summary.todayCollectionTotal || 0).toLocaleString('en-IN')}.`;
  if (query === 'pending_dues') {
    return `Pending dues are ₹${Number(summary.pendingDuesAmount || 0).toLocaleString('en-IN')} across ${Number(summary.pendingDuesCount || 0)} loan(s).`;
  }
  if (query === 'overdue') {
    return `${overdueLoans.length} loan(s) are overdue, with estimated dues of ₹${Math.round(overdueAmount).toLocaleString('en-IN')}.`;
  }
  return 'I could not find that finance summary.';
}
