ALTER TABLE quotations
  ADD COLUMN archived_at DATETIME NULL,
  ADD KEY idx_quotes_archive_created (archived_at, created_at);

ALTER TABLE invoices
  ADD COLUMN approval_status ENUM('Pending MD', 'Approved', 'Rejected') NOT NULL DEFAULT 'Approved',
  ADD COLUMN approved_by VARCHAR(120) NULL,
  ADD COLUMN approved_at DATETIME NULL,
  ADD COLUMN archived_at DATETIME NULL,
  ADD KEY idx_invoices_archive_created (archived_at, created_at);

CREATE TABLE IF NOT EXISTS newsletter_messages (
  id VARCHAR(36) NOT NULL,
  subject VARCHAR(180) NOT NULL,
  message MEDIUMTEXT NOT NULL,
  recipient_count INT UNSIGNED NOT NULL DEFAULT 0,
  sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_newsletter_archive_subject_date (subject, sent_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
