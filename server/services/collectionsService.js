import { allocateReceiptPayment } from '../lib/financeEngine.js';
import { findCollectionReplay } from '../repositories/collectionsRepository.js';

export function resolveCollectionReplay(state, clientUuid) {
  return findCollectionReplay(state, clientUuid);
}

export function allocateCollection(input) {
  return allocateReceiptPayment(input);
}
