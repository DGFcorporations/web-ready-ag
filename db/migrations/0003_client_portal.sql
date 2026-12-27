-- WebReady-AG Client-Facing Visibility Portal Migration (0003)
-- Adds tenant-isolated client domains, persisted 200-point audit snapshots,
-- and interactive remediation checklist tracking.

CREATE TABLE IF NOT EXISTS `client_domains` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `domain` varchar(255) NOT NULL,
  `display_name` varchar(255) NOT NULL,
  `brand_accent` varchar(32) NOT NULL DEFAULT '#C8A45C',
  `share_token_hash` varchar(64),
  `share_enabled` boolean NOT NULL DEFAULT false,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  `updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `client_domains_id` PRIMARY KEY (`id`),
  INDEX `idx_client_domains_user_id` (`user_id`),
  INDEX `idx_client_domains_share_hash` (`share_token_hash`)
);

CREATE TABLE IF NOT EXISTS `client_audit_snapshots` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `client_domain_id` bigint unsigned NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `target_url` varchar(500) NOT NULL,
  `overall_score` int NOT NULL,
  `grade` varchar(4) NOT NULL,
  `parity_score` int NOT NULL,
  `mobile_score` int NOT NULL,
  `seo_score` int NOT NULL,
  `aeo_score` int NOT NULL,
  `geo_score` int NOT NULL,
  `aio_score` int NOT NULL,
  `pass_count` int NOT NULL DEFAULT 0,
  `warn_count` int NOT NULL DEFAULT 0,
  `fail_count` int NOT NULL DEFAULT 0,
  `missing_count` int NOT NULL DEFAULT 0,
  `graph_sha256` varchar(64) NOT NULL,
  `report_html` mediumtext NOT NULL,
  `per_site_sql` mediumtext NOT NULL,
  `summary_json` json NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `client_audit_snapshots_id` PRIMARY KEY (`id`),
  INDEX `idx_client_snapshots_domain_created` (`client_domain_id`, `created_at`),
  INDEX `idx_client_snapshots_user_id` (`user_id`)
);

CREATE TABLE IF NOT EXISTS `client_remediation_items` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `client_domain_id` bigint unsigned NOT NULL,
  `snapshot_id` bigint unsigned NOT NULL,
  `checkpoint_id` varchar(120) NOT NULL,
  `layer_id` int NOT NULL,
  `engine` varchar(16) NOT NULL,
  `priority` varchar(16) NOT NULL DEFAULT 'medium',
  `status` enum('open','in_progress','verified','wont_fix') NOT NULL DEFAULT 'open',
  `title` varchar(255) NOT NULL,
  `remediation` text NOT NULL,
  `artifact_target` varchar(80) NOT NULL DEFAULT 'site',
  `updated_by` bigint unsigned,
  `updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `client_remediation_items_id` PRIMARY KEY (`id`),
  INDEX `idx_client_remediation_domain` (`client_domain_id`, `status`),
  INDEX `idx_client_remediation_snapshot` (`snapshot_id`)
);
