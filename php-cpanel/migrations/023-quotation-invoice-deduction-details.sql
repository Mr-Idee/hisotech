ALTER TABLE `quotations`
  ADD COLUMN `include_deduction` TINYINT(1) NOT NULL DEFAULT 0 AFTER `deficit_ngn`,
  ADD COLUMN `deduction_reason` VARCHAR(500) NOT NULL DEFAULT '' AFTER `include_deduction`;

ALTER TABLE `invoices`
  ADD COLUMN `include_deduction` TINYINT(1) NOT NULL DEFAULT 0 AFTER `deficit_ngn`,
  ADD COLUMN `deduction_reason` VARCHAR(500) NOT NULL DEFAULT '' AFTER `include_deduction`;
