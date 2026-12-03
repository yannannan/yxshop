# AI增长平台宣传页维护

入口为 `/ai-leads`，继续共用站点导航、账户与语言切换；不增加第二套导航。当前页面采用“总览 → 四类智能体 → 三大市场 → 客户画像 → 协同流程”的纵向结构。

首屏与底部引导以“AI自动化无人贸易运营”为产品方向，说明客户挖掘、内容运营、Email与电话营销、智能建站和客户跟进的衔接；英文对应使用“AI-automated trade operations”。当前能力范围仍由页面体验说明及FAQ明确标示。

- 文案和模块入口：`components/ai-leads-landing.tsx`，`tx(中文,英文)`成对维护。
- 宣传页布局：`app/ai-leads-landing.css`，新增样式使用`al-growth-landing`范围。全站经典/科技材质继续分别由各主题控制。
- 平台元数据：`lib/ai-leads-design.ts`；“全部”展示15个平台，含Amazon、eBay、Instagram及LinkedIn。宣传页与工作台共用该列表、区域归类和本地品牌图标。
- 品牌素材：`public/media/platform-brands/`；来源、格式和许可记录见该目录`ASSETS.md`和`sources.json`。标识只表示业务场景及接入规划，不表示官方合作。
- 实际界面截图：`public/media/ai-leads/workspace/`；5个场景×中英文×两种尺寸，原始截图保存在`sources/`，哈希和裁切记录在`assets.json`。这些来自匿名状态和示例数据。更换截图时同步两种语言，并增加组件中的图像版本参数。
- 获客主入口：`/ai-leads/workspace`；新媒体/营销/建站通过`?agent=social`、`?agent=marketing`、`?agent=website`直达；客户管理通过`?view=customers`直达，线索管理可用`?view=leads`。

这是界面与产品定位调整。真实采集、模型执行、Email自动发送、AI电话外呼、自动发布和账号执行尚未接入。当前预览不扣积分，示例资料与草稿不持久保存；页面已如实说明。

发布时使用正常代码升级流程，无需新增SQL或上传临时目录素材。图片与品牌资产随Git提交。管理端和SEO配置入口沿用既有功能。
