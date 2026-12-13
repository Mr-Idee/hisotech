ALTER TABLE `quotations`
  ADD COLUMN `include_installation` TINYINT(1) NOT NULL DEFAULT 1 AFTER `include_tax`,
  ADD COLUMN `deficit_ngn` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `include_installation`;

ALTER TABLE `invoices`
  ADD COLUMN `include_installation` TINYINT(1) NOT NULL DEFAULT 1 AFTER `include_tax`,
  ADD COLUMN `deficit_ngn` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `include_installation`;
