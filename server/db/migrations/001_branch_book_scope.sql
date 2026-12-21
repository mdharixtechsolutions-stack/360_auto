USE auto360_erp;

DROP PROCEDURE IF EXISTS add_scope_column_if_missing;
DROP PROCEDURE IF EXISTS replace_scope_index;

DELIMITER //
CREATE PROCEDURE add_scope_column_if_missing(
  IN target_table VARCHAR(64),
  IN target_column VARCHAR(64),
  IN column_definition VARCHAR(255)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = target_table
      AND COLUMN_NAME = target_column
  ) THEN
    SET @scope_ddl = CONCAT(
      'ALTER TABLE `', target_table, '` ADD COLUMN `', target_column, '` ', column_definition
    );
    PREPARE scope_statement FROM @scope_ddl;
    EXECUTE scope_statement;
    DEALLOCATE PREPARE scope_statement;
  END IF;
END//

CREATE PROCEDURE replace_scope_index(
  IN target_table VARCHAR(64),
  IN old_index VARCHAR(64),
  IN new_index VARCHAR(64),
  IN index_definition VARCHAR(255),
  IN unique_index BOOLEAN
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = target_table
      AND INDEX_NAME = old_index
  ) AND old_index <> new_index THEN
    SET @scope_ddl = CONCAT('ALTER TABLE `', target_table, '` DROP INDEX `', old_index, '`');
    PREPARE scope_statement FROM @scope_ddl;
    EXECUTE scope_statement;
    DEALLOCATE PREPARE scope_statement;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = target_table
      AND INDEX_NAME = new_index
  ) THEN
    SET @scope_ddl = CONCAT(
      'ALTER TABLE `', target_table, '` ADD ',
      IF(unique_index, 'UNIQUE ', ''),
      'INDEX `', new_index, '` (', index_definition, ')'
    );
    PREPARE scope_statement FROM @scope_ddl;
    EXECUTE scope_statement;
    DEALLOCATE PREPARE scope_statement;
  END IF;
END//
DELIMITER ;

CALL add_scope_column_if_missing('customers', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('co_applicants', 'branch_id', 'VARCHAR(191) NULL');
CALL add_scope_column_if_missing('co_applicants', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('vehicles', 'branch_id', 'VARCHAR(191) NULL');
CALL add_scope_column_if_missing('vehicles', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('loans', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('loan_schedules', 'branch_id', 'VARCHAR(191) NULL');
CALL add_scope_column_if_missing('loan_schedules', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('fd_accounts', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('seizing_records', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('receipts', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('accounts', 'branch_id', 'VARCHAR(191) NULL');
CALL add_scope_column_if_missing('accounts', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('vouchers', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('attendance', 'branch_id', 'VARCHAR(191) NULL');
CALL add_scope_column_if_missing('attendance', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('salary_slips', 'branch_id', 'VARCHAR(191) NULL');
CALL add_scope_column_if_missing('salary_slips', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('audit_logs', 'branch_id', 'VARCHAR(191) NULL');
CALL add_scope_column_if_missing('audit_logs', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('sync_queue', 'branch_id', 'VARCHAR(191) NULL');
CALL add_scope_column_if_missing('sync_queue', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'accounted'");
CALL add_scope_column_if_missing('login_history', 'branch_id', 'VARCHAR(191) NULL');
CALL add_scope_column_if_missing('app_data', 'branch_id', 'VARCHAR(191) NULL');
CALL add_scope_column_if_missing('app_data', 'book_type', "VARCHAR(16) NOT NULL DEFAULT 'shared'");

SET @default_branch_id = (SELECT id FROM branches ORDER BY id LIMIT 1);
UPDATE accounts SET branch_id = @default_branch_id WHERE branch_id IS NULL;
ALTER TABLE accounts MODIFY branch_id VARCHAR(191) NOT NULL;

CALL replace_scope_index('customers', 'uq_customers_code', 'uq_customers_scope_code', 'branch_id, book_type, code', TRUE);
CALL replace_scope_index('loans', 'uq_loans_number', 'uq_loans_scope_number', 'branch_id, book_type, loan_no', TRUE);
CALL replace_scope_index('fd_accounts', 'uq_fd_number', 'uq_fd_scope_number', 'branch_id, book_type, fd_no', TRUE);
CALL replace_scope_index('seizing_records', 'uq_seizing_memo', 'uq_seizing_scope_memo', 'branch_id, book_type, memo_no', TRUE);
CALL replace_scope_index('receipts', 'uq_receipts_number', 'uq_receipts_scope_number', 'branch_id, book_type, receipt_no', TRUE);
CALL replace_scope_index('receipts', 'uq_receipts_client_uuid', 'uq_receipts_scope_client_uuid', 'branch_id, book_type, client_uuid', TRUE);
CALL replace_scope_index('accounts', 'uq_accounts_code', 'uq_accounts_scope_code', 'branch_id, book_type, code', TRUE);
CALL replace_scope_index('accounts', 'uq_accounts_name', 'uq_accounts_scope_name', 'branch_id, book_type, name', TRUE);
CALL replace_scope_index('vouchers', 'uq_vouchers_number', 'uq_vouchers_scope_number', 'branch_id, book_type, voucher_no', TRUE);
CALL replace_scope_index('sync_queue', 'uq_sync_client_uuid', 'uq_sync_scope_client_uuid', 'branch_id, book_type, client_uuid', TRUE);
CALL replace_scope_index('app_data', 'idx_app_data_scope', 'idx_app_data_scope', 'branch_id, book_type, collection_name, record_id', FALSE);
CALL replace_scope_index('accounts', 'idx_accounts_group', 'idx_accounts_scope_group', 'branch_id, book_type, ledger_group_id', FALSE);
CALL replace_scope_index('login_history', 'idx_login_history_branch_time', 'idx_login_history_branch_time', 'branch_id, logged_in_at', FALSE);
CALL replace_scope_index('customers', 'idx_customers_branch_book', 'idx_customers_branch_book', 'branch_id, book_type', FALSE);
CALL replace_scope_index('co_applicants', 'idx_co_applicants_branch_book', 'idx_co_applicants_branch_book', 'branch_id, book_type', FALSE);
CALL replace_scope_index('vehicles', 'idx_vehicles_branch_book', 'idx_vehicles_branch_book', 'branch_id, book_type', FALSE);
CALL replace_scope_index('loans', 'idx_loans_branch_book_status', 'idx_loans_branch_book_status', 'branch_id, book_type, status', FALSE);
CALL replace_scope_index('loan_schedules', 'idx_schedule_branch_book', 'idx_schedule_branch_book', 'branch_id, book_type', FALSE);
CALL replace_scope_index('fd_accounts', 'idx_fd_branch_book_status', 'idx_fd_branch_book_status', 'branch_id, book_type, status', FALSE);
CALL replace_scope_index('seizing_records', 'idx_seizing_branch_book_status', 'idx_seizing_branch_book_status', 'branch_id, book_type, status', FALSE);
CALL replace_scope_index('receipts', 'idx_receipts_branch_book_date', 'idx_receipts_branch_book_date', 'branch_id, book_type, receipt_date', FALSE);
CALL replace_scope_index('vouchers', 'idx_vouchers_branch_book', 'idx_vouchers_branch_book', 'branch_id, book_type', FALSE);
CALL replace_scope_index('attendance', 'idx_attendance_branch_book', 'idx_attendance_branch_book', 'branch_id, book_type', FALSE);
CALL replace_scope_index('salary_slips', 'idx_salary_slips_branch_book', 'idx_salary_slips_branch_book', 'branch_id, book_type', FALSE);
CALL replace_scope_index('audit_logs', 'idx_audit_branch_book_time', 'idx_audit_branch_book_time', 'branch_id, book_type, created_at', FALSE);
CALL replace_scope_index('sync_queue', 'idx_sync_queue_scope_event', 'idx_sync_queue_scope_event', 'branch_id, book_type, event_type', FALSE);

DROP PROCEDURE add_scope_column_if_missing;
DROP PROCEDURE replace_scope_index;
