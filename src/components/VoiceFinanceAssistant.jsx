import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Bot,
  CheckCircle2,
  CircleAlert,
  LoaderCircle,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '../services/api.js';
import { answerFinanceQuery, parseFinanceCommand } from '../services/voiceAssistant.js';
import { calculateSettlementQuote, formatINR, roundMoney } from '../utils/financeEngine.js';
import { generateClientUuid, queueOfflineAction } from '../utils/offlineSync.js';

function customerForLoan(loan, customers) {
  return customers.find((customer) => customer.id === loan.customerId);
}

function quoteForLoan(loan, data, waiverAmount) {
  const alreadyPaid = (data.receipts || [])
    .filter((receipt) => receipt.loanId === loan.id)
    .reduce((sum, receipt) => sum + (Number(receipt.amountReceived) || 0), 0);
  return calculateSettlementQuote({
    totalLoanAmount: loan.totalPayable || loan.principalAmount,
    alreadyPaid,
    outstandingPrincipal: loan.outstandingPrincipal,
    settlementPct: Number(data.settings?.defaultSettlementPct ?? data.company?.defaultSettlementPct ?? 2.5),
    penaltyDue: (Number(loan.odPenaltyDue) || 0) + (Number(loan.bounceChargesDue) || 0),
    waiver: Number(waiverAmount) || 0,
  });
}

function receiptDueForLoan(loan) {
  const nextInstallment = (loan.schedule || []).find((row) => row.status !== 'paid');
  const installmentDue = nextInstallment
    ? Math.max(0, Number(nextInstallment.principalComponent) - (Number(nextInstallment.paidPrincipal) || 0))
      + Math.max(0, Number(nextInstallment.interestComponent) - (Number(nextInstallment.paidInterest) || 0))
    : Number(loan.emiAmount) || 0;
  return roundMoney(
    installmentDue + (Number(loan.odPenaltyDue) || 0) + (Number(loan.bounceChargesDue) || 0),
  );
}

function findLoanMatches(searchTerm, loans, customers) {
  const term = String(searchTerm || '').trim().toLowerCase();
  if (!term) return [];
  const digits = term.replace(/\D/g, '');
  return loans.filter((loan) => {
    if (!['active', 'overdue', 'seized'].includes(loan.status)) return false;
    const customer = customerForLoan(loan, customers);
    const fields = [loan.loanNo, loan.id, customer?.fullName, customer?.phone].filter(Boolean).map(String);
    return fields.some((field) => field.toLowerCase().includes(term))
      || (digits.length >= 6 && String(customer?.phone || '').replace(/\D/g, '').includes(digits));
  });
}

function currencyFieldLabel(isSettlement) {
  return isSettlement ? 'Settlement amount' : 'Receipt amount';
}

function matchesSettlementQuote(amount, payoff) {
  return Number.isFinite(Number(amount))
    && Number.isFinite(Number(payoff))
    && Math.abs(Math.round(Number(amount) * 100) - Math.round(Number(payoff) * 100)) <= 1;
}

function answerRecordQuestion(command, data) {
  const text = String(command || '').toLowerCase();
  const asksForRecord = /\b(customer|borrower|loan|account|mobile|phone|address|emi|outstanding|due|status|details|balance)\b/i.test(text);
  if (!asksForRecord) return null;

  const customers = data.customers || [];
  const loans = data.loans || [];
  const digits = text.replace(/\D/g, '');
  const loanMatches = loans.filter((loan) => {
    const loanNo = String(loan.loanNo || '').toLowerCase();
    const id = String(loan.id || '').toLowerCase();
    return (loanNo && text.includes(loanNo)) || (id && text.includes(id))
      || (digits.length >= 6 && customers.some((customer) => customer.id === loan.customerId
        && String(customer.phone || '').replace(/\D/g, '').includes(digits)));
  });
  let customerMatches = customers.filter((customer) => {
    const name = String(customer.fullName || '').toLowerCase();
    const code = String(customer.code || '').toLowerCase();
    const phone = String(customer.phone || '').replace(/\D/g, '');
    const nameParts = name.split(/\s+/).filter((part) => part.length >= 3);
    return (name && text.includes(name)) || (code && text.includes(code))
      || nameParts.some((part) => text.includes(part))
      || (digits.length >= 6 && phone.includes(digits));
  });
  if (loanMatches.length) {
    const ids = new Set(loanMatches.map((loan) => loan.customerId));
    customerMatches = customers.filter((customer) => ids.has(customer.id));
  }

  if (!customerMatches.length) {
    return 'I can look that up. Please give me the customer name, mobile number, or loan number so I can find the right record.';
  }
  if (customerMatches.length > 1) {
    return `I found more than one matching customer: ${customerMatches.slice(0, 5).map((customer) => `${customer.fullName} (${customer.phone || 'no mobile'})`).join('; ')}. Which one do you mean?`;
  }

  const customer = customerMatches[0];
  const relatedLoans = loanMatches.length
    ? loanMatches
    : loans.filter((loan) => loan.customerId === customer.id);
  const wantsPhone = /phone|mobile|contact/i.test(text);
  const wantsAddress = /address|location/i.test(text);
  if (wantsPhone && !/\b(details|customer|loan|account)\b/i.test(text)) {
    return `${customer.fullName}'s mobile number is ${customer.phone || 'not available in the record'}.`;
  }
  if (wantsAddress && !/\b(details|customer|loan|account)\b/i.test(text)) {
    return `${customer.fullName}'s address is ${customer.address || customer.city || 'not available in the record'}.`;
  }
  const loanSummary = relatedLoans.length
    ? relatedLoans.map((loan) => `${loan.loanNo}: ${loan.loanType || 'loan'}, ${loan.status}; principal ${formatINR(loan.principalAmount || 0)}, EMI ${formatINR(loan.emiAmount || 0)}, outstanding principal ${formatINR(loan.outstandingPrincipal || 0)}, current installment due ${formatINR(receiptDueForLoan(loan))}`).join(' | ')
    : 'No loan is linked to this customer in the current branch.';
  return `${customer.fullName} · Mobile ${customer.phone || 'not available'} · ${customer.city || ''}${customer.address ? ` · ${customer.address}` : ''} · KYC ${customer.kycStatus || 'not recorded'}. ${loanSummary}`;
}

export default function VoiceFinanceAssistant({
  data,
  onClose,
  onNavigate,
  onRefresh,
  onReceiptCreated,
  onRequireAuth,
  onToast,
}) {
  const [messages, setMessages] = useState([
    { id: 'welcome', role: 'assistant', text: 'Ask about cash, collections, dues, or say “collect 1,500 cash from [customer/mobile/loan number]”. I will show a preview before any posting.' },
  ]);
  const [input, setInput] = useState('');
  const [speechLanguage, setSpeechLanguage] = useState('en-IN');
  const [speakResponses, setSpeakResponses] = useState(false);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [disambiguation, setDisambiguation] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);

  const speechAvailable = typeof window !== 'undefined'
    && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const pendingQuote = useMemo(() => {
    if (!pendingAction || pendingAction.intent !== 'settlement') return null;
    return quoteForLoan(pendingAction.loan, data, pendingAction.waiverAmount);
  }, [pendingAction, data]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, disambiguation, pendingAction]);

  useEffect(() => () => {
    recognitionRef.current?.stop();
    if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
  }, []);

  const reply = (text) => {
    setMessages((current) => [...current, { id: generateClientUuid(), role: 'assistant', text }]);
    if (speakResponses && typeof window !== 'undefined' && window.speechSynthesis
      && typeof SpeechSynthesisUtterance !== 'undefined') {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = speechLanguage;
      window.speechSynthesis.speak(utterance);
    }
  };

  const prepareAction = (parsed, loan) => {
    const isSettlement = parsed.intent === 'settlement';
    const quote = isSettlement ? quoteForLoan(loan, data, parsed.waiverAmount) : null;
    const defaultAmount = isSettlement ? quote.finalSettlementAmount : receiptDueForLoan(loan);
    const amountFromQuote = parsed.amount === null || parsed.amount === undefined;
    const amount = amountFromQuote ? defaultAmount : parsed.amount;
    const cashAmount = parsed.paymentMode === 'split' ? roundMoney(amount / 2) : amount;
    setDisambiguation(null);
    setPendingAction({
      intent: parsed.intent,
      loan,
      amount: String(amount),
      amountFromQuote,
      waiverAmount: String(parsed.waiverAmount || 0),
      paymentMode: parsed.paymentMode,
      cashAmount: String(cashAmount),
      bankAmount: String(roundMoney(amount - cashAmount)),
      autoPrint: true,
      clientUuid: generateClientUuid(),
    });
  };

  const processCommand = (command) => {
    const parsed = parseFinanceCommand(command);
    if (parsed.intent === 'navigate') {
      onNavigate(parsed.view);
      reply(`Opening ${parsed.view.replace(/[-]/g, ' ')}.`);
      return;
    }
    if (parsed.intent === 'finance_query') {
      reply(answerFinanceQuery(parsed.query, data));
      return;
    }
    const recordAnswer = answerRecordQuestion(command, data);
    if (recordAnswer) {
      reply(recordAnswer);
      return;
    }
    if (!['receipt', 'settlement'].includes(parsed.intent)) {
      reply('I could not identify that action. Try a finance query, “open billing”, “collect [amount] from [customer/mobile/loan number]”, or “settle [loan number]”.');
      return;
    }
    if (!parsed.searchTerm) {
      reply('Please include the customer name, mobile number, or loan number so I can find the correct account.');
      return;
    }

    const matches = findLoanMatches(parsed.searchTerm, data.loans || [], data.customers || []);
    if (!matches.length) {
      reply(`I could not find an active loan for “${parsed.searchTerm}”. Check the name, mobile number, or loan number and try again.`);
      return;
    }
    if (matches.length > 1) {
      setPendingAction(null);
      setDisambiguation({ parsed, loans: matches });
      reply(`I found ${matches.length} matching loans. Select the correct loan to review its ${parsed.intent === 'settlement' ? 'settlement' : 'receipt'} preview.`);
      return;
    }
    prepareAction(parsed, matches[0]);
    reply(`I found ${matches[0].loanNo}. Review the details below; nothing is posted until you confirm.`);
  };

  const submitCommand = (event) => {
    event.preventDefault();
    const command = input.trim();
    if (!command || busy) return;
    setMessages((current) => [...current, { id: generateClientUuid(), role: 'user', text: command }]);
    setInput('');
    processCommand(command);
  };

  const startListening = () => {
    if (!speechAvailable || listening) return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new Recognition();
    recognition.lang = speechLanguage;
    recognition.interimResults = false;
    recognition.continuous = false;
    recognitionRef.current = recognition;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setInput(transcript);
      setMessages((current) => [...current, { id: generateClientUuid(), role: 'user', text: transcript }]);
      processCommand(transcript);
    };
    recognition.onerror = (event) => {
      reply(event.error === 'not-allowed'
        ? 'Microphone access was denied. You can still type your command below.'
        : 'Voice input is unavailable right now. Please type your command instead.');
    };
    recognition.onend = () => setListening(false);
    setListening(true);
    try {
      recognition.start();
    } catch (error) {
      setListening(false);
      reply(`Could not start voice input: ${error.message || 'try typing your command instead.'}`);
    }
  };

  const updateAmount = (value) => setPendingAction((current) => ({ ...current, amount: value }));

  const updatePaymentMode = (mode) => {
    setPendingAction((current) => {
      const amount = Number(current.amount) || 0;
      const cashAmount = mode === 'cash' ? amount : mode === 'split' ? roundMoney(amount / 2) : 0;
      return {
        ...current,
        paymentMode: mode,
        cashAmount: String(cashAmount),
        bankAmount: String(roundMoney(amount - cashAmount)),
      };
    });
  };

  const updateWaiver = (value) => setPendingAction((current) => {
    const next = { ...current, waiverAmount: value };
    if (current.amountFromQuote) {
      next.amount = String(quoteForLoan(current.loan, data, value).finalSettlementAmount);
    }
    return next;
  });

  const confirmAction = async () => {
    if (!pendingAction || busy) return;
    const amount = roundMoney(Number(pendingAction.amount) || 0);
    if (amount <= 0) {
      reply('Enter an amount greater than zero before confirming.');
      return;
    }
    if (pendingAction.intent === 'settlement' && !matchesSettlementQuote(amount, pendingQuote.finalSettlementAmount)) {
      reply(`Settlement amount must match the calculated payoff of ${formatINR(pendingQuote.finalSettlementAmount)}. Adjust the amount or waiver before confirming.`);
      return;
    }
    if (pendingAction.paymentMode === 'split'
      && Math.abs((Number(pendingAction.cashAmount) || 0) + (Number(pendingAction.bankAmount) || 0) - amount) > 0.01) {
      reply('Cash and bank amounts must add up to the total receipt amount.');
      return;
    }

    const payload = {
      loanId: pendingAction.loan.id,
      receiptType: pendingAction.intent === 'settlement' ? 'settlement' : 'emi',
      amountReceived: amount,
      paymentMode: pendingAction.paymentMode,
      cashAmount: pendingAction.paymentMode === 'split' ? Number(pendingAction.cashAmount) || 0 : undefined,
      bankAmount: pendingAction.paymentMode === 'split' ? Number(pendingAction.bankAmount) || 0 : undefined,
      waiverAmount: Number(pendingAction.waiverAmount) || 0,
      settlementPct: pendingAction.intent === 'settlement'
        ? Number(data.settings?.defaultSettlementPct ?? data.company?.defaultSettlementPct ?? 2.5)
        : undefined,
      receiptDate: new Date().toISOString().slice(0, 10),
      syncSource: 'web',
      source: 'voice_assistant',
      remarks: `Confirmed via 360Auto voice assistant${pendingAction.intent === 'settlement' ? ' · settlement' : ''}`,
      clientUuid: pendingAction.clientUuid,
      client_uuid: pendingAction.clientUuid,
    };

    setBusy(true);
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await queueOfflineAction({
          actionType: 'receipt',
          payload,
          summaryLabel: `${pendingAction.loan.loanNo} · ${formatINR(amount)}`,
          branchId: data?.activeBranchId,
          bookType: data?.bookType,
          userId: data?.user?.id,
        });
        setPendingAction(null);
        reply(`Saved offline for ${pendingAction.loan.loanNo}. It will sync when you are back online; no receipt has been printed yet.`);
        await onRefresh?.();
        return;
      }

      const response = await api.post('/receipts', payload);
      if (response.pendingApproval) {
        setPendingAction(null);
        reply(response.message || 'This receipt is waiting for approval.');
        await onRefresh?.();
        return;
      }
      if (response.conflict) {
        setPendingAction(null);
        reply('The server flagged this payment as a sync conflict. Review it in the Sync Conflicts screen; no receipt was printed.');
        await onRefresh?.();
        return;
      }
      if (!response.receipt) throw new Error('The server did not return the saved receipt.');

      await onRefresh?.();
      onReceiptCreated(response.receipt, Boolean(pendingAction.autoPrint && !response.duplicate));
      setPendingAction(null);
      reply(response.duplicate
        ? `This request was already processed as ${response.receipt.receiptNo}.`
        : `Receipt ${response.receipt.receiptNo} was saved for ${pendingAction.loan.loanNo}. The ledger and dashboard have been refreshed.`);
      if (!response.duplicate) onToast?.(`Receipt ${response.receipt.receiptNo} saved and posted.`);
    } catch (error) {
      if (error.status === 401) onRequireAuth?.();
      reply(error.message || 'Unable to save this receipt. The preview remains available so you can retry safely.');
    } finally {
      setBusy(false);
    }
  };

  const cancelPreview = () => {
    setPendingAction(null);
    setDisambiguation(null);
  };

  return (
    <>
      <button
        type="button"
        aria-label="Close finance assistant"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-slate-900/20 cursor-pointer"
      />
      <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[460px] flex-col border-l border-blue-100 bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-blue-100 bg-gradient-to-r from-blue-50 via-white to-emerald-50 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Bot className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-slate-900">360Auto Finance Assistant</div>
              <div className="text-[11px] font-medium text-emerald-700">Preview required · secure posting</div>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close assistant" className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-800">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
            <AudioLines className="h-3.5 w-3.5 text-blue-600" />
            <select value={speechLanguage} onChange={(event) => setSpeechLanguage(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700">
              <option value="en-IN">English (India)</option>
              <option value="ta-IN">தமிழ் (India)</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => setSpeakResponses((value) => !value)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
            aria-pressed={speakResponses}
          >
            {speakResponses ? <Volume2 className="h-3.5 w-3.5 text-blue-600" /> : <VolumeX className="h-3.5 w-3.5" />}
            Speak replies
          </button>
          {!speechAvailable && <span className="text-[10px] font-medium text-amber-700">Voice unavailable here; type commands below.</span>}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8FBFF] px-4 py-4">
          <div className="flex flex-wrap gap-1.5">
            {['Cash in hand', "Today's collection", 'Pending dues', 'Overdue summary', 'Open billing'].map((suggestion) => (
              <button
                type="button"
                key={suggestion}
                onClick={() => {
                  setMessages((current) => [...current, { id: generateClientUuid(), role: 'user', text: suggestion }]);
                  processCommand(suggestion);
                }}
                className="rounded-full border border-blue-100 bg-white px-2.5 py-1 text-[10px] font-semibold text-blue-700 hover:bg-blue-50"
              >
                {suggestion}
              </button>
            ))}
          </div>

          {messages.map((message) => (
            <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                message.role === 'user'
                  ? 'rounded-br-md bg-blue-600 text-white'
                  : 'rounded-bl-md border border-slate-200 bg-white text-slate-700 shadow-sm'
              }`}>
                {message.text}
              </div>
            </div>
          ))}

          {disambiguation && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold text-amber-900">
                <CircleAlert className="h-4 w-4" />
                Select the correct loan
              </div>
              <div className="space-y-1.5">
                {disambiguation.loans.map((loan) => {
                  const customer = customerForLoan(loan, data.customers || []);
                  return (
                    <button
                      type="button"
                      key={loan.id}
                      onClick={() => prepareAction(disambiguation.parsed, loan)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-100 bg-white px-3 py-2 text-left hover:border-blue-300 hover:bg-blue-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold text-slate-800">{loan.loanNo} · {customer?.fullName || 'Customer'}</span>
                        <span className="block truncate text-[10px] text-slate-500">{customer?.phone || 'No mobile'} · {loan.status}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-blue-600" />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {pendingAction && (
            <section className="rounded-2xl border border-emerald-200 bg-white p-3.5 shadow-sm">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Confirmation preview
                  </div>
                  <div className="mt-1 text-[10px] text-slate-500">No database changes until you confirm.</div>
                </div>
                <button type="button" onClick={cancelPreview} disabled={busy} className="text-[10px] font-semibold text-slate-500 hover:text-slate-800">Cancel</button>
              </div>

              <div className="rounded-xl bg-blue-50/70 px-3 py-2">
                <div className="text-xs font-bold text-slate-800">{pendingAction.loan.loanNo} · {customerForLoan(pendingAction.loan, data.customers || [])?.fullName}</div>
                <div className="mt-0.5 text-[10px] text-slate-600">{customerForLoan(pendingAction.loan, data.customers || [])?.phone || 'Mobile not listed'} · {pendingAction.intent === 'settlement' ? 'Settlement' : 'Receipt'}</div>
              </div>

              {pendingQuote && (
                <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="rounded-lg bg-slate-50 px-2.5 py-2 text-slate-600">Principal <strong className="float-right text-slate-800">{formatINR(pendingQuote.balancePrincipal)}</strong></div>
                  <div className="rounded-lg bg-slate-50 px-2.5 py-2 text-slate-600">Interest <strong className="float-right text-slate-800">{formatINR(pendingQuote.settlementInterest)}</strong></div>
                  <div className="rounded-lg bg-slate-50 px-2.5 py-2 text-slate-600">OD / bounce <strong className="float-right text-slate-800">{formatINR(pendingQuote.penaltyDue)}</strong></div>
                  <div className="rounded-lg bg-slate-50 px-2.5 py-2 text-slate-600">Waiver <strong className="float-right text-slate-800">{formatINR(pendingQuote.waiver)}</strong></div>
                  <div className="col-span-2 rounded-lg bg-emerald-50 px-2.5 py-2 text-slate-700">Calculated payoff <strong className="float-right text-emerald-800">{formatINR(pendingQuote.finalSettlementAmount)}</strong></div>
                </div>
              )}

              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[10px] font-semibold text-slate-600">
                  <span>{currencyFieldLabel(pendingAction.intent === 'settlement')}</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={pendingAction.amount}
                    onChange={(event) => updateAmount(event.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 outline-none focus:border-blue-400"
                  />
                </label>
                <label className="space-y-1 text-[10px] font-semibold text-slate-600">
                  <span>Payment mode</span>
                  <select value={pendingAction.paymentMode} onChange={(event) => updatePaymentMode(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-800">
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="split">Split cash/bank</option>
                  </select>
                </label>
                {pendingAction.intent === 'settlement' && (
                  <label className="col-span-2 space-y-1 text-[10px] font-semibold text-slate-600">
                    <span>Waiver amount</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={pendingAction.waiverAmount}
                      onChange={(event) => updateWaiver(event.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-blue-400"
                    />
                  </label>
                )}
                {pendingAction.paymentMode === 'split' && (
                  <>
                    <label className="space-y-1 text-[10px] font-semibold text-slate-600">
                      <span>Cash portion</span>
                      <input type="number" min="0" step="0.01" value={pendingAction.cashAmount} onChange={(event) => setPendingAction((current) => ({ ...current, cashAmount: event.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs" />
                    </label>
                    <label className="space-y-1 text-[10px] font-semibold text-slate-600">
                      <span>Bank portion</span>
                      <input type="number" min="0" step="0.01" value={pendingAction.bankAmount} onChange={(event) => setPendingAction((current) => ({ ...current, bankAmount: event.target.value }))} className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs" />
                    </label>
                  </>
                )}
              </div>

              <label className="mt-2 flex items-center gap-2 text-[10px] font-semibold text-slate-600">
                <input type="checkbox" checked={pendingAction.autoPrint} onChange={(event) => setPendingAction((current) => ({ ...current, autoPrint: event.target.checked }))} className="accent-blue-600" />
                Open and print the branded receipt after confirmation
              </label>

              <button
                type="button"
                disabled={busy || (pendingQuote && !matchesSettlementQuote(pendingAction.amount, pendingQuote.finalSettlementAmount))}
                onClick={confirmAction}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Confirm & post
              </button>
              {pendingQuote && !matchesSettlementQuote(pendingAction.amount, pendingQuote.finalSettlementAmount) && (
                <div className="mt-1.5 text-[10px] font-medium text-amber-700">Settlement amount must equal the calculated payoff.</div>
              )}
            </section>
          )}
          <div ref={messagesEndRef} />
        </div>

        <form onSubmit={submitCommand} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3">
          <button
            type="button"
            disabled={!speechAvailable || listening || busy}
            onClick={startListening}
            title={speechAvailable ? 'Speak command' : 'Voice recognition unavailable; type your command'}
            aria-label={listening ? 'Listening' : 'Start voice command'}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              listening ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-blue-200 bg-blue-50 text-blue-700'
            } disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {listening ? <MicOff className="h-4 w-4 animate-pulse" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            disabled={busy}
            placeholder="Type a command or ask about finance…"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-800 outline-none focus:border-blue-400 focus:bg-white"
          />
          <button type="submit" disabled={!input.trim() || busy} aria-label="Send command" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
            <Send className="h-4 w-4" />
          </button>
        </form>
      </aside>
    </>
  );
}
