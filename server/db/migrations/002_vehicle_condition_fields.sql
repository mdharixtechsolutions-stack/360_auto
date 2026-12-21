USE auto360_erp;

DROP PROCEDURE IF EXISTS add_vehicle_column_if_missing;
DROP PROCEDURE IF EXISTS add_vehicle_index_if_missing;

DELIMITER //
CREATE PROCEDURE add_vehicle_column_if_missing(
  IN target_column VARCHAR(64),
  IN column_definition VARCHAR(255)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'vehicles'
      AND COLUMN_NAME = target_column
  ) THEN
    SET @vehicle_ddl = CONCAT(
      'ALTER TABLE `vehicles` ADD COLUMN `', target_column, '` ', column_definition
    );
    PREPARE vehicle_statement FROM @vehicle_ddl;
    EXECUTE vehicle_statement;
    DEALLOCATE PREPARE vehicle_statement;
  END IF;
END//

CREATE PROCEDURE add_vehicle_index_if_missing(
  IN target_index VARCHAR(64),
  IN index_definition VARCHAR(255)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'vehicles'
      AND INDEX_NAME = target_index
  ) THEN
    SET @vehicle_ddl = CONCAT(
      'ALTER TABLE `vehicles` ADD INDEX `', target_index, '` (', index_definition, ')'
    );
    PREPARE vehicle_statement FROM @vehicle_ddl;
    EXECUTE vehicle_statement;
    DEALLOCATE PREPARE vehicle_statement;
  END IF;
END//
DELIMITER ;

CALL add_vehicle_column_if_missing('vehicle_condition', "VARCHAR(8) NOT NULL DEFAULT 'NEW'");
CALL add_vehicle_column_if_missing('dealer_id', 'VARCHAR(191) NULL');
CALL add_vehicle_column_if_missing('proforma_invoice_no', 'VARCHAR(191) NULL');
CALL add_vehicle_column_if_missing('ex_showroom_price', 'DECIMAL(16,2) NULL');
CALL add_vehicle_column_if_missing('on_road_price', 'DECIMAL(16,2) NULL');
CALL add_vehicle_column_if_missing('road_tax_reg_amount', 'DECIMAL(16,2) NULL');
CALL add_vehicle_column_if_missing('down_payment', 'DECIMAL(16,2) NULL');
CALL add_vehicle_column_if_missing('expected_delivery_date', 'VARCHAR(32) NULL');
CALL add_vehicle_column_if_missing('previous_owner', 'VARCHAR(191) NULL');
CALL add_vehicle_column_if_missing('rc_no', 'VARCHAR(100) NULL');
CALL add_vehicle_column_if_missing('rc_date', 'VARCHAR(32) NULL');
CALL add_vehicle_column_if_missing('mfg_year', 'SMALLINT NULL');
CALL add_vehicle_column_if_missing('odometer_km', 'INT NULL');
CALL add_vehicle_column_if_missing('market_valuation', 'DECIMAL(16,2) NULL');
CALL add_vehicle_column_if_missing('ltv_pct', 'DECIMAL(6,2) NULL');
CALL add_vehicle_column_if_missing('fc_expiry', 'VARCHAR(32) NULL');
CALL add_vehicle_column_if_missing('permit_expiry', 'VARCHAR(32) NULL');
CALL add_vehicle_column_if_missing('insurance_company', 'VARCHAR(191) NULL');
CALL add_vehicle_column_if_missing('insurance_policy_no', 'VARCHAR(100) NULL');
CALL add_vehicle_column_if_missing('insurance_start_date', 'VARCHAR(32) NULL');
CALL add_vehicle_column_if_missing('insurance_expiry', 'VARCHAR(32) NULL');
CALL add_vehicle_column_if_missing('insurance_collected', 'DECIMAL(16,2) NOT NULL DEFAULT 0');
CALL add_vehicle_column_if_missing('insurance_paid', 'DECIMAL(16,2) NOT NULL DEFAULT 0');
CALL add_vehicle_column_if_missing('hypothecation_status', 'VARCHAR(32) NULL');
CALL add_vehicle_column_if_missing('noc_status', 'VARCHAR(32) NULL');
CALL add_vehicle_column_if_missing('broker_payout', 'DECIMAL(16,2) NULL');
CALL add_vehicle_column_if_missing('seller_payout', 'DECIMAL(16,2) NULL');
CALL add_vehicle_index_if_missing(
  'idx_vehicles_condition_scope',
  'branch_id, book_type, vehicle_condition'
);
CALL add_vehicle_index_if_missing('idx_vehicles_dealer', 'dealer_id');

DROP PROCEDURE add_vehicle_column_if_missing;
DROP PROCEDURE add_vehicle_index_if_missing;
