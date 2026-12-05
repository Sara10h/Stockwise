
USE stockwise_db;

ALTER TABLE suppliers
ADD COLUMN code VARCHAR(50) NULL;

UPDATE suppliers
SET code = CONCAT('SUP-', id)
WHERE code IS NULL;

ALTER TABLE suppliers
MODIFY code VARCHAR(50) NOT NULL;

ALTER TABLE suppliers
ADD UNIQUE KEY uq_suppliers_code (code);
