export function findLoanById(state, loanId) {
  return (state.loans || []).find((loan) => String(loan.id) === String(loanId)) || null;
}

export function findCustomerById(state, customerId) {
  return (state.customers || []).find((customer) => String(customer.id) === String(customerId)) || null;
}
