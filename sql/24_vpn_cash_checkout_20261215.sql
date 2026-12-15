-- VPN直接人民币扫码购买；用户及积分显示仍复用商城，但本脚本不读写任何积分余额或积分流水。
-- 在已完成共享账户迁移、套餐展示字段迁移的数据库执行；需已有users及vpn_*业务表。
-- 商城sql/24_vpn_cash_checkout_20261215.sql与VPN sql/007_cash_checkout.sql相同，任选一份执行。
-- 仅新增独立VPN收款配置及现金订单快照表；可重复执行，不修改旧套餐、订单或已开通权益。
-- 不创建充值钱包、不转换积分或余额。历史积分订单保持原样，新版接口不再受理VPN积分充值和兑换。
SET NAMES utf8mb4;
SELECT id,phone,permission_type FROM users LIMIT 0;
SELECT id,price_cents,original_price_cents,is_recommended FROM vpn_plans LIMIT 0;
SELECT id,user_id,amount_cents FROM vpn_orders LIMIT 0;
CREATE TABLE IF NOT EXISTS vpn_plan_payment_qrs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT 'VPN收款配置ID；自增主键',
  plan_id BIGINT UNSIGNED NOT NULL COMMENT '正式VPN套餐ID；关联vpn_plans.id',
  amount_cents BIGINT UNSIGNED NOT NULL COMMENT '对应人民币金额；单位分，改价后新金额需重新配置',
  type VARCHAR(16) NOT NULL COMMENT '扫码付款方式；wechat微信或alipay支付宝',
  image_url MEDIUMTEXT NOT NULL COMMENT '收款码PNG/JPEG/WebP的data URL；单张原始图片不超过1MiB',
  enabled TINYINT(1) NOT NULL DEFAULT 0 COMMENT '支付方式开关；0关闭，1启用，启用还需有效图片',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '收款配置创建时间；UTC',
  UNIQUE KEY uq_vpn_payment(plan_id,amount_cents,type),
  CONSTRAINT fk_vpn_payment_plan FOREIGN KEY(plan_id) REFERENCES vpn_plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN独立人民币收款码；不使用商城积分商品的payment_qrs';
CREATE TABLE IF NOT EXISTS vpn_cash_order_details (
  order_id CHAR(36) NOT NULL PRIMARY KEY COMMENT 'VPN现金订单UUID；关联vpn_orders.id，同时用作客户端重试幂等键',
  plan_name VARCHAR(120) NOT NULL COMMENT '下单时套餐名称快照',
  duration_days INT UNSIGNED NOT NULL COMMENT '下单时有效天数快照；核验开通按此值',
  traffic_bytes BIGINT UNSIGNED NOT NULL COMMENT '下单时原始流量快照；单位字节',
  can_carry TINYINT(1) NOT NULL COMMENT '下单时原始流量继承规则快照；0关闭，1允许',
  wechat_image MEDIUMTEXT NOT NULL COMMENT '下单时微信收款码快照；空串表示当时未开放此方式',
  alipay_image MEDIUMTEXT NOT NULL COMMENT '下单时支付宝收款码快照；空串表示当时未开放此方式',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '快照创建时间；UTC',
  CONSTRAINT fk_vpn_cash_order FOREIGN KEY(order_id) REFERENCES vpn_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='VPN现金扫码订单权益及收款码快照；与订单在同一事务生成';
-- 保留旧菜单权限代码，更新展示名称，已有角色授权不变；不移动其他商城菜单。
UPDATE sys_menu SET menu_name='VPN套餐管理' WHERE menu_code='points-vpn' AND menu_name='VPN积分管理';
SELECT TABLE_NAME,TABLE_COMMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('vpn_plan_payment_qrs','vpn_cash_order_details');
