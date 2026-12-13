ALTER TABLE `quotations`
  ADD COLUMN `include_discount` TINYINT(1) NOT NULL DEFAULT 1 AFTER `discount_ngn`,
  ADD COLUMN `include_tax` TINYINT(1) NOT NULL DEFAULT 1 AFTER `tax_percent`;

UPDATE `quotations`
SET `include_discount` = (`discount_ngn` > 0),
    `include_tax` = (`tax_percent` > 0);

ALTER TABLE `invoices`
  ADD COLUMN `include_discount` TINYINT(1) NOT NULL DEFAULT 1 AFTER `discount_ngn`,
  ADD COLUMN `include_tax` TINYINT(1) NOT NULL DEFAULT 1 AFTER `tax_percent`;

UPDATE `invoices`
SET `include_discount` = (`discount_ngn` > 0),
    `include_tax` = (`tax_percent` > 0);
