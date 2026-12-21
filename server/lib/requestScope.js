import { AsyncLocalStorage } from 'node:async_hooks';

const requestScope = new AsyncLocalStorage();

export function runWithRequestScope(scope, callback) {
  return requestScope.run(scope, callback);
}

export function getRequestScope() {
  return requestScope.getStore() || null;
}
