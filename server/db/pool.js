import fs from 'node:fs';
import mysql from 'mysql2/promise';

function getPoolConfig(env = process.env) {
  return {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || '',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || '',
    charset: 'UTF8MB4_UNICODE_CI',
    waitForConnections: true,
    connectionLimit: Number(env.DB_CONNECTION_LIMIT || 10),
    queueLimit: 0,
    timezone: '+05:30',
    ssl: env.DB_SSL === 'true'
      ? {
        rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
        ...(env.DB_SSL_CA ? { ca: env.DB_SSL_CA.replace(/\\n/g, '\n') } : {}),
        ...(env.DB_SSL_CA_FILE ? { ca: fs.readFileSync(env.DB_SSL_CA_FILE, 'utf8') } : {}),
      }
      : undefined,
  };
}

export const pool = mysql.createPool(getPoolConfig());

export async function query(sql, values = []) {
  return pool.execute(sql, values);
}

export async function withConnectionTransaction(connection, work) {
  await connection.beginTransaction();
  try {
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      error.rollbackError = rollbackError;
    }
    throw error;
  }
}

export async function withTransaction(work) {
  const connection = await pool.getConnection();
  try {
    return await withConnectionTransaction(connection, work);
  } finally {
    connection.release();
  }
}

export async function checkDatabaseHealth() {
  const [rows] = await query('SELECT 1 AS health');
  if (Number(rows[0]?.health) !== 1) {
    throw new Error('MySQL health check returned an unexpected result.');
  }
  return true;
}

export async function assertDatabaseSchema() {
  const requiredTables = [
    'branches', 'users', 'roles', 'permissions', 'login_history', 'customers',
    'co_applicants', 'vehicles', 'loans', 'loan_schedules', 'fd_accounts',
    'seizing_records', 'receipts', 'vouchers', 'ledger_groups', 'accounts',
    'attendance', 'salary_slips', 'app_releases', 'audit_logs', 'sync_queue', 'app_data',
    'loan_import_batches',
  ];
  const [rows] = await query(
    'SELECT TABLE_NAME AS tableName FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = ?',
    ['BASE TABLE'],
  );
  const found = new Set(rows.map((row) => row.tableName));
  const missing = requiredTables.filter((table) => !found.has(table));
  if (missing.length) {
    const migrationHint = missing.includes('loan_import_batches')
      ? ' Apply server/db/migrations/003_loan_import_batches.sql or re-import server/db/schema.sql.'
      : ' Import server/db/schema.sql.';
    throw new Error(`MySQL schema is incomplete. Missing table(s): ${missing.join(', ')}.${migrationHint}`);
  }

  const requiredColumns = {
    customers: ['branch_id', 'book_type'],
    co_applicants: ['branch_id', 'book_type'],
    vehicles: [
      'branch_id', 'book_type', 'dealer_id', 'vehicle_condition', 'proforma_invoice_no',
      'ex_showroom_price', 'on_road_price', 'road_tax_reg_amount', 'down_payment',
      'expected_delivery_date', 'previous_owner', 'rc_no', 'rc_date', 'mfg_year',
      'odometer_km', 'market_valuation', 'ltv_pct', 'fc_expiry', 'permit_expiry',
      'insurance_company', 'insurance_policy_no', 'insurance_start_date',
      'insurance_expiry', 'insurance_collected', 'insurance_paid',
      'hypothecation_status', 'noc_status', 'broker_payout', 'seller_payout',
    ],
    loans: ['branch_id', 'book_type'],
    loan_schedules: ['branch_id', 'book_type'],
    fd_accounts: ['branch_id', 'book_type'],
    seizing_records: ['branch_id', 'book_type'],
    receipts: ['branch_id', 'book_type'],
    accounts: ['branch_id', 'book_type'],
    vouchers: ['branch_id', 'book_type'],
    attendance: ['branch_id', 'book_type'],
    salary_slips: ['branch_id', 'book_type'],
    audit_logs: ['branch_id', 'book_type'],
    sync_queue: ['branch_id', 'book_type'],
    login_history: ['branch_id'],
    app_data: ['branch_id', 'book_type'],
  };
  const [columnRows] = await query(
    'SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE()',
  );
  const columnsByTable = new Map();
  for (const row of columnRows) {
    if (!columnsByTable.has(row.tableName)) columnsByTable.set(row.tableName, new Set());
    columnsByTable.get(row.tableName).add(row.columnName);
  }
  const missingColumns = [];
  for (const [table, columns] of Object.entries(requiredColumns)) {
    for (const column of columns) {
      if (!columnsByTable.get(table)?.has(column)) missingColumns.push(`${table}.${column}`);
    }
  }
  if (missingColumns.length) {
    const scopeColumnsMissing = missingColumns.some((column) => /\.(branch_id|book_type)$/.test(column));
    const vehicleColumnsMissing = missingColumns.some((column) => column.startsWith('vehicles.'));
    const migrations = [
      scopeColumnsMissing ? 'server/db/migrations/001_branch_book_scope.sql' : null,
      vehicleColumnsMissing ? 'server/db/migrations/002_vehicle_condition_fields.sql' : null,
    ].filter(Boolean);
    const migrationHint = migrations.length
      ? ` Apply the required migration(s) in order: ${migrations.join(', ')}.`
      : ' Import server/db/schema.sql.';
    throw new Error(
      `MySQL schema is missing required columns: ${missingColumns.join(', ')}.${migrationHint}`,
    );
  }
}

export async function closeMySqlPool() {
  await pool.end();
}
