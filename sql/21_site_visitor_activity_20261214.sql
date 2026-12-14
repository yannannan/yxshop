-- 前置：10号、11号、18号SQL。仅新增访问时长扩展，不更改或重置已有访问、用户、积分数据。
-- 在应用实际使用的MySQL库执行，可重复执行。旧访问没有真实时长，保留为未采集。
CREATE TABLE IF NOT EXISTS site_analysis_visit_activity (
 site_id VARCHAR(36) NOT NULL COMMENT '所属站点编号；与site_analysis_visits.site_id关联',
 event_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '原始页面访问事件编号；同站点内唯一',
 duration_seconds INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '累计页面可见停留秒数；同事件重复上报取最大值，上限86400秒',
 page_module VARCHAR(160) NOT NULL DEFAULT '' COMMENT '访问页面标题/模块；由统计脚本在首次页面访问时记录',
 updated_at VARCHAR(40) NOT NULL COMMENT '最近时长上报时间；UTC ISO字符串',
 PRIMARY KEY(site_id,event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='页面访问时长与模块明细；访客删除时与原访问、客户端明细一并删除';
