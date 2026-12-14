-- 畅游 VPN 订阅套餐展示配置；在已初始化VPN共享表的商城数据库执行。
-- 前置迁移：商城19号共享账户脚本，或VPN项目002共享数据库脚本。
-- 仅为 vpn_plans（VPN订阅套餐及现金、共享积分兑换价格配置）增加两个展示字段。
-- 不新增参考图套餐，不修改现有售价、积分价、天数、流量、设备、上下架或用户数据。
-- 商城 sql/22_vpn_plan_management_20261214.sql 与VPN sql/005_plan_display_fields.sql
-- 内容相同，任选一份执行；可重复执行。
SET NAMES utf8mb4;
SELECT id FROM vpn_plans LIMIT 0;

SET @vpn_plan_ddl := IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='vpn_plans' AND COLUMN_NAME='original_price_cents'),
  'SELECT 1',
  'ALTER TABLE vpn_plans ADD COLUMN original_price_cents BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT ''展示原价；单位人民币分，0不展示；不作为实际扣费价格'''
);
PREPARE vpn_plan_stmt FROM @vpn_plan_ddl;
EXECUTE vpn_plan_stmt;
DEALLOCATE PREPARE vpn_plan_stmt;

SET @vpn_plan_ddl := IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='vpn_plans' AND COLUMN_NAME='is_recommended'),
  'SELECT 1',
  'ALTER TABLE vpn_plans ADD COLUMN is_recommended TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''前台推荐标识开关；0不推荐，1显示推荐；不改变套餐权益'''
);
PREPARE vpn_plan_stmt FROM @vpn_plan_ddl;
EXECUTE vpn_plan_stmt;
DEALLOCATE PREPARE vpn_plan_stmt;

SELECT id,slug,name,price_cents,points_price,duration_days,traffic_bytes,device_limit,can_carry,active,sort_order,original_price_cents,is_recommended
FROM vpn_plans ORDER BY sort_order,id;
