import { postVoucher, reverseVoucher } from '../db/mysql.js';

export function postJournalVoucher(input) {
  return postVoucher(input);
}

export function reverseJournalVoucher(voucher) {
  return reverseVoucher(voucher);
}
