# AI 代充比价

中文静态站，目标地址 `https://aidaichong.github.io/`。首页按 ChatGPT、Gemini、Claude、Grok 分表，产品页提供规格目录，详情页比较地区、开通方式和用户输入的月价。浏览器不调用私有接口，报价比较和搜索都在本地完成。

## 离线运行

Node.js 22，无第三方运行时依赖。在本仓库根目录：

```sh
npm test
npm run build
python3 -I -m http.server 8088 --bind 127.0.0.1 --directory dist
```

访问 `http://127.0.0.1:8088/`，完成后 Ctrl+C。页面使用站点根路径，不能直接双击 HTML。`dist/` 是可重新生成的目录，不要在里面手动放文件。离线构建读取 `data/market.json`，这是 2026-12-21 16:31（北京时间）公开报价的聚合样本，不是实时接口，也不是线上任务失败时的替代数据。超过 8 小时会显示快照提示。

## 上线顺序

1. 先部署 `ownVerify` 的只读行情导出。接口、数据结构、任务、故障排查见该项目 `docs/export-recharge-market.md`。Web 和任务的 `EXPORT_DATA_DIR` 必须指向相同的非公开目录。Web 和导出任务共用 `EXPORT_DATA_API_KEY`。用 `scripts/run-export-partner-pro-sites-cron.sh recharge-market` 首次生成快照，再配置 `scripts/crontab.example` 中的独立四小时任务。无需数据库迁移。
2. GitHub 仓库 Settings → Pages → Source 选择 GitHub Actions。Actions Repository secrets 只需设置 `EXPORT_DATA_API_KEY`，填写纯密钥值，不含变量名、等号或 `Bearer ` 前缀。若尚未迁移，工作流兼容原行情密钥名 `RECHARGE_MARKET_API_KEY`，只向同步步骤传入一个值。不要将值写入仓库、命令行参数、普通变量或日志。
3. 首次推送创建 `main` 时自动初始化；若首次部署未完成，可在 `main` 手动运行 **Refresh AI membership prices**，勾选 `first`。仅在初始化时且本站 `/history.json` 返回 404 才创建第一条记录；已有历史则继续使用。后续普通推送或定时任务遇到历史缺失将停止，不会发布离线样本。
4. 后端北京时间 00:32 起每 4 小时生成一次，Actions 在对应小时的 :52 拉取；GitHub 定时触发可能延迟。后续也支持 `main` 推送及手动触发。只部署 `dist/`，不自动提交、不写回 Git 仓库。

## 数据和发布边界

- `npm run sync` 从 `https://www.hvoyai.com/api/exports/v1/` 下的 `recharge-market` 和 `recharge-offers` 读取 JSON。Bearer 只发给这两个固定 HTTPS 地址，禁止重定向。若本地密钥文件使用 `EXPORT_DATA_API_KEY=…` 格式，用 `node --env-file=/path/to/private.env scripts/sync.mjs` 运行，勿将整行作为令牌。该请求只下载预生成的文件，不会触发抓价、记录点击、写数据库或发起交易。若线上域名变更，先确认目标主机、证书和鉴权策略，再改 `scripts/market.mjs`，不要开启自动跟随重定向。
- `npm run build -- --synced` 必须读取同步成功的 `.preview/input.json`。线上在干净的工作区顺序运行两步。密钥仅注入同步步骤。接口失败、必需产品缺失、额外字段、无效价格分布、时间倒退、过期超过 8 小时或历史无法读取时停止发布，保留已上线的版本。
- 本人账号单月代充，排除成品号。每个分组内部按商家取最低月价，再计算分位数；商家数不可跨组相加。金额为人民币，和美区对比使用中位价，绝非支付或成交数据。点击“看报价”在主站打开所选套餐的本人账号商品列表，不直连商家。
- 每次读取已部署的 `/history.json`，按北京时间同日替换，保留近 90 个自然日；无数据的日期不补零。首页 14 天走势至少需两个日期，否则展示常见区间。静态站是历史的持久副本，迁移域名或清空 Pages 前应备份此文件。
- V3 在 `medians` 旁新增可选 `official`，以原始 `productKey/planKey` 为键，仅保存当日采用的美区参考价 `us`、已收录最低标价 `floor`、地区 `code` 和来源日期 `date`。无多地区数据时后三项为 `null`。旧数据不回填。旧版严格校验不识别新字段，回滚 UI 时须保留新版历史读取逻辑。

## 可选商品明细

商品明细与行情共用 `EXPORT_DATA_API_KEY`，不需要第二把密钥。若行情正常但商品接口不可用、明细过期或校验失败，仅发布聚合行情，不沿用上次商品。详情页按套餐展示匿名商品，首页的到手价不替换行情最低月价，明细不进入历史记录。

## 官方标价与静态页面

`npm run build -- --synced` 在不带导出密钥的构建步骤中读取 AIPlanMap 公开人民币目录 `https://aiplanmap.github.io/assets/catalog.js`。只对明确的月付套餐映射解析 JSON，不执行远端代码。核对套餐 ID、品牌、页面路径、标价和汇率日期，每个地区取较低渠道；不从另一套美元目录推算人民币。请求失败、日期过旧或某档数据不合要求时，该档只用原有美区参考，缺失时不计算差价。无网络的 `npm run build` 走相同的降级路径。

详情页、套餐对比、分地区报价、购买条件和问答均是可直接访问的静态 HTML。用户输入的价格、选择的地区都只在浏览器内计算。商家报价出站链接携带固定来源 `utm_source=aidaichong.github.io&utm_medium=referral`，不携带查价内容。Gemini Ultra 100 的规范路径为 `/gemini/ai-ultra-100/`，旧链接静态跳转，历史记录键不变。

## Bing 与发布配置

- 可选 GitHub Actions 仓库变量 `BING_SITE_AUTH`：仅填本站 Bing Webmaster Tools 提供的 32 位十六进制验证值。发布后在 Bing 完成验证，并提交 `https://aidaichong.github.io/sitemap.xml`。不需要在仓库中存账户凭据。
- `indexnow-state.txt` 记录公开页面指纹和最近实质变更日。初次发布建立基线；前版不可读取时不批量通知。`lastmod` 按页面维护，导航、搜索结果、通用时间戳与样式变动不触发整站刷新。
- 可选仓库变量 `INDEXNOW_ENABLED=true`：仅在成功部署且线上指纹、公开验证文件都匹配后，向 IndexNow 提交本次新增或变动的规范 URL。不开启时不会提交。通知失败不影响已部署页面，提交不保证收录。
