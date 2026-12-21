import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const requiredTestDbEnv = ['MYSQL_TEST_DB_HOST', 'MYSQL_TEST_DB_USER', 'MYSQL_TEST_DB_NAME'];
const canRun = requiredTestDbEnv.every((key) => Boolean(process.env[key]));

test('MySQL API, idempotency, and transaction rollback integration', { skip: !canRun }, async (t) => {
  process.env.DB_HOST = process.env.MYSQL_TEST_DB_HOST;
  process.env.DB_PORT = process.env.MYSQL_TEST_DB_PORT || '3306';
  process.env.DB_USER = process.env.MYSQL_TEST_DB_USER;
  process.env.DB_PASSWORD = process.env.MYSQL_TEST_DB_PASSWORD || '';
  process.env.DB_NAME = process.env.MYSQL_TEST_DB_NAME;
  process.env.JWT_SECRET = process.env.MYSQL_TEST_JWT_SECRET || '360auto-integration-test-secret-rotate-me';
  process.env.DISABLE_DEMO_MODE = 'false';

  const [{ app }, mysqlStore, stateStore, poolModule] = await Promise.all([
    import('../index.js'),
    import('../db/mysql.js'),
    import('../db/store.js'),
    import('../db/pool.js'),
  ]);
  await mysqlStore.initializeMySqlStore();
  const originalState = JSON.parse(JSON.stringify(stateStore.getDb()));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  t.after(async () => {
    stateStore.setDbState(originalState);
    await mysqlStore.saveDb();
    await mysqlStore.waitForPendingSave();
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    await poolModule.closeMySqlPool();
  });

  const responseJson = async (path, options = {}) => {
    const response = await fetch(`${baseUrl}${path}`, options);
    return { response, body: await response.json() };
  };

  const health = await responseJson('/api/health');
  assert.equal(health.response.status, 200);
  assert.deepEqual(health.body, { ok: true, database: 'mysql' });

  const login = await responseJson('/api/auth/demo-session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ roleSlug: 'superadmin' }),
  });
  assert.equal(login.response.status, 200);
  assert.ok(login.body.token);
  assert.ok(login.body.refreshToken);
  const authHeaders = {
    authorization: `Bearer ${login.body.token}`,
    'content-type': 'application/json',
  };

  const protectedState = await responseJson('/api/state', { headers: authHeaders });
  assert.equal(protectedState.response.status, 200);

  const customer = await responseJson('/api/customers', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ fullName: `Integration ${randomUUID()}`, phone: `9${Date.now().toString().slice(-9)}` }),
  });
  assert.equal(customer.response.status, 201);
  const deletedCustomer = await responseJson(`/api/customers/${customer.body.customer.id}`, {
    method: 'DELETE',
    headers: authHeaders,
  });
  assert.equal(deletedCustomer.response.status, 200);

  const vehicleLoan = await responseJson('/api/loans', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      loanType: 'vehicle',
      vehicleCondition: 'USED',
      customerMode: 'new',
      newCustomer: {
        fullName: 'தமிழ் வாடிக்கையாளர்',
        phone: `8${Date.now().toString().slice(-9)}`,
      },
      principalAmount: 10000,
      disbursementMode: 'cash',
      previousOwner: 'முருகன்',
      rcNo: 'TN01RC1234',
      rcDate: '2021-06-15',
      mfgYear: 2020,
      odometerKm: 42000,
      marketValuation: 85000,
      ltvPct: 60,
      hypothecationStatus: 'active',
      nocStatus: 'pending',
      brokerPayout: 1000,
      sellerPayout: 9000,
    }),
  });
  assert.equal(vehicleLoan.response.status, 201);
  assert.equal(vehicleLoan.body.customer.fullName, 'தமிழ் வாடிக்கையாளர்');
  const [vehicleRows] = await poolModule.query(
    'SELECT vehicle_condition, previous_owner, rc_no, mfg_year, odometer_km, market_valuation FROM vehicles WHERE loan_id = ?',
    [vehicleLoan.body.loan.id],
  );
  assert.deepEqual(vehicleRows[0], {
    vehicle_condition: 'USED',
    previous_owner: 'முருகன்',
    rc_no: 'TN01RC1234',
    mfg_year: 2020,
    odometer_km: 42000,
    market_valuation: '85000.00',
  });

  const importLoanNo = `IMPORT-${randomUUID()}`;
  const loanImportPayload = {
    loanType: 'vehicle',
    idempotencyKey: randomUUID(),
    rows: [{
      loanNo: importLoanNo,
      customerId: vehicleLoan.body.customer.id,
      loanType: 'vehicle',
      loanDate: '2025-01-15',
      principalAmount: 12000,
      annualInterestRate: 12,
      tenure: 6,
      frequency: 'monthly',
      interestType: 'flat',
      paidInstallments: 1,
      vehicleCondition: 'USED',
    }],
  };
  const importPreview = await responseJson('/api/loans/import/preview', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify(loanImportPayload),
  });
  assert.equal(importPreview.response.status, 200);
  assert.equal(importPreview.body.validCount, 1);
  const imported = await responseJson('/api/loans/import', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify(loanImportPayload),
  });
  assert.equal(imported.response.status, 201);
  assert.equal(imported.body.imported, 1);
  const replayedImport = await responseJson('/api/loans/import', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify(loanImportPayload),
  });
  assert.equal(replayedImport.response.status, 200);
  assert.equal(replayedImport.body.duplicate, true);
  const [importedLoanRows] = await poolModule.query(
    'SELECT payload FROM loans WHERE id = ? AND branch_id = ? AND book_type = ?',
    [imported.body.loanIds[0], login.body.branch.id, 'accounted'],
  );
  const importedLoan = typeof importedLoanRows[0].payload === 'string'
    ? JSON.parse(importedLoanRows[0].payload)
    : importedLoanRows[0].payload;
  assert.equal(importedLoan.openingBalanceImported, true);
  assert.equal(importedLoan.ledgerPostingStatus, 'not_posted');
  assert.equal(importedLoan.disbursedCashAmount, 0);

  const rollbackLoanNo = `ROLLBACK-${randomUUID()}`;
  const duplicateInFile = await responseJson('/api/loans/import', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      loanType: 'vehicle',
      idempotencyKey: randomUUID(),
      rows: [
        { ...loanImportPayload.rows[0], loanNo: rollbackLoanNo },
        { ...loanImportPayload.rows[0], loanNo: rollbackLoanNo },
      ],
    }),
  });
  assert.equal(duplicateInFile.response.status, 422);

  const clientUuid = randomUUID();
  const receiptPayload = {
    loanId: 'LN-1001',
    paymentMode: 'cash',
    amountReceived: 1,
    receiptType: 'emi',
    clientUuid,
  };
  const receipt = await responseJson('/api/receipts', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify(receiptPayload),
  });
  assert.equal(receipt.response.status, 201);
  const duplicate = await responseJson('/api/receipts', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify(receiptPayload),
  });
  assert.equal(duplicate.response.status, 200);
  assert.equal(duplicate.body.duplicate, true);

  const transactionId = `rollback-${randomUUID()}`;
  await assert.rejects(poolModule.withTransaction(async (connection) => {
    await connection.execute(
      'INSERT INTO sync_queue (id, client_uuid, event_type, payload) VALUES (?, ?, ?, ?)',
      [transactionId, transactionId, 'test', JSON.stringify({ rollback: true })],
    );
    throw new Error('forced rollback');
  }), /forced rollback/);
  const [rows] = await poolModule.query('SELECT id FROM sync_queue WHERE id = ?', [transactionId]);
  assert.equal(rows.length, 0);

  const refresh = await responseJson('/api/auth/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: login.body.refreshToken }),
  });
  assert.equal(refresh.response.status, 200);
  assert.ok(refresh.body.token);
});
