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
  user_id BIGINT NOT NULL PRIMARY KEY COMMENT '商城用户ID；关联users.id，也是本表主键',
  referral_code VARCHAR(24) NOT NULL UNIQUE COMMENT 'VPN邀请码；随机生成且全站唯一',
  referred_by BIGINT NULL COMMENT '推荐人的商城用户ID；无推荐人时为空',
  trial_claimed TINYINT(1) NOT NULL DEFAULT 0 COMMENT '试用领取标记；0未领取，1已领取',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '扩展资料创建时间；UTC时间',
  INDEX idx_vpn_referrer(referred_by),
  CONSTRAINT fk_vpn_profile_user FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN用户业务扩展；复用商城users账户，不保存独立登录凭据';
CREATE TABLE IF NOT EXISTS vpn_sessions (
  token_hash CHAR(64) NOT NULL PRIMARY KEY COMMENT '会话令牌的SHA-256哈希；不保存原始Cookie令牌',
  user_id BIGINT NOT NULL COMMENT '登录用户ID；关联用户主表',
  expires_at DATETIME(3) NOT NULL COMMENT '会话到期时间；UTC时间，到期后不可登录',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '会话签发时间；UTC时间',
  INDEX idx_session_user(user_id),
  INDEX idx_session_expiry(expires_at),
  CONSTRAINT fk_vpn_session_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN独立域名登录会话；只保存令牌哈希';
CREATE TABLE IF NOT EXISTS vpn_plans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '套餐ID；自增主键',
  slug VARCHAR(64) NOT NULL UNIQUE COMMENT '套餐唯一英文标识；例如starter或trial',
  name VARCHAR(120) NOT NULL COMMENT '套餐显示名称',
  price_cents BIGINT UNSIGNED NOT NULL COMMENT '现金售价；单位人民币分，100分等于1元',
  points_price INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '共享积分兑换价格；0表示关闭积分兑换',
  duration_days INT UNSIGNED NOT NULL COMMENT '权益有效时长；单位天，试用的实际截止时间单独设置',
  traffic_bytes BIGINT UNSIGNED NOT NULL COMMENT '套餐原始流量额度；单位字节，1GiB等于1073741824字节',
  device_limit INT UNSIGNED NOT NULL DEFAULT 2 COMMENT '声明的设备额度；当前不代表已实现并发强制限制',
  can_carry TINYINT(1) NOT NULL DEFAULT 0 COMMENT '剩余原始流量继承开关；0不允许，1允许',
  is_trial TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否为试用套餐；0正式套餐，1试用套餐',
  active TINYINT(1) NOT NULL DEFAULT 1 COMMENT '套餐上架状态；0停用，1启用',
  description VARCHAR(500) NOT NULL DEFAULT '' COMMENT '套餐介绍及运营说明',
  sort_order INT NOT NULL DEFAULT 0 COMMENT '展示排序值；数字越小越靠前',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '套餐创建时间；UTC时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN订阅套餐及现金、共享积分兑换价格配置';
CREATE TABLE IF NOT EXISTS vpn_orders (
  id CHAR(36) NOT NULL PRIMARY KEY COMMENT 'VPN订单UUID；积分兑换同时作为幂等任务编号',
  user_id BIGINT NOT NULL COMMENT '购买用户ID；关联用户主表',
  plan_id BIGINT UNSIGNED NOT NULL COMMENT '订购套餐ID；关联vpn_plans.id',
  amount_cents BIGINT UNSIGNED NOT NULL COMMENT '本单现金金额快照；单位人民币分，积分兑换为0',
  status ENUM('pending','paid','rejected','cancelled') NOT NULL DEFAULT 'pending' COMMENT '订单状态；pending待核验，paid已开通，rejected已拒绝，cancelled已取消',
  payment_method VARCHAR(32) NOT NULL DEFAULT 'manual' COMMENT '支付方式；manual人工核验，points共享积分兑换',
  points_spent INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '本单实际消耗的共享积分数量；现金订单为0',
  receipt_reference VARCHAR(100) NOT NULL DEFAULT '' COMMENT '人工核验凭据或收款参考编号',
  paid_at DATETIME(3) NULL COMMENT '收款核验或积分兑换完成时间；UTC时间',
  reviewed_by BIGINT NULL COMMENT '核验管理员用户ID；自动积分兑换时可为空',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '订单创建时间；UTC时间',
  INDEX idx_orders_user(user_id,created_at),
  INDEX idx_orders_status(status,created_at),
  CONSTRAINT fk_vpn_order_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_vpn_order_plan FOREIGN KEY (plan_id) REFERENCES vpn_plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN套餐购买与积分兑换订单；积分充值订单使用商城orders表';
CREATE TABLE IF NOT EXISTS vpn_subscriptions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '订阅权益ID；自增主键',
  user_id BIGINT NOT NULL COMMENT '权益所属用户ID；关联用户主表',
  plan_id BIGINT UNSIGNED NOT NULL COMMENT '权益来源套餐ID；关联vpn_plans.id',
  order_id CHAR(36) NULL UNIQUE COMMENT '来源VPN订单UUID；试用时可为空，同一订单仅生成一份权益',
  status ENUM('queued','active','expired') NOT NULL DEFAULT 'queued' COMMENT '权益状态；queued排队，active生效中，expired到期或用尽',
  duration_days INT UNSIGNED NOT NULL COMMENT '下单时的有效天数快照',
  base_bytes BIGINT UNSIGNED NOT NULL COMMENT '原始流量额度快照；单位字节',
  inherited_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '从前一套餐继承的原始剩余流量；单位字节，不再次继承',
  used_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '当前累计已使用流量；单位字节，继承部分优先消耗',
  can_carry TINYINT(1) NOT NULL DEFAULT 0 COMMENT '本份权益的流量继承规则快照；0关闭，1允许',
  starts_at DATETIME(3) NULL COMMENT '权益实际开始时间；UTC时间，排队中为空',
  expires_at DATETIME(3) NULL COMMENT '权益实际到期时间；UTC时间，试用可按小时设置',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '权益入队或创建时间；UTC时间',
  INDEX idx_sub_user_status(user_id,status,id),
  CONSTRAINT fk_vpn_sub_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_vpn_sub_plan FOREIGN KEY (plan_id) REFERENCES vpn_plans(id),
  CONSTRAINT fk_vpn_sub_order FOREIGN KEY (order_id) REFERENCES vpn_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN用户权益队列；保存独立原始流量和一次性继承流量';
CREATE TABLE IF NOT EXISTS vpn_subscription_tokens (
  token_hash CHAR(64) NOT NULL PRIMARY KEY COMMENT '订阅访问令牌的SHA-256哈希；原始链接仅签发时展示',
  user_id BIGINT NOT NULL UNIQUE COMMENT '订阅地址所属用户ID；同一用户唯一',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '当前订阅令牌签发或轮换时间；UTC时间',
  revoked_at DATETIME(3) NULL COMMENT '令牌撤销时间；为空表示未撤销',
  CONSTRAINT fk_vpn_token_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN客户端订阅地址访问令牌；每个用户仅保留当前令牌哈希';
CREATE TABLE IF NOT EXISTS vpn_nodes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '节点ID；自增主键',
  name VARCHAR(100) NOT NULL COMMENT '客户端展示的节点名称',
  country VARCHAR(80) NOT NULL COMMENT '节点国家或地区名称',
  server VARCHAR(255) NOT NULL COMMENT '代理服务器域名或IP地址',
  port SMALLINT UNSIGNED NOT NULL COMMENT '代理监听端口；取值1至65535',
  protocol ENUM('http','socks5') NOT NULL COMMENT '代理协议；http或socks5',
  upstream_username VARCHAR(255) NULL COMMENT '上游认证用户名预留字段；当前后台只配置无认证节点',
  upstream_password VARCHAR(255) NULL COMMENT '上游认证密码预留字段；当前后台不接收或写入代理密码',
  enabled TINYINT(1) NOT NULL DEFAULT 0 COMMENT '节点启用状态；0停用，1允许下发',
  sort_order INT NOT NULL DEFAULT 0 COMMENT '节点展示排序；数字越小越靠前',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '节点配置创建时间；UTC时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN订阅可下发的授权代理节点配置';
CREATE TABLE IF NOT EXISTS vpn_usage_events (
  event_id VARCHAR(120) NOT NULL PRIMARY KEY COMMENT '流量事件唯一编号；由可信上报端生成，用于幂等去重',
  subscription_id BIGINT UNSIGNED NOT NULL COMMENT '本次流量计入的订阅权益ID；关联vpn_subscriptions.id',
  node_id BIGINT UNSIGNED NULL COMMENT '流量来源节点ID；兼容历史记录可为空',
  delta_bytes BIGINT UNSIGNED NOT NULL COMMENT '本次新增使用流量；单位字节，必须为正数',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '服务器接收并记录事件的时间；UTC时间',
  INDEX idx_usage_subscription(subscription_id),
  CONSTRAINT fk_vpn_usage_sub FOREIGN KEY (subscription_id) REFERENCES vpn_subscriptions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='可信节点流量上报事件；按事件编号去重，防止重复计费';
CREATE TABLE IF NOT EXISTS vpn_referral_credits (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '返佣记录ID；自增主键',
  referrer_id BIGINT NOT NULL COMMENT '推荐人用户ID；关联用户主表',
  referred_user_id BIGINT NOT NULL COMMENT '被推荐购买者的用户ID',
  order_id CHAR(36) NOT NULL UNIQUE COMMENT '返佣来源VPN订单UUID；每笔订单仅记账一次',
  commission_bps INT UNSIGNED NOT NULL COMMENT '返佣比例；单位基点，10000表示100%，1000表示10%',
  commission_cents BIGINT UNSIGNED NOT NULL COMMENT '返佣金额；单位人民币分，计算后向下取整',
  status ENUM('accrued','approved','paid','reversed') NOT NULL DEFAULT 'accrued' COMMENT '账簿状态；accrued待结算，approved待支付，paid已支付，reversed已冲回',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '返佣入账时间；UTC时间',
  INDEX idx_referral_owner(referrer_id,status),
  CONSTRAINT fk_vpn_referral_user FOREIGN KEY (referrer_id) REFERENCES users(id),
  CONSTRAINT fk_vpn_referral_order FOREIGN KEY (order_id) REFERENCES vpn_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN现金套餐订单返佣账簿；不等同于共享积分钱包或实际提现';
CREATE TABLE IF NOT EXISTS vpn_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '审计记录ID；自增主键',
  actor_id BIGINT NULL COMMENT '操作管理员用户ID；系统操作可为空',
  action VARCHAR(80) NOT NULL COMMENT '操作代码；例如order.approve或set-plan-points',
  target_type VARCHAR(64) NOT NULL COMMENT '被操作对象类型；例如order或admin',
  target_id VARCHAR(120) NOT NULL COMMENT '被操作对象的业务编号',
  description VARCHAR(300) NOT NULL DEFAULT '' COMMENT '补充审计说明；不得写入密码或完整订阅令牌',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '审计事件发生时间；UTC时间',
  INDEX idx_audit_time(created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN后台管理与订单核验操作审计记录';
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
SET @ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='products' AND COLUMN_NAME='points_channel'),'SELECT 1','ALTER TABLE products ADD COLUMN points_channel VARCHAR(16) NOT NULL DEFAULT ''mall'' COMMENT ''积分充值运营来源；mall商城，vpn为VPN；仅区分套餐来源，不划分钱包''');
PREPARE vpn_stmt FROM @ddl; EXECUTE vpn_stmt; DEALLOCATE PREPARE vpn_stmt;
SET @ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='orders' AND COLUMN_NAME='points_channel'),'SELECT 1','ALTER TABLE orders ADD COLUMN points_channel VARCHAR(16) NOT NULL DEFAULT ''mall'' COMMENT ''充值订单来源；mall商城，vpn为VPN；到账统一写共享钱包''');
PREPARE vpn_stmt FROM @ddl; EXECUTE vpn_stmt; DEALLOCATE PREPARE vpn_stmt;
CREATE TABLE IF NOT EXISTS yxshop_sso_codes (
  code_hash CHAR(64) NOT NULL PRIMARY KEY COMMENT '一次性授权码的SHA-256哈希；不保存原始授权码',
  user_id BIGINT NOT NULL COMMENT '授权登录的商城用户ID；关联users.id',
  client_id VARCHAR(80) NOT NULL COMMENT '允许交换授权码的客户端标识',
  redirect_uri VARCHAR(512) NOT NULL COMMENT '本次登录的完整回调地址；必须与服务器白名单完全一致',
  code_challenge CHAR(43) NOT NULL COMMENT 'PKCE的S256挑战值；与VPN保存的验证器绑定',
  expires_at VARCHAR(40) NOT NULL COMMENT '授权码到期时间；UTC的ISO字符串，签发后90秒失效',
  consumed_at VARCHAR(40) NULL COMMENT '授权码成功消费时间；为空表示尚未消费',
  created_at VARCHAR(40) NOT NULL COMMENT '授权码创建时间；UTC的ISO字符串',
  INDEX idx_sso_expiry(expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='宇星商城向VPN签发的一次性跨域登录授权码';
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

-- BEGIN GENERATED SCHEMA COMMENTS
-- 本文件仅补全数据库注释，不插入、更新或删除任何业务记录。
-- 适用：MySQL 8.0；在现有商城数据库执行，可重复执行。
-- 保留实际字段的类型、字符集、排序规则、可空性、默认值、自增及自动更新时间。
-- 表或兼容字段不存在时跳过；只处理本次共享账户、积分及VPN相关表。
SET NAMES utf8mb4;
SET @yx_comment_schema := DATABASE();
SET @yx_old_group_concat_max_len := @@SESSION.group_concat_max_len;
SET SESSION group_concat_max_len = 1048576;

-- 中文数据字典：表用途、字段含义、单位、状态值和关联关系。
SET @yx_schema_comments := '{
  "vpn_user_profiles": {
    "comment": "VPN用户业务扩展；复用商城users账户，不保存独立登录凭据",
    "scope": "vpn",
    "columns": {
      "user_id": "商城用户ID；关联users.id，也是本表主键",
      "referral_code": "VPN邀请码；随机生成且全站唯一",
      "referred_by": "推荐人的商城用户ID；无推荐人时为空",
      "trial_claimed": "试用领取标记；0未领取，1已领取",
      "created_at": "扩展资料创建时间；UTC时间"
    }
  },
  "vpn_sessions": {
    "comment": "VPN独立域名登录会话；只保存令牌哈希",
    "scope": "vpn",
    "columns": {
      "token_hash": "会话令牌的SHA-256哈希；不保存原始Cookie令牌",
      "user_id": "登录用户ID；关联用户主表",
      "expires_at": "会话到期时间；UTC时间，到期后不可登录",
      "created_at": "会话签发时间；UTC时间"
    }
  },
  "vpn_plans": {
    "comment": "VPN订阅套餐及现金、共享积分兑换价格配置",
    "scope": "vpn",
    "columns": {
      "id": "套餐ID；自增主键",
      "slug": "套餐唯一英文标识；例如starter或trial",
      "name": "套餐显示名称",
      "price_cents": "现金售价；单位人民币分，100分等于1元",
      "points_price": "共享积分兑换价格；0表示关闭积分兑换",
      "duration_days": "权益有效时长；单位天，试用的实际截止时间单独设置",
      "traffic_bytes": "套餐原始流量额度；单位字节，1GiB等于1073741824字节",
      "device_limit": "声明的设备额度；当前不代表已实现并发强制限制",
      "can_carry": "剩余原始流量继承开关；0不允许，1允许",
      "is_trial": "是否为试用套餐；0正式套餐，1试用套餐",
      "active": "套餐上架状态；0停用，1启用",
      "description": "套餐介绍及运营说明",
      "sort_order": "展示排序值；数字越小越靠前",
      "created_at": "套餐创建时间；UTC时间"
    }
  },
  "vpn_orders": {
    "comment": "VPN套餐购买与积分兑换订单；积分充值订单使用商城orders表",
    "scope": "vpn",
    "columns": {
      "id": "VPN订单UUID；积分兑换同时作为幂等任务编号",
      "user_id": "购买用户ID；关联用户主表",
      "plan_id": "订购套餐ID；关联vpn_plans.id",
      "amount_cents": "本单现金金额快照；单位人民币分，积分兑换为0",
      "status": "订单状态；pending待核验，paid已开通，rejected已拒绝，cancelled已取消",
      "payment_method": "支付方式；manual人工核验，points共享积分兑换",
      "points_spent": "本单实际消耗的共享积分数量；现金订单为0",
      "receipt_reference": "人工核验凭据或收款参考编号",
      "paid_at": "收款核验或积分兑换完成时间；UTC时间",
      "reviewed_by": "核验管理员用户ID；自动积分兑换时可为空",
      "created_at": "订单创建时间；UTC时间"
    }
  },
  "vpn_subscriptions": {
    "comment": "VPN用户权益队列；保存独立原始流量和一次性继承流量",
    "scope": "vpn",
    "columns": {
      "id": "订阅权益ID；自增主键",
      "user_id": "权益所属用户ID；关联用户主表",
      "plan_id": "权益来源套餐ID；关联vpn_plans.id",
      "order_id": "来源VPN订单UUID；试用时可为空，同一订单仅生成一份权益",
      "status": "权益状态；queued排队，active生效中，expired到期或用尽",
      "duration_days": "下单时的有效天数快照",
      "base_bytes": "原始流量额度快照；单位字节",
      "inherited_bytes": "从前一套餐继承的原始剩余流量；单位字节，不再次继承",
      "used_bytes": "当前累计已使用流量；单位字节，继承部分优先消耗",
      "can_carry": "本份权益的流量继承规则快照；0关闭，1允许",
      "starts_at": "权益实际开始时间；UTC时间，排队中为空",
      "expires_at": "权益实际到期时间；UTC时间，试用可按小时设置",
      "created_at": "权益入队或创建时间；UTC时间"
    }
  },
  "vpn_subscription_tokens": {
    "comment": "VPN客户端订阅地址访问令牌；每个用户仅保留当前令牌哈希",
    "scope": "vpn",
    "columns": {
      "token_hash": "订阅访问令牌的SHA-256哈希；原始链接仅签发时展示",
      "user_id": "订阅地址所属用户ID；同一用户唯一",
      "created_at": "当前订阅令牌签发或轮换时间；UTC时间",
      "revoked_at": "令牌撤销时间；为空表示未撤销"
    }
  },
  "vpn_nodes": {
    "comment": "VPN订阅可下发的授权代理节点配置",
    "scope": "vpn",
    "columns": {
      "id": "节点ID；自增主键",
      "name": "客户端展示的节点名称",
      "country": "节点国家或地区名称",
      "server": "代理服务器域名或IP地址",
      "port": "代理监听端口；取值1至65535",
      "protocol": "代理协议；http或socks5",
      "upstream_username": "上游认证用户名预留字段；当前后台只配置无认证节点",
      "upstream_password": "上游认证密码预留字段；当前后台不接收或写入代理密码",
      "enabled": "节点启用状态；0停用，1允许下发",
      "sort_order": "节点展示排序；数字越小越靠前",
      "created_at": "节点配置创建时间；UTC时间"
    }
  },
  "vpn_usage_events": {
    "comment": "可信节点流量上报事件；按事件编号去重，防止重复计费",
    "scope": "vpn",
    "columns": {
      "event_id": "流量事件唯一编号；由可信上报端生成，用于幂等去重",
      "subscription_id": "本次流量计入的订阅权益ID；关联vpn_subscriptions.id",
      "node_id": "流量来源节点ID；兼容历史记录可为空",
      "delta_bytes": "本次新增使用流量；单位字节，必须为正数",
      "created_at": "服务器接收并记录事件的时间；UTC时间"
    }
  },
  "vpn_referral_credits": {
    "comment": "VPN现金套餐订单返佣账簿；不等同于共享积分钱包或实际提现",
    "scope": "vpn",
    "columns": {
      "id": "返佣记录ID；自增主键",
      "referrer_id": "推荐人用户ID；关联用户主表",
      "referred_user_id": "被推荐购买者的用户ID",
      "order_id": "返佣来源VPN订单UUID；每笔订单仅记账一次",
      "commission_bps": "返佣比例；单位基点，10000表示100%，1000表示10%",
      "commission_cents": "返佣金额；单位人民币分，计算后向下取整",
      "status": "账簿状态；accrued待结算，approved待支付，paid已支付，reversed已冲回",
      "created_at": "返佣入账时间；UTC时间"
    }
  },
  "vpn_audit": {
    "comment": "VPN后台管理与订单核验操作审计记录",
    "scope": "vpn",
    "columns": {
      "id": "审计记录ID；自增主键",
      "actor_id": "操作管理员用户ID；系统操作可为空",
      "action": "操作代码；例如order.approve或set-plan-points",
      "target_type": "被操作对象类型；例如order或admin",
      "target_id": "被操作对象的业务编号",
      "description": "补充审计说明；不得写入密码或完整订阅令牌",
      "created_at": "审计事件发生时间；UTC时间"
    }
  },
  "yxshop_sso_codes": {
    "comment": "宇星商城向VPN签发的一次性跨域登录授权码",
    "scope": "vpn",
    "columns": {
      "code_hash": "一次性授权码的SHA-256哈希；不保存原始授权码",
      "user_id": "授权登录的商城用户ID；关联users.id",
      "client_id": "允许交换授权码的客户端标识",
      "redirect_uri": "本次登录的完整回调地址；必须与服务器白名单完全一致",
      "code_challenge": "PKCE的S256挑战值；与VPN保存的验证器绑定",
      "expires_at": "授权码到期时间；UTC的ISO字符串，签发后90秒失效",
      "consumed_at": "授权码成功消费时间；为空表示尚未消费",
      "created_at": "授权码创建时间；UTC的ISO字符串"
    }
  },
  "users": {
    "comment": "宇星商城与VPN共用账户主表；手机号唯一，用户ID跨站一致",
    "scope": "shared",
    "columns": {
      "id": "共享用户ID；自增主键，两站业务均引用此ID",
      "phone": "登录手机号；唯一标识，不在VPN重复注册账户",
      "email": "用户联系或订单邮箱",
      "status": "账户状态；active正常，disabled停用",
      "permission_type": "身份代码；10001普通用户，10002超级管理员，10003技术人员",
      "permission_type_name": "身份显示名称；与permission_type对应",
      "created_at": "账户注册时间；商城格式的时间字符串"
    }
  },
  "yxshop_user_profiles": {
    "comment": "共享账户个人资料；昵称及头像与账户主表分开保存",
    "scope": "shared",
    "columns": {
      "user_id": "共享用户ID；关联users.id",
      "nickname": "用户昵称",
      "avatar_data": "头像图像数据；按实际商城格式保存",
      "avatar_mime": "头像MIME类型",
      "avatar_version": "头像缓存版本标识",
      "created_at": "资料创建时间",
      "updated_at": "资料最后更新时间"
    }
  },
  "yxshop_login_verification_codes": {
    "comment": "商城手机号登录验证码记录；用于原商城登录，不对VPN提供验证码",
    "scope": "shared",
    "columns": {
      "phone": "接收登录验证码的手机号；主键",
      "code_hash": "验证码的HMAC-SHA256哈希；不保存明文验证码",
      "expires_at": "验证码到期时间；UTC的ISO字符串",
      "sent_at": "最近发送时间；用于重发频率限制",
      "channel": "发送渠道；sms真实短信，fallback仅开发环境演示"
    }
  },
  "points_wallets": {
    "comment": "商城与VPN共用积分钱包；每个用户仅有一个总余额",
    "scope": "shared",
    "columns": {
      "user_id": "共享用户ID；关联users.id，也是钱包主键",
      "balance": "当前可用共享积分；两站充值和消费共同增减此余额",
      "created_at": "钱包初始化时间",
      "updated_at": "钱包余额最后更新时间"
    }
  },
  "points_ledger": {
    "comment": "商城与VPN共用积分流水；唯一操作号保证赠送、充值及扣费幂等",
    "scope": "shared",
    "columns": {
      "operation_id": "全局唯一账务操作号；welcome赠送，recharge充值，vpn前缀为VPN消费",
      "user_id": "共享用户ID；关联users.id",
      "kind": "流水类型；welcome初始赠送，recharge充值到账，consume积分消费",
      "delta": "积分变动数量；正数增加，负数扣减",
      "balance_after": "本次变动后的共享钱包余额",
      "product_id": "关联商城商品或工具ID；VPN套餐兑换可为空",
      "order_id": "关联订单编号；充值关联orders.id，VPN兑换使用vpn前缀引用",
      "created_at": "流水入账时间；实际账务事件发生时间"
    }
  },
  "products": {
    "comment": "商城商品、工具及两站积分充值套餐主表；积分套餐按来源区分运营",
    "scope": "shared",
    "columns": {
      "id": "商品或充值套餐ID；自增主键",
      "name": "商品或充值套餐名称",
      "category": "一级业务分类",
      "subcategory": "商品子分类",
      "price": "人民币售价；单位元，保留两位小数",
      "cost_price": "成本价格；单位人民币元",
      "old_price": "展示用原价；单位人民币元",
      "billing_cycle": "计费周期；once一次性，times按次，day或week或month或year为时长套餐",
      "attributes_json": "商品属性列表；JSON文本",
      "description": "商品或套餐摘要说明",
      "detail": "商品或套餐详细介绍",
      "tag": "前台展示标签",
      "tone": "展示主题或色调标识",
      "initial": "商品图标缺省文字或首字标识",
      "cover_image": "商品封面图片地址或数据",
      "detail_image": "商品详情图片地址或数据",
      "status": "上下架状态；active上架，inactive下架，closed关闭",
      "stock": "可售库存数量",
      "sort_order": "展示排序值；数字越小越靠前",
      "updated_at": "商品信息最后更新时间",
      "product_type": "业务类型；digital数字商品，tool工具，points积分充值套餐",
      "tool_slug": "工具或系统商品唯一英文标识",
      "tool_url": "工具实际使用入口；公共查询不应泄露受限入口",
      "tool_charge_type": "工具收费方式；free免费，paid套餐，points积分，pending待配置",
      "tool_plans_json": "工具分周期价格配置；JSON文本",
      "tool_points_cost": "工具成功处理一次所需的共享积分",
      "points_amount": "购买本充值套餐到账的积分数量；下单后另存订单快照",
      "seo_title": "商品独立页面SEO标题",
      "seo_description": "商品独立页面SEO描述",
      "points_channel": "积分充值运营来源；mall商城，vpn为VPN；仅区分套餐来源，不划分钱包"
    }
  },
  "orders": {
    "comment": "商城公共交易与共享积分充值订单；VPN充值在此表保留下单快照",
    "scope": "shared",
    "columns": {
      "id": "商城公共订单编号；VPN充值使用VP前缀",
      "user_id": "购买用户ID；关联users.id",
      "product_id": "商品或积分充值套餐ID；关联products.id",
      "credential_id": "分配的账号或卡密ID；积分充值不使用",
      "amount": "本单实付金额快照；单位人民币元，保留两位小数",
      "status": "订单状态；pending待核验，paid已支付，pending_delivery待交付，delivered已交付或积分已到账，closed关闭",
      "delivery_content": "数字商品人工交付内容；积分充值为空",
      "recharge_json": "特定会员充值业务的用户提交资料；与积分充值到账逻辑不同",
      "created_at": "订单创建时间",
      "delivered_at": "交付完成或积分充值到账时间",
      "updated_at": "订单最后更新时间",
      "tool_plan_key": "工具套餐的唯一选项标识快照",
      "tool_plan_name": "工具套餐名称快照",
      "tool_billing_cycle": "工具计费周期快照",
      "tool_paid_at": "工具付款核验与权益起算时间",
      "tool_uses_remaining": "本工具订单剩余使用次数",
      "points_amount": "本充值订单应到账的积分快照；不受后续套餐改价影响",
      "points_channel": "充值订单来源；mall商城，vpn为VPN；到账统一写共享钱包"
    }
  },
  "payment_qrs": {
    "comment": "商城与VPN充值收款码；按商品、支付方式与订单金额匹配",
    "scope": "shared",
    "columns": {
      "id": "收款码记录ID；自增主键",
      "product_id": "所属商品或充值套餐ID；关联products.id",
      "name": "收款码配置名称",
      "type": "支付方式；wechat微信，alipay支付宝",
      "amount": "此收款码对应的人民币金额；单位元，必须匹配订单金额",
      "image_url": "收款二维码图片地址或图像数据",
      "status": "收款码状态；active启用，inactive停用"
    }
  },
  "sys_menu": {
    "comment": "商城后台菜单与功能组件配置；包含商城积分及VPN积分子菜单",
    "scope": "shared",
    "columns": {
      "id": "菜单ID；自增主键",
      "parent_id": "父菜单ID；一级菜单为空",
      "menu_code": "菜单或权限唯一代码",
      "menu_name": "后台显示的菜单名称",
      "component_key": "前端管理组件标识；目录通常为空",
      "icon": "菜单图标标识或文字",
      "menu_type": "菜单类型；directory目录，menu功能页面",
      "sort_order": "同级菜单排序值；数字越小越靠前",
      "visible": "菜单可见性；0隐藏，1显示",
      "status": "菜单状态；active启用，disabled停用",
      "created_at": "菜单创建时间",
      "updated_at": "菜单最后更新时间"
    }
  },
  "sys_role": {
    "comment": "商城后台角色定义；共用账户身份控制可访问的后台范围",
    "scope": "shared",
    "columns": {
      "id": "角色ID；自增主键",
      "role_code": "角色唯一代码；super_admin为超级管理员",
      "role_name": "角色显示名称",
      "description": "角色职责或用途说明",
      "status": "角色状态；active启用，disabled停用",
      "created_at": "角色创建时间",
      "updated_at": "角色最后更新时间"
    }
  },
  "sys_role_menu": {
    "comment": "后台角色与菜单权限关联；组合主键防止重复授权",
    "scope": "shared",
    "columns": {
      "role_id": "角色ID；关联sys_role.id",
      "menu_id": "菜单ID；关联sys_menu.id"
    }
  },
  "sys_admin_user": {
    "comment": "商城后台管理员资料；实际入口身份以共享users权限为准",
    "scope": "shared",
    "columns": {
      "id": "后台管理员资料ID；自增主键",
      "username": "管理员用户名；当前与共享账户手机号对应",
      "display_name": "管理员显示名称",
      "password_hash": "历史管理员密码哈希字段；当前共享手机号登录不依赖此字段",
      "status": "管理员资料状态；active正常，disabled停用",
      "created_at": "管理员资料创建时间",
      "updated_at": "管理员资料最后更新时间"
    }
  },
  "sys_admin_user_role": {
    "comment": "后台管理员资料与角色关联；不替代共享账户的身份校验",
    "scope": "shared",
    "columns": {
      "admin_user_id": "后台管理员资料ID；关联sys_admin_user.id",
      "role_id": "后台角色ID；关联sys_role.id"
    }
  },
  "vpn_users": {
    "comment": "历史独立版VPN账户表；共享模式不新建或使用此表",
    "scope": "legacy",
    "columns": {
      "id": "旧独立版VPN用户ID；不能直接作为商城用户ID",
      "email": "旧版登录邮箱；唯一",
      "password_hash": "旧版scrypt密码哈希；不是明文密码",
      "display_name": "旧版用户显示名称",
      "role": "旧版账户角色；user普通用户，admin管理员",
      "referral_code": "旧版VPN邀请码；唯一",
      "referred_by": "旧版推荐人VPN用户ID",
      "trial_claimed": "旧版试用领取标记；0未领取，1已领取",
      "status": "旧版账户状态；active正常，disabled停用",
      "created_at": "旧版账户创建时间；UTC时间"
    }
  },
  "vpn_login_attempts": {
    "comment": "历史独立版VPN登录限流表；共享模式改用商城单点登录",
    "scope": "legacy",
    "columns": {
      "subject_hash": "限流主体哈希；由登录身份和可信来源IP生成",
      "attempt_count": "当前限流窗口内的尝试次数",
      "reset_at": "当前限流窗口重置时间；UTC时间"
    }
  }
}';

-- vpn_user_profiles：VPN用户业务扩展；复用商城users账户，不保存独立登录凭据
SET @yx_comment_table := 'vpn_user_profiles';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."vpn_user_profiles".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_user_profiles".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('user_id','referral_code','referred_by','trial_claimed','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_user_profiles".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `vpn_user_profiles` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- vpn_sessions：VPN独立域名登录会话；只保存令牌哈希
SET @yx_comment_table := 'vpn_sessions';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."vpn_sessions".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_sessions".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('token_hash','user_id','expires_at','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_sessions".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `vpn_sessions` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- vpn_plans：VPN订阅套餐及现金、共享积分兑换价格配置
SET @yx_comment_table := 'vpn_plans';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."vpn_plans".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_plans".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','slug','name','price_cents','points_price','duration_days','traffic_bytes','device_limit','can_carry','is_trial','active','description','sort_order','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_plans".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `vpn_plans` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- vpn_orders：VPN套餐购买与积分兑换订单；积分充值订单使用商城orders表
SET @yx_comment_table := 'vpn_orders';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."vpn_orders".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_orders".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','user_id','plan_id','amount_cents','status','payment_method','points_spent','receipt_reference','paid_at','reviewed_by','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_orders".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `vpn_orders` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- vpn_subscriptions：VPN用户权益队列；保存独立原始流量和一次性继承流量
SET @yx_comment_table := 'vpn_subscriptions';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."vpn_subscriptions".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_subscriptions".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','user_id','plan_id','order_id','status','duration_days','base_bytes','inherited_bytes','used_bytes','can_carry','starts_at','expires_at','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_subscriptions".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `vpn_subscriptions` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- vpn_subscription_tokens：VPN客户端订阅地址访问令牌；每个用户仅保留当前令牌哈希
SET @yx_comment_table := 'vpn_subscription_tokens';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."vpn_subscription_tokens".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_subscription_tokens".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('token_hash','user_id','created_at','revoked_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_subscription_tokens".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `vpn_subscription_tokens` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- vpn_nodes：VPN订阅可下发的授权代理节点配置
SET @yx_comment_table := 'vpn_nodes';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."vpn_nodes".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_nodes".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','name','country','server','port','protocol','upstream_username','upstream_password','enabled','sort_order','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_nodes".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `vpn_nodes` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- vpn_usage_events：可信节点流量上报事件；按事件编号去重，防止重复计费
SET @yx_comment_table := 'vpn_usage_events';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."vpn_usage_events".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_usage_events".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('event_id','subscription_id','node_id','delta_bytes','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_usage_events".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `vpn_usage_events` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- vpn_referral_credits：VPN现金套餐订单返佣账簿；不等同于共享积分钱包或实际提现
SET @yx_comment_table := 'vpn_referral_credits';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."vpn_referral_credits".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_referral_credits".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','referrer_id','referred_user_id','order_id','commission_bps','commission_cents','status','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_referral_credits".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `vpn_referral_credits` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- vpn_audit：VPN后台管理与订单核验操作审计记录
SET @yx_comment_table := 'vpn_audit';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."vpn_audit".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_audit".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','actor_id','action','target_type','target_id','description','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."vpn_audit".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `vpn_audit` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- yxshop_sso_codes：宇星商城向VPN签发的一次性跨域登录授权码
SET @yx_comment_table := 'yxshop_sso_codes';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."yxshop_sso_codes".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."yxshop_sso_codes".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('code_hash','user_id','client_id','redirect_uri','code_challenge','expires_at','consumed_at','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."yxshop_sso_codes".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `yxshop_sso_codes` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- users：宇星商城与VPN共用账户主表；手机号唯一，用户ID跨站一致
SET @yx_comment_table := 'users';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."users".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."users".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','phone','email','status','permission_type','permission_type_name','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."users".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `users` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- yxshop_user_profiles：共享账户个人资料；昵称及头像与账户主表分开保存
SET @yx_comment_table := 'yxshop_user_profiles';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."yxshop_user_profiles".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."yxshop_user_profiles".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('user_id','nickname','avatar_data','avatar_mime','avatar_version','created_at','updated_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."yxshop_user_profiles".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `yxshop_user_profiles` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- yxshop_login_verification_codes：商城手机号登录验证码记录；用于原商城登录，不对VPN提供验证码
SET @yx_comment_table := 'yxshop_login_verification_codes';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."yxshop_login_verification_codes".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."yxshop_login_verification_codes".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('phone','code_hash','expires_at','sent_at','channel')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."yxshop_login_verification_codes".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `yxshop_login_verification_codes` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- points_wallets：商城与VPN共用积分钱包；每个用户仅有一个总余额
SET @yx_comment_table := 'points_wallets';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."points_wallets".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."points_wallets".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('user_id','balance','created_at','updated_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."points_wallets".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `points_wallets` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- points_ledger：商城与VPN共用积分流水；唯一操作号保证赠送、充值及扣费幂等
SET @yx_comment_table := 'points_ledger';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."points_ledger".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."points_ledger".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('operation_id','user_id','kind','delta','balance_after','product_id','order_id','created_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."points_ledger".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `points_ledger` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- products：商城商品、工具及两站积分充值套餐主表；积分套餐按来源区分运营
SET @yx_comment_table := 'products';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."products".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."products".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','name','category','subcategory','price','cost_price','old_price','billing_cycle','attributes_json','description','detail','tag','tone','initial','cover_image','detail_image','status','stock','sort_order','updated_at','product_type','tool_slug','tool_url','tool_charge_type','tool_plans_json','tool_points_cost','points_amount','seo_title','seo_description','points_channel')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."products".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `products` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- orders：商城公共交易与共享积分充值订单；VPN充值在此表保留下单快照
SET @yx_comment_table := 'orders';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."orders".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."orders".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','user_id','product_id','credential_id','amount','status','delivery_content','recharge_json','created_at','delivered_at','updated_at','tool_plan_key','tool_plan_name','tool_billing_cycle','tool_paid_at','tool_uses_remaining','points_amount','points_channel')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."orders".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `orders` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- payment_qrs：商城与VPN充值收款码；按商品、支付方式与订单金额匹配
SET @yx_comment_table := 'payment_qrs';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."payment_qrs".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."payment_qrs".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','product_id','name','type','amount','image_url','status')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."payment_qrs".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `payment_qrs` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- sys_menu：商城后台菜单与功能组件配置；包含商城积分及VPN积分子菜单
SET @yx_comment_table := 'sys_menu';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."sys_menu".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."sys_menu".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','parent_id','menu_code','menu_name','component_key','icon','menu_type','sort_order','visible','status','created_at','updated_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."sys_menu".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `sys_menu` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- sys_role：商城后台角色定义；共用账户身份控制可访问的后台范围
SET @yx_comment_table := 'sys_role';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."sys_role".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."sys_role".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','role_code','role_name','description','status','created_at','updated_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."sys_role".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `sys_role` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- sys_role_menu：后台角色与菜单权限关联；组合主键防止重复授权
SET @yx_comment_table := 'sys_role_menu';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."sys_role_menu".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."sys_role_menu".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('role_id','menu_id')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."sys_role_menu".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `sys_role_menu` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- sys_admin_user：商城后台管理员资料；实际入口身份以共享users权限为准
SET @yx_comment_table := 'sys_admin_user';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."sys_admin_user".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."sys_admin_user".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('id','username','display_name','password_hash','status','created_at','updated_at')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."sys_admin_user".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `sys_admin_user` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

-- sys_admin_user_role：后台管理员资料与角色关联；不替代共享账户的身份校验
SET @yx_comment_table := 'sys_admin_user_role';
SET @yx_comment_text := JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, '$."sys_admin_user_role".comment'));
SELECT MAX(TABLE_COMMENT) INTO @yx_current_table_comment
FROM information_schema.TABLES WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME=@yx_comment_table AND TABLE_TYPE='BASE TABLE';
SELECT GROUP_CONCAT(
  CONCAT('MODIFY COLUMN `', REPLACE(c.COLUMN_NAME, '`', '``'), '` ', c.COLUMN_TYPE,
    IF(c.CHARACTER_SET_NAME IS NULL, '', CONCAT(' CHARACTER SET ', c.CHARACTER_SET_NAME, ' COLLATE ', c.COLLATION_NAME)),
    IF(COALESCE(c.GENERATION_EXPRESSION, '') <> '',
      CONCAT(' GENERATED ALWAYS AS (', c.GENERATION_EXPRESSION, ') ', IF(c.EXTRA LIKE '%STORED%', 'STORED', 'VIRTUAL'), IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'), IF(c.EXTRA LIKE '%INVISIBLE%', ' INVISIBLE', '')),
      CONCAT(IF(c.IS_NULLABLE='YES', ' NULL', ' NOT NULL'),
        CASE
          WHEN c.COLUMN_DEFAULT IS NULL THEN ''
          WHEN c.EXTRA LIKE '%DEFAULT_GENERATED%' THEN CONCAT(' DEFAULT ', IF(LOWER(c.COLUMN_DEFAULT) REGEXP '^current_timestamp([(][0-6][)])?$', c.COLUMN_DEFAULT, CONCAT('(', c.COLUMN_DEFAULT, ')')))
          WHEN c.DATA_TYPE='bit' THEN CONCAT(' DEFAULT ', c.COLUMN_DEFAULT)
          WHEN FIND_IN_SET('NO_BACKSLASH_ESCAPES', @@SESSION.sql_mode)>0 THEN CONCAT(' DEFAULT ', CHAR(39), REPLACE(c.COLUMN_DEFAULT, CHAR(39), CONCAT(CHAR(39), CHAR(39))), CHAR(39))
          ELSE CONCAT(' DEFAULT ', QUOTE(c.COLUMN_DEFAULT))
        END,
        IF(TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))='', '', CONCAT(' ', TRIM(REPLACE(c.EXTRA, 'DEFAULT_GENERATED', ''))))
      )
    ),
    ' COMMENT ', QUOTE(JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."sys_admin_user_role".columns.', JSON_QUOTE(c.COLUMN_NAME)))))
  ) ORDER BY c.ORDINAL_POSITION SEPARATOR ',
  '
) INTO @yx_column_comment_changes
FROM information_schema.COLUMNS c
WHERE c.TABLE_SCHEMA=@yx_comment_schema AND c.TABLE_NAME=@yx_comment_table
  AND c.COLUMN_NAME IN ('admin_user_id','role_id')
  AND BINARY c.COLUMN_COMMENT <> BINARY JSON_UNQUOTE(JSON_EXTRACT(@yx_schema_comments, CONCAT('$."sys_admin_user_role".columns.', JSON_QUOTE(c.COLUMN_NAME))));
SET @yx_comment_ddl := IF(@yx_current_table_comment IS NULL OR (@yx_column_comment_changes IS NULL AND BINARY @yx_current_table_comment=BINARY @yx_comment_text), 'SELECT 1',
  CONCAT('ALTER TABLE `sys_admin_user_role` COMMENT=', QUOTE(@yx_comment_text), IF(@yx_column_comment_changes IS NULL, '', CONCAT(',
  ', @yx_column_comment_changes))));
PREPARE yx_comment_stmt FROM @yx_comment_ddl; EXECUTE yx_comment_stmt; DEALLOCATE PREPARE yx_comment_stmt;

SET SESSION group_concat_max_len = @yx_old_group_concat_max_len;
-- 结果应无空注释。自定义扩展字段若尚无字典条目，在此列出，便于补充。
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_COMMENT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA=@yx_comment_schema AND TABLE_NAME IN ('vpn_user_profiles','vpn_sessions','vpn_plans','vpn_orders','vpn_subscriptions','vpn_subscription_tokens','vpn_nodes','vpn_usage_events','vpn_referral_credits','vpn_audit','yxshop_sso_codes','users','yxshop_user_profiles','yxshop_login_verification_codes','points_wallets','points_ledger','products','orders','payment_qrs','sys_menu','sys_role','sys_role_menu','sys_admin_user','sys_admin_user_role')
  AND COLUMN_COMMENT='' ORDER BY TABLE_NAME, ORDINAL_POSITION;
