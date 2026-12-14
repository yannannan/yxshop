# 统一IP归属地识别

`lib/ip-geolocation.ts` 是服务端唯一IP归属地入口，统一规范化IPv4、IPv6及IPv4映射地址、读取可信代理IP、查询国家。内置2026年12月DB-IP Country Lite离线库，随项目交付，安装依赖后即可工作，不需要申请接口密钥，也不会向外部服务发送访客IP。

- `requestClientIp(request)`：只读取 `SITE_TRACKING_IP_HEADER` 指定的代理头，默认 `x-real-ip`。代理须覆盖该头，应用端口不得直接暴露；不信任浏览器上报的IP，也不从其他头自动回退。
- `lookupIpLocation(ip)`：本地识别公网IPv4/IPv6，返回规范化IP、国家代码和来源；无效、内网、回环、链路本地、文档测试地址或库中无结果时返回空。
- `requestIpLocation(request, ip?)`：默认使用本地库；如显式配置了 `SITE_TRACKING_COUNTRY_HEADER=cf-ipcountry` 或 `x-country-code`，优先使用该可信代理的有效国家，缺失/无效则继续本地识别。
- `ipGeolocationDatabaseInfo()`：校验内置文件SHA-256、MMDB类型并返回版本；部署检查/回填准备失败时明确报错。实时采集遇到库损坏会保留访问记录并提示日志，不中断站点统计或编造国家。

访问采集在写入新页面事件时识别国家，停留时长心跳不重复查询。访客列表、访问详情、流量分析及综合看板共同读取这份国家数据。每个进程复用一个解压后的MMDB读取器和有上限的IP缓存；首次使用后无需每次读文件。

数据来源、许可和版本见 [数据说明](../data/ip-geolocation/NOTICE.md)。IP归属地有误差；网络出口、VPN、动态分配及历史变动都会影响结果，不能当成用户居住地。

## 部署

按现有流程安装锁定依赖、构建并重启即可启用新访问的国家识别，无需新增业务表或执行增量建表SQL。

```bash
pnpm install --frozen-lockfile
pnpm ip:check
pnpm build
```

`data/ip-geolocation` 必须随代码保留在项目根目录，不在公共静态目录中。版本更新后重启进程。常规升级不需要修改已有私有环境文件。

## 历史国家回填

有保存有效公网IP的旧访问可以通过同一个模块识别并生成SQL；缺失IP、无法识别的记录保留未知。使用当前库推断历史网络归属地，无法保证还原访问发生时的地理位置。

在**实际使用的业务数据库所在部署环境**、项目根目录执行下面命令。生成器只执行分页SELECT，不更新数据库，不输出数据库密码或访客IP到控制台；SQL保存在已被Git忽略的 `private-generated` 目录。

```bash
pnpm ip:backfill-sql
```

生成文件：`private-generated/visitor-country-backfill.sql`。将该文件在**同一数据库、同一MySQL会话**完整执行（包括临时表、UPDATE、COMMIT和清理）。例如在MySQL客户端选择对应数据库后执行：

```sql
SOURCE /实际项目路径/private-generated/visitor-country-backfill.sql;
```

SQL只更新国家为空、访问时间不晚于生成截止时间、且原IP精确匹配的页面访问。已有国家及其他字段均不改变。临时映射表不保留为永久表，更新放在事务中；再次执行会跳过已补齐数据。国家填入原访问表后，访客列表、详情和流量国家统计一起生效。

前提是11号访问表、18号客户端表已存在；早于IP采集的数据没有可恢复的IP，无法补全。本次不自动在业务数据库执行回填；不需要21号时长表即可补国家。
