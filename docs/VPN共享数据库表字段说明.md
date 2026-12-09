# 共享账户、积分与VPN数据库表及字段说明

注释来源：`sql/schema-comments.json`。新建表及已建表补注释脚本均由同一份字典生成。

## vpn_user_profiles

VPN用户业务扩展；复用商城users账户，不保存独立登录凭据

| 字段 | 说明 |
| --- | --- |
| `user_id` | 商城用户ID；关联users.id，也是本表主键 |
| `referral_code` | VPN邀请码；随机生成且全站唯一 |
| `referred_by` | 推荐人的商城用户ID；无推荐人时为空 |
| `trial_claimed` | 试用领取标记；0未领取，1已领取 |
| `created_at` | 扩展资料创建时间；UTC时间 |

## vpn_sessions

VPN独立域名登录会话；只保存令牌哈希

| 字段 | 说明 |
| --- | --- |
| `token_hash` | 会话令牌的SHA-256哈希；不保存原始Cookie令牌 |
| `user_id` | 登录用户ID；关联用户主表 |
| `expires_at` | 会话到期时间；UTC时间，到期后不可登录 |
| `created_at` | 会话签发时间；UTC时间 |

## vpn_plans

VPN订阅套餐及现金、共享积分兑换价格配置

| 字段 | 说明 |
| --- | --- |
| `id` | 套餐ID；自增主键 |
| `slug` | 套餐唯一英文标识；例如starter或trial |
| `name` | 套餐显示名称 |
| `price_cents` | 现金售价；单位人民币分，100分等于1元 |
| `points_price` | 共享积分兑换价格；0表示关闭积分兑换 |
| `duration_days` | 权益有效时长；单位天，试用的实际截止时间单独设置 |
| `traffic_bytes` | 套餐原始流量额度；单位字节，1GiB等于1073741824字节 |
| `device_limit` | 声明的设备额度；当前不代表已实现并发强制限制 |
| `can_carry` | 剩余原始流量继承开关；0不允许，1允许 |
| `is_trial` | 是否为试用套餐；0正式套餐，1试用套餐 |
| `active` | 套餐上架状态；0停用，1启用 |
| `description` | 套餐介绍及运营说明 |
| `sort_order` | 展示排序值；数字越小越靠前 |
| `created_at` | 套餐创建时间；UTC时间 |

## vpn_orders

VPN套餐购买与积分兑换订单；积分充值订单使用商城orders表

| 字段 | 说明 |
| --- | --- |
| `id` | VPN订单UUID；积分兑换同时作为幂等任务编号 |
| `user_id` | 购买用户ID；关联用户主表 |
| `plan_id` | 订购套餐ID；关联vpn_plans.id |
| `amount_cents` | 本单现金金额快照；单位人民币分，积分兑换为0 |
| `status` | 订单状态；pending待核验，paid已开通，rejected已拒绝，cancelled已取消 |
| `payment_method` | 支付方式；manual人工核验，points共享积分兑换 |
| `points_spent` | 本单实际消耗的共享积分数量；现金订单为0 |
| `receipt_reference` | 人工核验凭据或收款参考编号 |
| `paid_at` | 收款核验或积分兑换完成时间；UTC时间 |
| `reviewed_by` | 核验管理员用户ID；自动积分兑换时可为空 |
| `created_at` | 订单创建时间；UTC时间 |

## vpn_subscriptions

VPN用户权益队列；保存独立原始流量和一次性继承流量

| 字段 | 说明 |
| --- | --- |
| `id` | 订阅权益ID；自增主键 |
| `user_id` | 权益所属用户ID；关联用户主表 |
| `plan_id` | 权益来源套餐ID；关联vpn_plans.id |
| `order_id` | 来源VPN订单UUID；试用时可为空，同一订单仅生成一份权益 |
| `status` | 权益状态；queued排队，active生效中，expired到期或用尽 |
| `duration_days` | 下单时的有效天数快照 |
| `base_bytes` | 原始流量额度快照；单位字节 |
| `inherited_bytes` | 从前一套餐继承的原始剩余流量；单位字节，不再次继承 |
| `used_bytes` | 当前累计已使用流量；单位字节，继承部分优先消耗 |
| `can_carry` | 本份权益的流量继承规则快照；0关闭，1允许 |
| `starts_at` | 权益实际开始时间；UTC时间，排队中为空 |
| `expires_at` | 权益实际到期时间；UTC时间，试用可按小时设置 |
| `created_at` | 权益入队或创建时间；UTC时间 |

## vpn_subscription_tokens

VPN客户端订阅地址访问令牌；每个用户仅保留当前令牌哈希

| 字段 | 说明 |
| --- | --- |
| `token_hash` | 订阅访问令牌的SHA-256哈希；原始链接仅签发时展示 |
| `user_id` | 订阅地址所属用户ID；同一用户唯一 |
| `created_at` | 当前订阅令牌签发或轮换时间；UTC时间 |
| `revoked_at` | 令牌撤销时间；为空表示未撤销 |

## vpn_nodes

VPN订阅可下发的授权代理节点配置

| 字段 | 说明 |
| --- | --- |
| `id` | 节点ID；自增主键 |
| `name` | 客户端展示的节点名称 |
| `country` | 节点国家或地区名称 |
| `server` | 代理服务器域名或IP地址 |
| `port` | 代理监听端口；取值1至65535 |
| `protocol` | 代理协议；http或socks5 |
| `upstream_username` | 上游认证用户名预留字段；当前后台只配置无认证节点 |
| `upstream_password` | 上游认证密码预留字段；当前后台不接收或写入代理密码 |
| `enabled` | 节点启用状态；0停用，1允许下发 |
| `sort_order` | 节点展示排序；数字越小越靠前 |
| `created_at` | 节点配置创建时间；UTC时间 |

## vpn_usage_events

可信节点流量上报事件；按事件编号去重，防止重复计费

| 字段 | 说明 |
| --- | --- |
| `event_id` | 流量事件唯一编号；由可信上报端生成，用于幂等去重 |
| `subscription_id` | 本次流量计入的订阅权益ID；关联vpn_subscriptions.id |
| `node_id` | 流量来源节点ID；兼容历史记录可为空 |
| `delta_bytes` | 本次新增使用流量；单位字节，必须为正数 |
| `created_at` | 服务器接收并记录事件的时间；UTC时间 |

## vpn_referral_credits

VPN现金套餐订单返佣账簿；不等同于共享积分钱包或实际提现

| 字段 | 说明 |
| --- | --- |
| `id` | 返佣记录ID；自增主键 |
| `referrer_id` | 推荐人用户ID；关联用户主表 |
| `referred_user_id` | 被推荐购买者的用户ID |
| `order_id` | 返佣来源VPN订单UUID；每笔订单仅记账一次 |
| `commission_bps` | 返佣比例；单位基点，10000表示100%，1000表示10% |
| `commission_cents` | 返佣金额；单位人民币分，计算后向下取整 |
| `status` | 账簿状态；accrued待结算，approved待支付，paid已支付，reversed已冲回 |
| `created_at` | 返佣入账时间；UTC时间 |

## vpn_audit

VPN后台管理与订单核验操作审计记录

| 字段 | 说明 |
| --- | --- |
| `id` | 审计记录ID；自增主键 |
| `actor_id` | 操作管理员用户ID；系统操作可为空 |
| `action` | 操作代码；例如order.approve或set-plan-points |
| `target_type` | 被操作对象类型；例如order或admin |
| `target_id` | 被操作对象的业务编号 |
| `description` | 补充审计说明；不得写入密码或完整订阅令牌 |
| `created_at` | 审计事件发生时间；UTC时间 |

## yxshop_sso_codes

宇星商城向VPN签发的一次性跨域登录授权码

| 字段 | 说明 |
| --- | --- |
| `code_hash` | 一次性授权码的SHA-256哈希；不保存原始授权码 |
| `user_id` | 授权登录的商城用户ID；关联users.id |
| `client_id` | 允许交换授权码的客户端标识 |
| `redirect_uri` | 本次登录的完整回调地址；必须与服务器白名单完全一致 |
| `code_challenge` | PKCE的S256挑战值；与VPN保存的验证器绑定 |
| `expires_at` | 授权码到期时间；UTC的ISO字符串，签发后90秒失效 |
| `consumed_at` | 授权码成功消费时间；为空表示尚未消费 |
| `created_at` | 授权码创建时间；UTC的ISO字符串 |

## users

宇星商城与VPN共用账户主表；手机号唯一，用户ID跨站一致

| 字段 | 说明 |
| --- | --- |
| `id` | 共享用户ID；自增主键，两站业务均引用此ID |
| `phone` | 登录手机号；唯一标识，不在VPN重复注册账户 |
| `email` | 用户联系或订单邮箱 |
| `status` | 账户状态；active正常，disabled停用 |
| `permission_type` | 身份代码；10001普通用户，10002超级管理员，10003技术人员 |
| `permission_type_name` | 身份显示名称；与permission_type对应 |
| `created_at` | 账户注册时间；商城格式的时间字符串 |

## yxshop_user_profiles

共享账户个人资料；昵称及头像与账户主表分开保存

| 字段 | 说明 |
| --- | --- |
| `user_id` | 共享用户ID；关联users.id |
| `nickname` | 用户昵称 |
| `avatar_data` | 头像图像数据；按实际商城格式保存 |
| `avatar_mime` | 头像MIME类型 |
| `avatar_version` | 头像缓存版本标识 |
| `created_at` | 资料创建时间 |
| `updated_at` | 资料最后更新时间 |

## yxshop_login_verification_codes

商城手机号登录验证码记录；用于原商城登录，不对VPN提供验证码

| 字段 | 说明 |
| --- | --- |
| `phone` | 接收登录验证码的手机号；主键 |
| `code_hash` | 验证码的HMAC-SHA256哈希；不保存明文验证码 |
| `expires_at` | 验证码到期时间；UTC的ISO字符串 |
| `sent_at` | 最近发送时间；用于重发频率限制 |
| `channel` | 发送渠道；sms真实短信，fallback仅开发环境演示 |

## points_wallets

商城与VPN共用积分钱包；每个用户仅有一个总余额

| 字段 | 说明 |
| --- | --- |
| `user_id` | 共享用户ID；关联users.id，也是钱包主键 |
| `balance` | 当前可用共享积分；两站充值和消费共同增减此余额 |
| `created_at` | 钱包初始化时间 |
| `updated_at` | 钱包余额最后更新时间 |

## points_ledger

商城与VPN共用积分流水；唯一操作号保证赠送、充值及扣费幂等

| 字段 | 说明 |
| --- | --- |
| `operation_id` | 全局唯一账务操作号；welcome赠送，recharge充值，vpn前缀为VPN消费 |
| `user_id` | 共享用户ID；关联users.id |
| `kind` | 流水类型；welcome初始赠送，recharge充值到账，consume积分消费 |
| `delta` | 积分变动数量；正数增加，负数扣减 |
| `balance_after` | 本次变动后的共享钱包余额 |
| `product_id` | 关联商城商品或工具ID；VPN套餐兑换可为空 |
| `order_id` | 关联订单编号；充值关联orders.id，VPN兑换使用vpn前缀引用 |
| `created_at` | 流水入账时间；实际账务事件发生时间 |

## products

商城商品、工具及两站积分充值套餐主表；积分套餐按来源区分运营

| 字段 | 说明 |
| --- | --- |
| `id` | 商品或充值套餐ID；自增主键 |
| `name` | 商品或充值套餐名称 |
| `category` | 一级业务分类 |
| `subcategory` | 商品子分类 |
| `price` | 人民币售价；单位元，保留两位小数 |
| `cost_price` | 成本价格；单位人民币元 |
| `old_price` | 展示用原价；单位人民币元 |
| `billing_cycle` | 计费周期；once一次性，times按次，day或week或month或year为时长套餐 |
| `attributes_json` | 商品属性列表；JSON文本 |
| `description` | 商品或套餐摘要说明 |
| `detail` | 商品或套餐详细介绍 |
| `tag` | 前台展示标签 |
| `tone` | 展示主题或色调标识 |
| `initial` | 商品图标缺省文字或首字标识 |
| `cover_image` | 商品封面图片地址或数据 |
| `detail_image` | 商品详情图片地址或数据 |
| `status` | 上下架状态；active上架，inactive下架，closed关闭 |
| `stock` | 可售库存数量 |
| `sort_order` | 展示排序值；数字越小越靠前 |
| `updated_at` | 商品信息最后更新时间 |
| `product_type` | 业务类型；digital数字商品，tool工具，points积分充值套餐 |
| `tool_slug` | 工具或系统商品唯一英文标识 |
| `tool_url` | 工具实际使用入口；公共查询不应泄露受限入口 |
| `tool_charge_type` | 工具收费方式；free免费，paid套餐，points积分，pending待配置 |
| `tool_plans_json` | 工具分周期价格配置；JSON文本 |
| `tool_points_cost` | 工具成功处理一次所需的共享积分 |
| `points_amount` | 购买本充值套餐到账的积分数量；下单后另存订单快照 |
| `seo_title` | 商品独立页面SEO标题 |
| `seo_description` | 商品独立页面SEO描述 |
| `points_channel` | 积分充值运营来源；mall商城，vpn为VPN；仅区分套餐来源，不划分钱包 |

## orders

商城公共交易与共享积分充值订单；VPN充值在此表保留下单快照

| 字段 | 说明 |
| --- | --- |
| `id` | 商城公共订单编号；VPN充值使用VP前缀 |
| `user_id` | 购买用户ID；关联users.id |
| `product_id` | 商品或积分充值套餐ID；关联products.id |
| `credential_id` | 分配的账号或卡密ID；积分充值不使用 |
| `amount` | 本单实付金额快照；单位人民币元，保留两位小数 |
| `status` | 订单状态；pending待核验，paid已支付，pending_delivery待交付，delivered已交付或积分已到账，closed关闭 |
| `delivery_content` | 数字商品人工交付内容；积分充值为空 |
| `recharge_json` | 特定会员充值业务的用户提交资料；与积分充值到账逻辑不同 |
| `created_at` | 订单创建时间 |
| `delivered_at` | 交付完成或积分充值到账时间 |
| `updated_at` | 订单最后更新时间 |
| `tool_plan_key` | 工具套餐的唯一选项标识快照 |
| `tool_plan_name` | 工具套餐名称快照 |
| `tool_billing_cycle` | 工具计费周期快照 |
| `tool_paid_at` | 工具付款核验与权益起算时间 |
| `tool_uses_remaining` | 本工具订单剩余使用次数 |
| `points_amount` | 本充值订单应到账的积分快照；不受后续套餐改价影响 |
| `points_channel` | 充值订单来源；mall商城，vpn为VPN；到账统一写共享钱包 |

## payment_qrs

商城与VPN充值收款码；按商品、支付方式与订单金额匹配

| 字段 | 说明 |
| --- | --- |
| `id` | 收款码记录ID；自增主键 |
| `product_id` | 所属商品或充值套餐ID；关联products.id |
| `name` | 收款码配置名称 |
| `type` | 支付方式；wechat微信，alipay支付宝 |
| `amount` | 此收款码对应的人民币金额；单位元，必须匹配订单金额 |
| `image_url` | 收款二维码图片地址或图像数据 |
| `status` | 收款码状态；active启用，inactive停用 |

## sys_menu

商城后台菜单与功能组件配置；包含商城积分及VPN积分子菜单

| 字段 | 说明 |
| --- | --- |
| `id` | 菜单ID；自增主键 |
| `parent_id` | 父菜单ID；一级菜单为空 |
| `menu_code` | 菜单或权限唯一代码 |
| `menu_name` | 后台显示的菜单名称 |
| `component_key` | 前端管理组件标识；目录通常为空 |
| `icon` | 菜单图标标识或文字 |
| `menu_type` | 菜单类型；directory目录，menu功能页面 |
| `sort_order` | 同级菜单排序值；数字越小越靠前 |
| `visible` | 菜单可见性；0隐藏，1显示 |
| `status` | 菜单状态；active启用，disabled停用 |
| `created_at` | 菜单创建时间 |
| `updated_at` | 菜单最后更新时间 |

## sys_role

商城后台角色定义；共用账户身份控制可访问的后台范围

| 字段 | 说明 |
| --- | --- |
| `id` | 角色ID；自增主键 |
| `role_code` | 角色唯一代码；super_admin为超级管理员 |
| `role_name` | 角色显示名称 |
| `description` | 角色职责或用途说明 |
| `status` | 角色状态；active启用，disabled停用 |
| `created_at` | 角色创建时间 |
| `updated_at` | 角色最后更新时间 |

## sys_role_menu

后台角色与菜单权限关联；组合主键防止重复授权

| 字段 | 说明 |
| --- | --- |
| `role_id` | 角色ID；关联sys_role.id |
| `menu_id` | 菜单ID；关联sys_menu.id |

## sys_admin_user

商城后台管理员资料；实际入口身份以共享users权限为准

| 字段 | 说明 |
| --- | --- |
| `id` | 后台管理员资料ID；自增主键 |
| `username` | 管理员用户名；当前与共享账户手机号对应 |
| `display_name` | 管理员显示名称 |
| `password_hash` | 历史管理员密码哈希字段；当前共享手机号登录不依赖此字段 |
| `status` | 管理员资料状态；active正常，disabled停用 |
| `created_at` | 管理员资料创建时间 |
| `updated_at` | 管理员资料最后更新时间 |

## sys_admin_user_role

后台管理员资料与角色关联；不替代共享账户的身份校验

| 字段 | 说明 |
| --- | --- |
| `admin_user_id` | 后台管理员资料ID；关联sys_admin_user.id |
| `role_id` | 后台角色ID；关联sys_role.id |
