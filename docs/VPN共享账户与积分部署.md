# 宇星商城与 VPN：共享账户、充值及积分部署说明

## 本次采用的规则

- 两个网站使用独立域名，通过商城单点登录确认同一 `users.id`。VPN 不再创建邮箱密码账号，不复制商城用户。
- **积分充值体系、余额和流水共享**：共同使用 `products`、`orders`、`payment_qrs`、`points_wallets`、`points_ledger`。
- VPN 有自己的 `/points` 充值页面、收银台和充值套餐展示。商城积分管理可以单独配置 VPN 渠道的充值套餐、金额、积分和收款码。
- `points_channel` 仅区分充值商品和订单的运营来源，**不划分钱包**。任何一端充值到账或消费后，两端看到的可用余额均来自同一条钱包记录。
- 初始赠送沿用商城一次性 100 积分及 `welcome:<用户ID>` 唯一操作号，不因首次访问 VPN 再赠送。
- VPN 套餐的积分兑换价格单独配置，不按人民币金额自动推算；`vpn_plans.points_price=0` 表示暂不提供积分兑换。

## 需要执行的 SQL（仅一份）

在**现有商城实际使用的 MySQL 数据库**执行：

`sql/002_yxshop_integration.sql`（VPN 项目）

商城项目中的 `sql/19_vpn_shared_accounts_points_20261209.sql` 是同一份 SQL 的副本，**任选一份执行即可**。可以重复执行，不重置已有钱包、积分流水、用户或已修改的 VPN 套餐。

前置条件：已部署商城用户权限、后台菜单和 `07_shared_points_20261023174713.sql` 对应的积分结构；`users.id` 是商城标准的有符号 BIGINT。先备份数据库，再选择正确的数据库运行，不使用旧整库 SQL 覆盖现有数据。

例如在 Linux 中使用交互式密码输入：

```bash
mysql -h YOUR_MYSQL_HOST -u YOUR_MIGRATION_USER -p YOUR_EXISTING_MALL_DATABASE < sql/002_yxshop_integration.sql
```

也可以配置 VPN `.env.local` 指向同一商城数据库，再执行 `npm run db:setup`。此脚本会先检查共享表；目标库含旧 `vpn_users` 时会拒绝执行，要求先做旧账号映射。

本迁移的改动：

| 对象 | 用途 |
| --- | --- |
| `products.points_channel` | 新增来源字段，既有商品默认 `mall`，VPN 充值套餐为 `vpn` |
| `orders.points_channel` | 新增来源字段，既有订单默认 `mall`，VPN 充值订单为 `vpn` |
| `yxshop_sso_codes` | 新增一次性、90 秒有效的登录授权码表 |
| `vpn_user_profiles` | VPN 邀请码、推荐关系、试用标记，主键引用商城用户 |
| `vpn_sessions` | VPN 独立域名的可注销登录会话，引用商城用户 |
| `vpn_plans`、`vpn_orders`、`vpn_subscriptions` | VPN 套餐、订阅购买/兑换订单与权益队列 |
| 其他 `vpn_` 表 | 节点、订阅令牌、流量事件、返佣及审计 |
| `sys_menu`、`sys_role_menu` | 将积分管理设为目录，增加“商城积分管理”“VPN积分管理”两个子菜单，并延续原积分角色权限 |

不会新增第二套 `users`、`points_wallets` 或 `points_ledger`。VPN 订阅业务与商城商品交付规则不同，保留专用 `vpn_orders`；**VPN 充值订单仍写入商城公共 `orders`**，使用原到账事务。

旧版 `sql/001_init.sql` 仅为独立库版本历史文件，不用于本次共享模式。若旧独立 VPN 库已有真实用户/订单，保留旧库，先制定用户映射再迁移；不能把旧 VPN 用户 ID 直接当作商城用户 ID，也不能只按邮箱自动合并账户。

## 两站环境配置

两站分别配置自己的环境文件，数据库连接都指向上述现有商城库；允许使用不同的最小权限数据库账号。

VPN `.env.local`：

```dotenv
APP_ORIGIN=https://YOUR_VPN_DOMAIN
MALL_ORIGIN=https://www.yxstar.shop
MALL_SSO_CLIENT_ID=yxstar-vpn
MALL_SSO_CLIENT_SECRET=YOUR_SAME_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
MYSQL_DATABASE=YOUR_EXISTING_MALL_DATABASE
NODE_ENV=production
```

商城 `.env.mysql`：

```dotenv
NODE_ENV=production
SSO_VPN_CLIENT_ID=yxstar-vpn
SSO_VPN_CLIENT_SECRET=YOUR_SAME_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
SSO_VPN_REDIRECT_URI=https://YOUR_VPN_DOMAIN/api/auth/sso/callback
```

两个 client secret 必须相同且至少 32 字符；`SSO_VPN_REDIRECT_URI` 必须与 VPN `APP_ORIGIN` 加 `/api/auth/sso/callback` 完全一致。站点来源只填写协议和域名，不加路径。生产使用 HTTPS；密钥只保存在各服务器私有环境文件中。

登录流程：VPN 生成 state 与 PKCE → 商城验证现有手机号会话 → 签发一次性授权码 → VPN 服务端交换身份并在共享库复核账号 → 建立 VPN 会话。商城已登录时可直接返回；未登录时先通过原商城登录，再返回 VPN。权限始终读取商城 `users.permission_type`，只有 `10002` 可以访问 VPN 管理后台。

当前退出只注销本网站会话，不自动退出另一站。两站账户停用会阻止 VPN 后续鉴权。商城登录验证和短信服务仍由商城负责。本次将商城生产环境的短信发送失败改为返回503，不再自动回退固定演示验证码；开发环境原演示逻辑保留。正式部署请设置NODE_ENV=production并实测短信服务。

## 上线顺序和管理入口

1. 备份并执行上述 SQL，随后更新、构建、重启**两个项目**。只更新 VPN 不足以启用 SSO 和商城子菜单。
2. 按上节配置真实域名和相同客户端密钥。不要复用示例密钥。
3. 商城后台 → 积分管理 → **商城积分管理**：维护原商城充值业务。
4. 商城后台 → 积分管理 → **VPN积分管理**：新建 VPN 充值套餐，上传匹配金额的微信/支付宝收款码并上架。SQL 不会猜测充值定价，也不会自动把原商城商品改为 VPN 商品。
5. VPN `/points` 显示已上架且已配置收款码的 VPN 充值套餐；用户下单、扫码付款，管理员在 VPN 积分管理核验收款后，共享积分到账。
6. 用户在 VPN 页面可直接点击“到宇星商城查看共享积分”；网站 `/docs` 也提供共享规则和入口。
7. VPN 后台创建套餐时设置积分兑换价格；已有套餐可在同后台的“VPN套餐积分兑换”面板维护兑换积分。用户兑换时扣共享钱包并开通/排队权益，同一事务失败全部回滚，重复请求不重复扣费。积分兑换不产生现金返佣。
8. 原有 VPN 节点、流量上报、权益同步部署步骤继续适用。商城端 `upgrade.sh` 和 VPN 启动脚本不会代替操作者执行这份生产 SQL。

### 积分子菜单出现空白面板

如果左侧已经出现“商城积分管理”“VPN积分管理”，点击后只有空白面板，先核对商城发布版本：SQL 会将菜单组件键更新为 `points-mall` 和 `points-vpn`，旧版商城前端只识别 `points`，因此无法挂载新菜单对应的面板。

两个新组件键的支持已包含在 VPN 联动提交 `44ba1be` 中。应在商城服务器的项目目录执行 `bash upgrade.sh`，确认脚本输出的同步目标是包含该提交的 `origin/main` 或 `origin/yxshop-dev`，并完成生产构建和服务重启；只在开发电脑拉取或构建、只更新数据库或只更新 VPN 服务，都不会更新商城服务器的前端。

升级脚本会覆盖服务器上已跟踪文件的本地修改，先保留需要的源码改动。发布成功后重新加载后台页面，再分别验证两个积分子菜单。若界面已显示标题和功能标签、但读取数据失败，应根据页面错误及服务端日志检查数据库迁移和权限，避免再次执行重置钱包或重建业务表的操作。

充值仍采用**人工收款核验**，用户点击“查询到账状态”不会自行增加积分。充值数量和金额以下单快照为准，重复核验不会重复到账。商城积分子菜单按来源展示充值、消费记录；个人积分页展示共享总流水。初始赠送属于共享账务，不重复分配。

两个站点的数据库账号需要各自功能涉及表的 SELECT/INSERT/UPDATE/DELETE 权限；建表与增量迁移由迁移账号执行。不要给运行账号不必要的全库管理权限。

建议在反向代理/CDN中关闭 `/api/auth/sso/callback` 的完整 URL 日志，并保持 Referrer-Policy=no-referrer。授权码虽有 PKCE、一次性消费和短时限保护，也不应进入日志。过期授权码可由运维定期清理：

```sql
DELETE FROM yxshop_sso_codes WHERE expires_at < DATE_FORMAT(UTC_TIMESTAMP() - INTERVAL 1 DAY, '%Y-%m-%dT%H:%i:%s.000Z');
```

## 验证范围

开发阶段使用隔离数据库模拟验证共享钱包、充值核验、积分扣费、重复请求、并发余额、事务回滚、后台渠道隔离和 SSO state/PKCE/授权码过期及重放。没有连接生产数据库或实际收款。

本地运行 `npm run test`、`npm run typecheck`、`npm run build`。跨项目集成测试默认读取相邻的 `yxshop/yxshopdev` 源码，也可设置 `YXSHOP_SOURCE_PATH` 指向该目录；单独克隆 VPN 仓库时跨项目测试会跳过，其他测试仍运行。商城还应运行积分回归与生产页面测试。

部署后需实际验收：已有商城用户的跨域登录、两站余额一致、新充值扫码及人工核验、重复核验、套餐兑换和两级菜单。静态构建与隔离测试不能代替真实域名、MySQL、短信和收款验收。

## 表和字段注释补全

本次联动涉及的24张共享及VPN专属表、206个字段均提供中文说明，覆盖表用途、字段含义、关联关系、金额和流量单位、状态值等。完整说明见 [数据库表字段字典](VPN共享数据库表字段说明.md)。注释会写入MySQL的TABLE_COMMENT和COLUMN_COMMENT，数据库管理工具刷新结构后即可查看。

- 尚未执行联动迁移：执行最新版 `sql/002_yxshop_integration.sql`，一次完成业务结构和注释；商城19号SQL为相同副本。
- 已经执行过此前联动迁移：直接在同一商城数据库执行 `sql/003_schema_comments.sql`，仅补注释；商城20号SQL为相同副本，任选一份即可。
- 不需要删除表或重建数据库。003不插入、修改或删除业务记录，也不重复赠送或重置积分；按实际元数据保留字段类型、可空性、默认值、字符集、自增和自动更新时间等属性。
- 脚本会跳过不存在的兼容表或字段，结束时查询并列出范围内仍为空的字段注释；正常现有结构应返回空结果。自行新增而字典未覆盖的字段会在此列出。
- 使用具有ALTER权限的迁移账号，在当前商城数据库完整执行文件。脚本不需要创建存储过程或临时表。执行完成后刷新数据库工具的表结构缓存。

示例：

```bash
mysql -h YOUR_MYSQL_HOST -u YOUR_MIGRATION_USER -p YOUR_EXISTING_MALL_DATABASE < sql/003_schema_comments.sql
```

本轮做了注释覆盖、SQL静态解析及副本一致性检查；未连接实际业务数据库执行。维护字段说明时修改 `sql/schema-comments.json`，运行 `node scripts/generate-schema-comments.mjs` 可重新生成SQL和字典；设置YXSHOP_SOURCE_PATH可指定商城项目的同步目录。
