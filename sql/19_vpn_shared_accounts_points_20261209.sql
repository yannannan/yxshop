-- Execute ONLY in the existing yxshop database, after the mall 07 points migration.
-- Additive integration migration. Re-running does not reset balances or existing plans.
SET NAMES utf8mb4;
SELECT id,phone,email,status,permission_type FROM users LIMIT 0;
SELECT user_id,balance FROM points_wallets LIMIT 0;
SELECT id,product_type,points_amount,price FROM products LIMIT 0;
SELECT id,user_id,product_id,points_amount FROM orders LIMIT 0;
SELECT id,product_id,amount,image_url FROM payment_qrs LIMIT 0;
SELECT id,menu_code FROM sys_menu LIMIT 0;
SELECT operation_id,user_id,kind,delta,balance_after FROM points_ledger LIMIT 0;
CREATE TABLE IF NOT EXISTS vpn_user_profiles (
 user_id BIGINT NOT NULL PRIMARY KEY,
 referral_code VARCHAR(24) NOT NULL UNIQUE,
 referred_by BIGINT NULL,
 trial_claimed TINYINT(1) NOT NULL DEFAULT 0,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX idx_vpn_referrer(referred_by),
 CONSTRAINT fk_vpn_profile_user FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS vpn_sessions (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_session_user(user_id), INDEX idx_session_expiry(expires_at),
  CONSTRAINT fk_vpn_session_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS vpn_plans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  price_cents BIGINT UNSIGNED NOT NULL,
  points_price INT UNSIGNED NOT NULL DEFAULT 0,
  duration_days INT UNSIGNED NOT NULL,
  traffic_bytes BIGINT UNSIGNED NOT NULL,
  device_limit INT UNSIGNED NOT NULL DEFAULT 2,
  can_carry TINYINT(1) NOT NULL DEFAULT 0,
  is_trial TINYINT(1) NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  description VARCHAR(500) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS vpn_orders (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  plan_id BIGINT UNSIGNED NOT NULL,
  amount_cents BIGINT UNSIGNED NOT NULL,
  status ENUM('pending','paid','rejected','cancelled') NOT NULL DEFAULT 'pending',
  payment_method VARCHAR(32) NOT NULL DEFAULT 'manual',
  points_spent INT UNSIGNED NOT NULL DEFAULT 0,
  receipt_reference VARCHAR(100) NOT NULL DEFAULT '',
  paid_at DATETIME(3) NULL,
  reviewed_by BIGINT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_orders_user(user_id,created_at), INDEX idx_orders_status(status,created_at),
  CONSTRAINT fk_vpn_order_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_vpn_order_plan FOREIGN KEY (plan_id) REFERENCES vpn_plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS vpn_subscriptions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  plan_id BIGINT UNSIGNED NOT NULL,
  order_id CHAR(36) NULL UNIQUE,
  status ENUM('queued','active','expired') NOT NULL DEFAULT 'queued',
  duration_days INT UNSIGNED NOT NULL,
  base_bytes BIGINT UNSIGNED NOT NULL,
  inherited_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  used_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  can_carry TINYINT(1) NOT NULL DEFAULT 0,
  starts_at DATETIME(3) NULL,
  expires_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_sub_user_status(user_id,status,id),
  CONSTRAINT fk_vpn_sub_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_vpn_sub_plan FOREIGN KEY (plan_id) REFERENCES vpn_plans(id),
  CONSTRAINT fk_vpn_sub_order FOREIGN KEY (order_id) REFERENCES vpn_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS vpn_subscription_tokens (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revoked_at DATETIME(3) NULL,
  CONSTRAINT fk_vpn_token_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS vpn_nodes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  country VARCHAR(80) NOT NULL,
  server VARCHAR(255) NOT NULL,
  port SMALLINT UNSIGNED NOT NULL,
  protocol ENUM('http','socks5') NOT NULL,
  upstream_username VARCHAR(255) NULL,
  upstream_password VARCHAR(255) NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS vpn_usage_events (
  event_id VARCHAR(120) NOT NULL PRIMARY KEY,
  subscription_id BIGINT UNSIGNED NOT NULL,
  node_id BIGINT UNSIGNED NULL,
  delta_bytes BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_usage_subscription(subscription_id),
  CONSTRAINT fk_vpn_usage_sub FOREIGN KEY (subscription_id) REFERENCES vpn_subscriptions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS vpn_referral_credits (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  referrer_id BIGINT NOT NULL,
  referred_user_id BIGINT NOT NULL,
  order_id CHAR(36) NOT NULL UNIQUE,
  commission_bps INT UNSIGNED NOT NULL,
  commission_cents BIGINT UNSIGNED NOT NULL,
  status ENUM('accrued','approved','paid','reversed') NOT NULL DEFAULT 'accrued',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_referral_owner(referrer_id,status),
  CONSTRAINT fk_vpn_referral_user FOREIGN KEY (referrer_id) REFERENCES users(id),
  CONSTRAINT fk_vpn_referral_order FOREIGN KEY (order_id) REFERENCES vpn_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS vpn_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_id BIGINT NULL,
  action VARCHAR(80) NOT NULL,
  target_type VARCHAR(64) NOT NULL,
  target_id VARCHAR(120) NOT NULL,
  description VARCHAR(300) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_audit_time(created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Illustrative, editable demo prices, NOT Devpn actual prices.
INSERT IGNORE INTO vpn_plans(slug,name,price_cents,duration_days,traffic_bytes,device_limit,can_carry,active,description,sort_order)
VALUES
('starter','轻享月付',1900,31,107374182400,2,0,1,'每31天 100 GiB · 演示价格',10),
('plus','畅享月付',3900,31,322122547200,4,1,1,'每31天 300 GiB · 支持流量继承',20),
('year','年度优选',29900,372,2147483648000,6,1,1,'372天 2000 GiB · 支持流量继承',30);

INSERT IGNORE INTO vpn_plans(slug,name,price_cents,duration_days,traffic_bytes,device_limit,can_carry,is_trial,active,description,sort_order)
VALUES('trial','一次试用',0,1,1073741824,1,0,1,0,'试用默认关闭，需审核后由运营方启用',0);

-- Add source tags to shared recharge products/orders. Existing rows remain mall.
SET @db := DATABASE();
SET @ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='products' AND COLUMN_NAME='points_channel'),'SELECT 1','ALTER TABLE products ADD COLUMN points_channel VARCHAR(16) NOT NULL DEFAULT ''mall''');
PREPARE vpn_stmt FROM @ddl; EXECUTE vpn_stmt; DEALLOCATE PREPARE vpn_stmt;
SET @ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='orders' AND COLUMN_NAME='points_channel'),'SELECT 1','ALTER TABLE orders ADD COLUMN points_channel VARCHAR(16) NOT NULL DEFAULT ''mall''');
PREPARE vpn_stmt FROM @ddl; EXECUTE vpn_stmt; DEALLOCATE PREPARE vpn_stmt;
CREATE TABLE IF NOT EXISTS yxshop_sso_codes (
 code_hash CHAR(64) NOT NULL PRIMARY KEY,user_id BIGINT NOT NULL,
 client_id VARCHAR(80) NOT NULL,redirect_uri VARCHAR(512) NOT NULL,
 code_challenge CHAR(43) NOT NULL,expires_at VARCHAR(40) NOT NULL,
 consumed_at VARCHAR(40) NULL,created_at VARCHAR(40) NOT NULL,
 INDEX idx_sso_expiry(expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
-- Existing permissions are preserved; add both children for roles that had points.
UPDATE sys_menu SET menu_type='directory',component_key='',menu_name='积分管理',updated_at=NOW() WHERE menu_code='points';
INSERT INTO sys_menu(parent_id,menu_code,menu_name,component_key,icon,menu_type,sort_order,visible,status,created_at,updated_at)
SELECT p.id,'points-mall','商城积分管理','points-mall','积','menu',10,1,'active',NOW(),NOW() FROM sys_menu p WHERE p.menu_code='points' AND NOT EXISTS(SELECT 1 FROM sys_menu WHERE menu_code='points-mall');
INSERT INTO sys_menu(parent_id,menu_code,menu_name,component_key,icon,menu_type,sort_order,visible,status,created_at,updated_at)
SELECT p.id,'points-vpn','VPN积分管理','points-vpn','V','menu',20,1,'active',NOW(),NOW() FROM sys_menu p WHERE p.menu_code='points' AND NOT EXISTS(SELECT 1 FROM sys_menu WHERE menu_code='points-vpn');
INSERT IGNORE INTO sys_role_menu(role_id,menu_id)
SELECT DISTINCT r.id,c.id FROM sys_role r JOIN sys_menu c ON c.menu_code IN ('points-mall','points-vpn')
WHERE r.role_code='super_admin' OR EXISTS(SELECT 1 FROM sys_role_menu rm JOIN sys_menu m ON m.id=rm.menu_id WHERE rm.role_id=r.id AND m.menu_code='points');

-- Source indexes for channel-specific recharge administration.
SET @ddl := IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='orders' AND INDEX_NAME='idx_points_channel'),'SELECT 1','ALTER TABLE orders ADD INDEX idx_points_channel(points_channel,created_at)');
PREPARE vpn_stmt FROM @ddl; EXECUTE vpn_stmt; DEALLOCATE PREPARE vpn_stmt;
SET @ddl := IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='products' AND INDEX_NAME='idx_points_channel'),'SELECT 1','ALTER TABLE products ADD INDEX idx_points_channel(points_channel,product_type,status)');
PREPARE vpn_stmt FROM @ddl; EXECUTE vpn_stmt; DEALLOCATE PREPARE vpn_stmt;
