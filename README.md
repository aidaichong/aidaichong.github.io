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

1. 先部署 `ownVerify` 的只读行情导出。接口、数据结构、任务、故障排查见该项目 `docs/export-recharge-market.md`。Web 和任务的 `EXPORT_DATA_DIR` 必须指向相同的非公开目录。给 Web 设置独立的 `RECHARGE_MARKET_API_KEY`，不要使用含有其他数据集权限的总密钥。用 `scripts/run-export-partner-pro-sites-cron.sh recharge-market` 首次生成快照，再配置 `scripts/crontab.example` 中的独立四小时任务。无需数据库迁移。
2. GitHub 仓库 Settings → Pages → Source 选择 GitHub Actions。Actions Secrets 中设置同名 `RECHARGE_MARKET_API_KEY`。不要将值写入文件、命令行参数、构建变量或日志。
3. 首次推送创建 `main` 时自动初始化；若首次部署未完成，可在 `main` 手动运行 **Refresh AI membership prices**，勾选 `first`。仅在初始化时且本站 `/history.json` 返回 404 才创建第一条记录；已有历史则继续使用。后续普通推送或定时任务遇到历史缺失将停止，不会发布离线样本。
4. 后端北京时间 00:32 起每 4 小时生成一次，Actions 在对应小时的 :52 拉取；GitHub 定时触发可能延迟。后续也支持 `main` 推送及手动触发。只部署 `dist/`，不自动提交、不写回 Git 仓库。

## 数据和发布边界

- `npm run sync` 从 `https://www.hvoyai.com/api/exports/v1/recharge-market` 读取 v1 JSON，Bearer 只发给该固定 HTTPS 地址，禁止重定向。该请求只下载预生成的文件，不会触发抓价、记录点击、写数据库或发起交易。若线上域名变更，先确认目标主机、证书和鉴权策略，再改 `scripts/market.mjs`，不要开启自动跟随重定向。
- `npm run build -- --synced` 必须读取同步成功的 `.preview/input.json`。线上在干净的工作区顺序运行两步。密钥仅注入同步步骤。接口失败、必需产品缺失、额外字段、无效价格分布、时间倒退、过期超过 8 小时或历史无法读取时停止发布，保留已上线的版本。
- 本人账号单月代充，排除成品号。每个分组内部按商家取最低月价，再计算分位数；商家数不可跨组相加。金额为人民币，和美区对比使用中位价，绝非支付或成交数据。点击“看报价”在主站打开所选套餐的本人账号商品列表，不直连商家。
- 历史数据只包含日期时间和各产品套餐的中位价。每次读取已部署的 `/history.json`，按北京时间同日替换，保留近 90 个自然日；无数据的日期不补零。首页 14 天走势至少需两个日期，否则展示常见区间。静态站是历史的持久副本，迁移域名或清空 Pages 前应备份此文件。
