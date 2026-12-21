USE auto360_erp;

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
