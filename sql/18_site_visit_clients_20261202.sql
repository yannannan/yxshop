-- 在已执行10号、11号SQL的应用MySQL库执行。可重复执行，不修改既有访问事件或业务配置。
-- 扩展明细与原事件使用相同站点和事件编号，仅对升级后新访问记录客户端信息。
CREATE TABLE IF NOT EXISTS site_analysis_visit_clients (
 site_id VARCHAR(36) NOT NULL, event_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 client_ip VARCHAR(45) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
 device_type VARCHAR(20) NOT NULL DEFAULT 'unknown', browser_name VARCHAR(40) NOT NULL DEFAULT 'Unknown',
 browser_version VARCHAR(40) NOT NULL DEFAULT '',
 PRIMARY KEY(site_id,event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
