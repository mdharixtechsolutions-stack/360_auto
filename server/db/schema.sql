CREATE DATABASE IF NOT EXISTS auto360_erp
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
USE auto360_erp;

CREATE TABLE IF NOT EXISTS branches (
  id VARCHAR(191) PRIMARY KEY,
  code VARCHAR(64) NULL,
  name VARCHAR(191) NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  payload JSON NOT NULL,
  UNIQUE KEY uq_branches_code (code),
  KEY idx_branches_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS roles (
  id VARCHAR(191) PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  payload JSON NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS permissions (
  role_slug VARCHAR(64) NOT NULL,
  module_key VARCHAR(100) NOT NULL,
  permission_json JSON NOT NULL,
  PRIMARY KEY (role_slug, module_key),
  CONSTRAINT fk_permissions_role FOREIGN KEY (role_slug) REFERENCES roles(slug) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  role_slug VARCHAR(64) NULL,
  email VARCHAR(191) NULL,
  username VARCHAR(191) NULL,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSON NOT NULL,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_username (username),
  KEY idx_users_branch_role (branch_id, role_slug),
  CONSTRAINT fk_users_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_users_role FOREIGN KEY (role_slug) REFERENCES roles(slug) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_history (
  id VARCHAR(191) PRIMARY KEY,
  user_id VARCHAR(191) NULL,
  branch_id VARCHAR(191) NULL,
  logged_in_at VARCHAR(32) NULL,
  method VARCHAR(100) NULL,
  status VARCHAR(32) NULL,
  payload JSON NOT NULL,
  KEY idx_login_history_user_time (user_id, logged_in_at),
  KEY idx_login_history_status_time (status, logged_in_at),
  KEY idx_login_history_branch_time (branch_id, logged_in_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  code VARCHAR(64) NULL,
  full_name VARCHAR(191) NULL,
  phone VARCHAR(64) NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_customers_scope_code (branch_id, book_type, code),
  KEY idx_customers_branch_book (branch_id, book_type),
  KEY idx_customers_name_phone (full_name, phone),
  CONSTRAINT fk_customers_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS loans (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  customer_id VARCHAR(191) NULL,
  loan_no VARCHAR(100) NULL,
  loan_type VARCHAR(32) NULL,
  status VARCHAR(32) NULL,
  principal_amount DECIMAL(16,2) NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  UNIQUE KEY uq_loans_scope_number (branch_id, book_type, loan_no),
  KEY idx_loans_branch_book_status (branch_id, book_type, status),
  KEY idx_loans_customer (customer_id),
  CONSTRAINT fk_loans_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_loans_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS co_applicants (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  customer_id VARCHAR(191) NULL,
  loan_id VARCHAR(191) NULL,
  full_name VARCHAR(191) NULL,
  payload JSON NOT NULL,
  KEY idx_co_applicants_branch_book (branch_id, book_type),
  KEY idx_co_applicants_customer (customer_id),
  KEY idx_co_applicants_loan (loan_id),
  CONSTRAINT fk_co_applicants_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  CONSTRAINT fk_co_applicants_loan FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vehicles (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  loan_id VARCHAR(191) NOT NULL,
  dealer_id VARCHAR(191) NULL,
  registration_no VARCHAR(64) NULL,
  vehicle_condition VARCHAR(8) NOT NULL DEFAULT 'NEW',
  proforma_invoice_no VARCHAR(191) NULL,
  ex_showroom_price DECIMAL(16,2) NULL,
  on_road_price DECIMAL(16,2) NULL,
  road_tax_reg_amount DECIMAL(16,2) NULL,
  down_payment DECIMAL(16,2) NULL,
  expected_delivery_date VARCHAR(32) NULL,
  previous_owner VARCHAR(191) NULL,
  rc_no VARCHAR(100) NULL,
  rc_date VARCHAR(32) NULL,
  mfg_year SMALLINT NULL,
  odometer_km INT NULL,
  market_valuation DECIMAL(16,2) NULL,
  ltv_pct DECIMAL(6,2) NULL,
  fc_expiry VARCHAR(32) NULL,
  permit_expiry VARCHAR(32) NULL,
  insurance_company VARCHAR(191) NULL,
  insurance_policy_no VARCHAR(100) NULL,
  insurance_start_date VARCHAR(32) NULL,
  insurance_expiry VARCHAR(32) NULL,
  insurance_collected DECIMAL(16,2) NOT NULL DEFAULT 0,
  insurance_paid DECIMAL(16,2) NOT NULL DEFAULT 0,
  hypothecation_status VARCHAR(32) NULL,
  noc_status VARCHAR(32) NULL,
  broker_payout DECIMAL(16,2) NULL,
  seller_payout DECIMAL(16,2) NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_vehicles_loan (loan_id),
  KEY idx_vehicles_branch_book (branch_id, book_type),
  KEY idx_vehicles_registration (registration_no),
  KEY idx_vehicles_dealer (dealer_id),
  KEY idx_vehicles_condition_scope (branch_id, book_type, vehicle_condition),
  CONSTRAINT fk_vehicles_loan FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS loan_schedules (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  loan_id VARCHAR(191) NOT NULL,
  installment_no INT NOT NULL,
  due_date VARCHAR(32) NULL,
  status VARCHAR(32) NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_schedule_installment (loan_id, installment_no),
  KEY idx_schedule_due_status (due_date, status),
  KEY idx_schedule_branch_book (branch_id, book_type),
  CONSTRAINT fk_schedule_loan FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fd_accounts (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  customer_id VARCHAR(191) NULL,
  fd_no VARCHAR(100) NULL,
  status VARCHAR(32) NULL,
  deposit_amount DECIMAL(16,2) NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  UNIQUE KEY uq_fd_scope_number (branch_id, book_type, fd_no),
  KEY idx_fd_branch_book_status (branch_id, book_type, status),
  CONSTRAINT fk_fd_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_fd_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS seizing_records (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  loan_id VARCHAR(191) NULL,
  memo_no VARCHAR(100) NULL,
  status VARCHAR(32) NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_seizing_scope_memo (branch_id, book_type, memo_no),
  KEY idx_seizing_branch_book_status (branch_id, book_type, status),
  CONSTRAINT fk_seizing_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_seizing_loan FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS receipts (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  loan_id VARCHAR(191) NULL,
  customer_id VARCHAR(191) NULL,
  receipt_no VARCHAR(100) NULL,
  client_uuid VARCHAR(191) NULL,
  receipt_date VARCHAR(32) NULL,
  amount_received DECIMAL(16,2) NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  UNIQUE KEY uq_receipts_scope_number (branch_id, book_type, receipt_no),
  UNIQUE KEY uq_receipts_scope_client_uuid (branch_id, book_type, client_uuid),
  KEY idx_receipts_loan_date (loan_id, receipt_date),
  KEY idx_receipts_branch_book_date (branch_id, book_type, receipt_date),
  CONSTRAINT fk_receipts_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_receipts_loan FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE SET NULL,
  CONSTRAINT fk_receipts_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ledger_groups (
  id VARCHAR(191) PRIMARY KEY,
  name VARCHAR(191) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS accounts (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NOT NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  code VARCHAR(64) NULL,
  name VARCHAR(191) NOT NULL,
  ledger_group_id VARCHAR(191) NOT NULL,
  balance DECIMAL(16,2) NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  UNIQUE KEY uq_accounts_scope_code (branch_id, book_type, code),
  UNIQUE KEY uq_accounts_scope_name (branch_id, book_type, name),
  KEY idx_accounts_scope_group (branch_id, book_type, ledger_group_id),
  CONSTRAINT fk_accounts_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE,
  CONSTRAINT fk_accounts_group FOREIGN KEY (ledger_group_id) REFERENCES ledger_groups(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vouchers (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  voucher_no VARCHAR(100) NULL,
  debit_account_id VARCHAR(191) NULL,
  credit_account_id VARCHAR(191) NULL,
  amount DECIMAL(16,2) NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  UNIQUE KEY uq_vouchers_scope_number (branch_id, book_type, voucher_no),
  KEY idx_vouchers_branch_book (branch_id, book_type),
  CONSTRAINT fk_vouchers_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_vouchers_debit_account FOREIGN KEY (debit_account_id) REFERENCES accounts(id) ON DELETE SET NULL,
  CONSTRAINT fk_vouchers_credit_account FOREIGN KEY (credit_account_id) REFERENCES accounts(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS attendance (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  payload JSON NOT NULL,
  KEY idx_attendance_branch_book (branch_id, book_type)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS salary_slips (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  payload JSON NOT NULL,
  KEY idx_salary_slips_branch_book (branch_id, book_type)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS app_releases (
  id VARCHAR(191) PRIMARY KEY,
  version_name VARCHAR(64) NULL,
  build_number INT NULL,
  status VARCHAR(32) NULL,
  payload JSON NOT NULL,
  KEY idx_app_releases_status_build (status, build_number)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  module_key VARCHAR(100) NULL,
  action VARCHAR(64) NULL,
  entity VARCHAR(191) NULL,
  created_at VARCHAR(32) NULL,
  payload JSON NOT NULL,
  KEY idx_audit_module_time (module_key, created_at),
  KEY idx_audit_branch_book_time (branch_id, book_type, created_at),
  KEY idx_audit_entity (entity)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sync_queue (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'accounted',
  client_uuid VARCHAR(191) NULL,
  event_type VARCHAR(100) NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_sync_scope_client_uuid (branch_id, book_type, client_uuid),
  KEY idx_sync_queue_scope_event (branch_id, book_type, event_type)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS app_data (
  collection_name VARCHAR(100) NOT NULL,
  record_id VARCHAR(191) NOT NULL,
  branch_id VARCHAR(191) NULL,
  book_type VARCHAR(16) NOT NULL DEFAULT 'shared',
  payload JSON NOT NULL,
  PRIMARY KEY (collection_name, record_id),
  KEY idx_app_data_collection (collection_name),
  KEY idx_app_data_scope (branch_id, book_type, collection_name, record_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS loan_import_batches (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NOT NULL,
  book_type VARCHAR(16) NOT NULL,
  idempotency_key VARCHAR(191) NOT NULL,
  created_by VARCHAR(191) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  payload JSON NOT NULL,
  UNIQUE KEY uq_loan_import_scope_key (branch_id, book_type, idempotency_key),
  KEY idx_loan_import_scope_created (branch_id, book_type, created_at),
  CONSTRAINT fk_loan_import_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
) ENGINE=InnoDB;
