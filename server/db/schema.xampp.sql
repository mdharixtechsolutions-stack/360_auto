CREATE DATABASE IF NOT EXISTS auto360_erp
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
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
  logged_in_at VARCHAR(32) NULL,
  method VARCHAR(100) NULL,
  status VARCHAR(32) NULL,
  payload JSON NOT NULL,
  KEY idx_login_history_user_time (user_id, logged_in_at),
  KEY idx_login_history_status_time (status, logged_in_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  code VARCHAR(64) NULL,
  full_name VARCHAR(191) NULL,
  phone VARCHAR(64) NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_customers_code (code),
  KEY idx_customers_branch (branch_id),
  KEY idx_customers_name_phone (full_name, phone),
  CONSTRAINT fk_customers_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS loans (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  customer_id VARCHAR(191) NULL,
  loan_no VARCHAR(100) NULL,
  loan_type VARCHAR(32) NULL,
  status VARCHAR(32) NULL,
  principal_amount DECIMAL(16,2) NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  UNIQUE KEY uq_loans_number (loan_no),
  KEY idx_loans_branch_status (branch_id, status),
  KEY idx_loans_customer (customer_id),
  CONSTRAINT fk_loans_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_loans_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS co_applicants (
  id VARCHAR(191) PRIMARY KEY,
  customer_id VARCHAR(191) NULL,
  loan_id VARCHAR(191) NULL,
  full_name VARCHAR(191) NULL,
  payload JSON NOT NULL,
  KEY idx_co_applicants_customer (customer_id),
  KEY idx_co_applicants_loan (loan_id),
  CONSTRAINT fk_co_applicants_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  CONSTRAINT fk_co_applicants_loan FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vehicles (
  id VARCHAR(191) PRIMARY KEY,
  loan_id VARCHAR(191) NOT NULL,
  registration_no VARCHAR(64) NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_vehicles_loan (loan_id),
  KEY idx_vehicles_registration (registration_no),
  CONSTRAINT fk_vehicles_loan FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS loan_schedules (
  id VARCHAR(191) PRIMARY KEY,
  loan_id VARCHAR(191) NOT NULL,
  installment_no INT NOT NULL,
  due_date VARCHAR(32) NULL,
  status VARCHAR(32) NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_schedule_installment (loan_id, installment_no),
  KEY idx_schedule_due_status (due_date, status),
  CONSTRAINT fk_schedule_loan FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fd_accounts (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  customer_id VARCHAR(191) NULL,
  fd_no VARCHAR(100) NULL,
  status VARCHAR(32) NULL,
  deposit_amount DECIMAL(16,2) NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  UNIQUE KEY uq_fd_number (fd_no),
  KEY idx_fd_branch_status (branch_id, status),
  CONSTRAINT fk_fd_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_fd_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS seizing_records (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  loan_id VARCHAR(191) NULL,
  memo_no VARCHAR(100) NULL,
  status VARCHAR(32) NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_seizing_memo (memo_no),
  KEY idx_seizing_branch_status (branch_id, status),
  CONSTRAINT fk_seizing_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_seizing_loan FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS receipts (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  loan_id VARCHAR(191) NULL,
  customer_id VARCHAR(191) NULL,
  receipt_no VARCHAR(100) NULL,
  client_uuid VARCHAR(191) NULL,
  receipt_date VARCHAR(32) NULL,
  amount_received DECIMAL(16,2) NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  UNIQUE KEY uq_receipts_number (receipt_no),
  UNIQUE KEY uq_receipts_client_uuid (client_uuid),
  KEY idx_receipts_loan_date (loan_id, receipt_date),
  KEY idx_receipts_branch_date (branch_id, receipt_date),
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
  code VARCHAR(64) NULL,
  name VARCHAR(191) NOT NULL,
  ledger_group_id VARCHAR(191) NOT NULL,
  balance DECIMAL(16,2) NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  UNIQUE KEY uq_accounts_code (code),
  UNIQUE KEY uq_accounts_name (name),
  KEY idx_accounts_group (ledger_group_id),
  CONSTRAINT fk_accounts_group FOREIGN KEY (ledger_group_id) REFERENCES ledger_groups(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vouchers (
  id VARCHAR(191) PRIMARY KEY,
  branch_id VARCHAR(191) NULL,
  voucher_no VARCHAR(100) NULL,
  debit_account_id VARCHAR(191) NULL,
  credit_account_id VARCHAR(191) NULL,
  amount DECIMAL(16,2) NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  UNIQUE KEY uq_vouchers_number (voucher_no),
  KEY idx_vouchers_branch (branch_id),
  CONSTRAINT fk_vouchers_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_vouchers_debit_account FOREIGN KEY (debit_account_id) REFERENCES accounts(id) ON DELETE SET NULL,
  CONSTRAINT fk_vouchers_credit_account FOREIGN KEY (credit_account_id) REFERENCES accounts(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS attendance (
  id VARCHAR(191) PRIMARY KEY,
  payload JSON NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS salary_slips (
  id VARCHAR(191) PRIMARY KEY,
  payload JSON NOT NULL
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
  module_key VARCHAR(100) NULL,
  action VARCHAR(64) NULL,
  entity VARCHAR(191) NULL,
  created_at VARCHAR(32) NULL,
  payload JSON NOT NULL,
  KEY idx_audit_module_time (module_key, created_at),
  KEY idx_audit_entity (entity)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sync_queue (
  id VARCHAR(191) PRIMARY KEY,
  client_uuid VARCHAR(191) NULL,
  event_type VARCHAR(100) NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_sync_client_uuid (client_uuid),
  KEY idx_sync_queue_event_type (event_type)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS app_data (
  collection_name VARCHAR(100) NOT NULL,
  record_id VARCHAR(191) NOT NULL,
  payload JSON NOT NULL,
  PRIMARY KEY (collection_name, record_id),
  KEY idx_app_data_collection (collection_name)
) ENGINE=InnoDB;

