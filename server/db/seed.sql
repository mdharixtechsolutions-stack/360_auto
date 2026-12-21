-- Non-secret master data. On first backend startup, the application bootstraps
-- the remaining domain collections transactionally (or migrates legacy v7 data).
USE auto360_erp;

INSERT INTO branches (id, code, name, status, payload)
VALUES ('BR-1', 'HO', 'Head Office', 'active',
  JSON_OBJECT('id', 'BR-1', 'code', 'HO', 'name', 'Head Office', 'status', 'active'))
ON DUPLICATE KEY UPDATE code = VALUES(code), name = VALUES(name), status = VALUES(status), payload = VALUES(payload);

INSERT INTO roles (id, slug, name, payload)
VALUES
  ('ROLE-SUPERADMIN', 'superadmin', 'Superadmin', JSON_OBJECT('id', 'ROLE-SUPERADMIN', 'slug', 'superadmin', 'name', 'Superadmin')),
  ('ROLE-ADMIN', 'admin', 'Administrator', JSON_OBJECT('id', 'ROLE-ADMIN', 'slug', 'admin', 'name', 'Administrator')),
  ('ROLE-MANAGER', 'manager', 'Branch Manager', JSON_OBJECT('id', 'ROLE-MANAGER', 'slug', 'manager', 'name', 'Branch Manager')),
  ('ROLE-CASHIER', 'cashier', 'Cashier', JSON_OBJECT('id', 'ROLE-CASHIER', 'slug', 'cashier', 'name', 'Cashier')),
  ('ROLE-COLLECTION', 'collection_staff', 'Collection Staff', JSON_OBJECT('id', 'ROLE-COLLECTION', 'slug', 'collection_staff', 'name', 'Collection Staff')),
  ('ROLE-OFFICE', 'office_staff', 'Office Staff', JSON_OBJECT('id', 'ROLE-OFFICE', 'slug', 'office_staff', 'name', 'Office Staff'))
ON DUPLICATE KEY UPDATE name = VALUES(name), payload = VALUES(payload);

INSERT INTO ledger_groups (id, name)
VALUES
  ('LG-asset', 'Asset'),
  ('LG-liability', 'Liability'),
  ('LG-capital', 'Capital'),
  ('LG-income', 'Income'),
  ('LG-expense', 'Expense')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO accounts (id, branch_id, book_type, code, name, ledger_group_id, balance, payload)
VALUES
  ('LD-101', 'BR-1', 'accounted', '1001', 'Cash-in-Hand (HO)', 'LG-asset', 0,
    JSON_OBJECT('id', 'LD-101', 'branchId', 'BR-1', 'bookType', 'accounted', 'code', '1001', 'name', 'Cash-in-Hand (HO)', 'group', 'Asset', 'subGroup', 'Cash', 'balance', 0)),
  ('LD-102', 'BR-1', 'accounted', '1010', 'HDFC Bank Current A/c', 'LG-asset', 0,
    JSON_OBJECT('id', 'LD-102', 'branchId', 'BR-1', 'bookType', 'accounted', 'code', '1010', 'name', 'HDFC Bank Current A/c', 'group', 'Asset', 'subGroup', 'Bank', 'balance', 0)),
  ('LD-301', 'BR-1', 'accounted', '4001', 'Interest Income', 'LG-income', 0,
    JSON_OBJECT('id', 'LD-301', 'branchId', 'BR-1', 'bookType', 'accounted', 'code', '4001', 'name', 'Interest Income', 'group', 'Income', 'subGroup', 'Revenue', 'balance', 0)),
  ('LD-401', 'BR-1', 'accounted', '5001', 'Staff Salaries & Incentives', 'LG-expense', 0,
    JSON_OBJECT('id', 'LD-401', 'branchId', 'BR-1', 'bookType', 'accounted', 'code', '5001', 'name', 'Staff Salaries & Incentives', 'group', 'Expense', 'subGroup', 'Operating', 'balance', 0))
ON DUPLICATE KEY UPDATE branch_id = VALUES(branch_id), book_type = VALUES(book_type), code = VALUES(code), name = VALUES(name), ledger_group_id = VALUES(ledger_group_id), balance = VALUES(balance), payload = VALUES(payload);
