ALTER TABLE catalog_items
  ADD COLUMN price_tbd TINYINT(1) NOT NULL DEFAULT 0 AFTER price_ngn,
  ADD COLUMN image_paths_json LONGTEXT NULL AFTER image_path;

UPDATE catalog_items
SET price_tbd = 1, price_ngn = 0
WHERE LOWER(category) IN ('mountings', 'mounting', 'combiner', 'combiners')
   OR LOWER(name) LIKE '%mounting%'
   OR LOWER(name) LIKE '%combiner%'
   OR LOWER(name) LIKE '%installation%'
   OR LOWER(name) LIKE '%commissioning%'
   OR LOWER(name) LIKE '%maintenance%';

UPDATE catalog_items
SET price_ngn = 1400000, price_tbd = 0
WHERE sku = 'INV-10K-HYB';

UPDATE catalog_items
SET stock_qty = 20
WHERE sku = 'INV-10K-HYB';

UPDATE catalog_items
SET price_ngn = 130000, price_tbd = 0
WHERE sku = 'PV-500M';

UPDATE catalog_items
SET price_ngn = 4650000, price_tbd = 0
WHERE LOWER(name) LIKE '%32kwh%'
   OR LOWER(sku) LIKE '%32kwh%';
