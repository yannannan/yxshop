-- 畅游 VPN：按用户提供的参考图批量新增8档正式套餐。
-- 执行库：商城与VPN共用的MySQL数据库；请先选择该数据库再执行整份文件。
-- 前置：已完成商城19号 / VPN002共享账户迁移；本文件会自动补齐22号的两个展示字段。
-- 本文件与VPN项目 sql/006_reference_plans.sql 相同，任选一份执行即可。
-- 重复执行：唯一slug冲突时保留已有整行，不覆盖后续后台改价、积分价、上下架等配置。
-- 原有套餐（包括原3档和试用套餐）、订单、已开通权益及积分余额均保留，不自动下架旧套餐。
-- 新增8档默认上架，现金售价与原价取自截图；截图未给积分价，points_price=0关闭积分兑换。
-- 流量沿用本项目二进制单位：1GiB=1073741824字节。
-- 截图1.41 / 2.11 / 3.52 TB按年套餐720GiB的倍数取1440 / 2160 / 3600GiB。
-- 所有新增套餐允许按现有规则继承原始剩余流量、不按月重置；节点取实际已开通的通道。
-- device_limit=0表示不设设备声明数量上限；并不新增并发控制或外部节点接入能力。
-- 请同时使用本轮代码：已支持1860天套餐及0设备额度的显示、编辑。
SET NAMES utf8mb4;
SELECT id,slug,price_cents,duration_days,traffic_bytes,device_limit,points_price FROM vpn_plans LIMIT 0;

-- 兼容尚未执行22号展示字段迁移的共享库；已存在则跳过。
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

-- 只更新字段注释，保留原字段类型、默认值及所有已有设备额度。
ALTER TABLE vpn_plans MODIFY COLUMN device_limit INT UNSIGNED NOT NULL DEFAULT 2
  COMMENT '声明的设备额度；0表示不设数量上限，当前不代表已实现并发强制限制';

-- 数据写入单条事务；id由数据库生成，不占用或重编号已有套餐ID。
START TRANSACTION;
INSERT INTO vpn_plans (
  slug,                 -- 唯一英文标识：本批使用changyou-天数d，重复导入不覆盖已有配置
  name,                 -- 前台显示的套餐名称
  price_cents,          -- 实际现金售价：人民币分
  original_price_cents, -- 展示原价：人民币分，0不展示
  points_price,         -- 共享积分兑换价格：本批未提供，0关闭
  duration_days,        -- 有效天数：自该订阅实际激活起计算
  traffic_bytes,        -- 套餐原始总流量：字节，不按月重置
  device_limit,         -- 声明设备额度：0为不设数量上限
  can_carry,            -- 流量继承：1允许，仍遵循现有继承上限和不重复继承规则
  is_trial,             -- 0正式付费套餐；7天一周套餐与免费试用是两个不同套餐
  active,               -- 1上架
  description,          -- 展示说明：不包含未接入的协议或额外权益承诺
  sort_order,           -- 展示排序：本批按有效期升序，排在原3档默认排序之后
  is_recommended        -- 1显示推荐：仅372天年套餐
) VALUES
  ('changyou-7d',   '7天（一周）',     198,     0, 0,    7,   15 * 1073741824, 0, 1, 0, 1, '7天总流量15GiB；支持原始剩余流量继承，不按月重置。',      100, 0),
  ('changyou-31d',  '31天（包月）',    698,     0, 0,   31,   60 * 1073741824, 0, 1, 0, 1, '31天总流量60GiB；支持原始剩余流量继承，不按月重置。',     110, 0),
  ('changyou-93d',  '93天（一季）',   1989,  2094, 0,   93,  180 * 1073741824, 0, 1, 0, 1, '93天总流量180GiB；支持原始剩余流量继承，不按月重置。',    120, 0),
  ('changyou-186d', '186天（半年）',  3769,  4188, 0,  186,  360 * 1073741824, 0, 1, 0, 1, '186天总流量360GiB；支持原始剩余流量继承，不按月重置。',   130, 0),
  ('changyou-372d', '372天（包年）',  7120,  8376, 0,  372,  720 * 1073741824, 0, 1, 0, 1, '372天总流量720GiB；支持原始剩余流量继承，不按月重置。',   140, 1),
  ('changyou-744d', '744天（两年）', 13402, 16752, 0,  744, 1440 * 1073741824, 0, 1, 0, 1, '744天总流量1440GiB；支持原始剩余流量继承，不按月重置。',  150, 0),
  ('changyou-1116d','1116天（三年）',18846, 25128, 0, 1116, 2160 * 1073741824, 0, 1, 0, 1, '1116天总流量2160GiB；支持原始剩余流量继承，不按月重置。', 160, 0),
  ('changyou-1860d','1860天（五年）',29316, 41880, 0, 1860, 3600 * 1073741824, 0, 1, 0, 1, '1860天总流量3600GiB；支持原始剩余流量继承，不按月重置。', 170, 0)
ON DUPLICATE KEY UPDATE slug = vpn_plans.slug;
COMMIT;

-- 执行后核对本批8档；重跑时此处显示保留的当前配置，不强行还原截图价格。
SELECT id,slug,name,price_cents / 100.0 AS cash_yuan,original_price_cents / 100.0 AS original_yuan,
       points_price,duration_days,traffic_bytes / 1073741824.0 AS total_gib,
       device_limit,can_carry,active,sort_order,is_recommended
FROM vpn_plans
WHERE slug IN ('changyou-7d','changyou-31d','changyou-93d','changyou-186d',
               'changyou-372d','changyou-744d','changyou-1116d','changyou-1860d')
ORDER BY sort_order,id;
