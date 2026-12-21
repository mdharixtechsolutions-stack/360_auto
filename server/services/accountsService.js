import { postJournalVoucher, reverseJournalVoucher } from '../repositories/accountsRepository.js';

export function postJournalEntry(input) {
  return postJournalVoucher(input);
}

export function reverseJournalEntry(voucher) {
  return reverseJournalVoucher(voucher);
}
