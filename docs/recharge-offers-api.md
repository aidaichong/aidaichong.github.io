# Hvoy AI 有货商品与到手价导出接口（v1）

**状态：待实现的接口约定。** 本文供 Hvoy AI 后端开发与 AI 代充比价站联调使用，示例均为模拟数据，不代表线上报价或接口已可用。

**第一版只需新增 `GET /api/exports/v1/recharge-offers`。** 按套餐提供有货商家总数、有货报价总数和最多 20 条代表性报价。现有 `recharge-market` 接口、字段和统计范围保持不变。商品定位跳转是可选增强，不阻塞第一版。

## 1. 请求与快照

```http
GET /api/exports/v1/recharge-offers HTTP/1.1
Host: www.hvoyai.com
Accept: application/json
Authorization: Bearer <只读令牌>
```

- 仅 HTTPS，无请求体、查询参数或分页。一次返回所有已支持产品和套餐。成功返回 `200 OK`、`Content-Type: application/json; charset=utf-8`。
- 沿用现有 Bearer 鉴权机制。仅在已获该数据集读取权限时复用现有令牌，否则单独签发只读令牌。仅构建端调用，禁止将令牌放入 URL、日志、仓库或静态产物；请求不跟随重定向。
- 每 4 小时与 `recharge-market` 同批生成，优先共用 `generatedAt`。按下文规则筛选、统计、截取、校验后原子替换上一份快照。GET 只读预生成文件，不触发抓价、库存查询、点击统计或交易。
- 快照仅含可公开展示的信息。字段采用白名单；不返回内部商家 ID、内部商品 ID、购买链接、联系方式、账号、凭证、订单或用户数据。`planId` 仅使用现有接口已公开的套餐标识。

## 2. 成功响应示例

以下是仅覆盖两个套餐的完整示例，分别演示额外收费、明确免手续费、手续费未知和无货。生产环境须遍历现有行情中的全部套餐。

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-31T12:32:02.301Z",
  "currency": "CNY",
  "products": [
    {
      "productKey": "chatgpt",
      "plans": [
        {
          "planId": "101",
          "planKey": "plus-monthly",
          "planName": "ChatGPT Plus",
          "inStockVendorCount": 3,
          "inStockOfferCount": 3,
          "offers": [
            {
              "publicOfferId": "of_8f3a21",
              "vendorName": "示例商家 A",
              "title": "ChatGPT Plus 菲律宾区本人账号月付",
              "regionCode": "PH",
              "regionName": "菲律宾",
              "fulfillmentMode": "redeem_code",
              "priceCny": 108.90,
              "feeCny": 1.10,
              "finalPriceCny": 110.00,
              "feeIncluded": true,
              "paymentMethod": "alipay",
              "inStock": true,
              "durationDays": 30,
              "warrantyDays": 30,
              "minQuantity": 1,
              "isFirstPurchaseOnly": false,
              "supportsRenewal": true,
              "checkedAt": "2026-12-31T12:15:00.000Z"
            },
            {
              "publicOfferId": "of_71bc22",
              "vendorName": "示例商家 B",
              "title": "ChatGPT Plus 美国区代付月卡",
              "regionCode": "US",
              "regionName": "美国",
              "fulfillmentMode": "payment_link",
              "priceCny": 125.00,
              "feeCny": 0,
              "finalPriceCny": 125.00,
              "feeIncluded": true,
              "paymentMethod": "wechat",
              "inStock": true,
              "durationDays": null,
              "warrantyDays": 7,
              "minQuantity": 1,
              "isFirstPurchaseOnly": null,
              "supportsRenewal": true,
              "checkedAt": "2026-12-31T12:20:00.000Z"
            },
            {
              "publicOfferId": "of_d93140",
              "vendorName": null,
              "title": "ChatGPT Plus 本人账号单月续费",
              "regionCode": "",
              "regionName": "未标注",
              "fulfillmentMode": "unknown",
              "priceCny": 100.00,
              "feeCny": null,
              "finalPriceCny": null,
              "feeIncluded": false,
              "paymentMethod": null,
              "inStock": true,
              "durationDays": null,
              "warrantyDays": null,
              "minQuantity": null,
              "isFirstPurchaseOnly": null,
              "supportsRenewal": null,
              "checkedAt": "2026-12-31T12:25:00.000Z"
            }
          ]
        },
        {
          "planId": "102",
          "planKey": "go-monthly",
          "planName": "ChatGPT Go",
          "inStockVendorCount": 0,
          "inStockOfferCount": 0,
          "offers": []
        }
      ]
    }
  ]
}
```

## 3. 字段契约

所有示例字段均保留键名。允许 `null` 的字段暂时没有数据时填 `null`，无需为第一版额外采集。禁止用字符串 `"null"`、空字符串、`0` 或 `false` 代替未知值；唯一的空字符串约定是未标注的 `regionCode`。所有时间为 UTC ISO 8601，精确到毫秒，后缀 `Z`。金额为人民币元的 JSON 数字，最多两位小数。

### 根对象、产品与套餐

| 字段 | 类型 | 约束 |
|---|---|---|
| `schemaVersion` | integer | 固定 `1` |
| `generatedAt` | string | 本批快照生成时间，不是 HTTP 请求时间 |
| `currency` | string | 固定 `CNY` |
| `products` | array | 每个产品一项，`productKey` 不重复 |
| `products[].productKey` | string | 与 `recharge-market` 一致，如 `chatgpt`、`claude`、`gemini`、`grok-x` |
| `products[].plans` | array | 覆盖该产品的全部套餐，无货也返回套餐对象 |
| `planId` | string | 与行情接口一致的正整数字符串，不转为 JSON 数字 |
| `planKey` | string | 产品内唯一。使用原始键，不使用前端改写后的 URL 路径 |
| `planName` | string | 与行情接口一致的公开套餐名称 |
| `inStockVendorCount` | integer | 符合条件的不同商家数，截取前统计，非负 |
| `inStockOfferCount` | integer | 符合条件的不同商品报价数，截取前统计，非负 |
| `offers` | array | 按第 5 节选取，长度为 `min(20, inStockOfferCount)` |

两接口按 `productKey + planKey` 关联，`planId` 再做一致性检查。例如 Gemini Ultra 100 继续使用 `gemini` + `web-v1-ai-ultra-100`，不能从本站地址 `/gemini/ai-ultra-100/` 反推接口键。

### `offers[]` 商品报价

| 字段 | 类型 | 约束 |
|---|---|---|
| `publicOfferId` | string | 可公开、跨快照稳定、全局唯一的不透明商品标识，建议匹配 `^[A-Za-z0-9_-]{1,80}$`。同一商品改价时不换 ID |
| `vendorName` | string / null | 允许公开的商家名称；没有公开授权则为 `null`，不要用内部 ID 代替 |
| `title` | string | 清洗后的非空商品标题，纯文本，不含 HTML、链接、联系方式或凭证 |
| `regionCode` | string | 商家标注的 ISO 3166-1 两位大写地区代码；未标注为 `""`，不能默认填 `US` |
| `regionName` | string | 对应中文地区名；代码为空时固定为 `未标注` |
| `fulfillmentMode` | string | 见下方枚举，不清楚时为 `unknown` |
| `priceCny` | number | 单件、单月公开标价，必须大于零 |
| `feeCny` | number / null | 标价之外需另外支付的全部必付费用，非负；无法确认时为 `null` |
| `finalPriceCny` | number / null | 可确认的单件应付总额；无法确认时为 `null` |
| `feeIncluded` | boolean | `true` 表示最终金额已包含全部必付费用，不表示原始标价已含费 |
| `paymentMethod` | string / null | 与该价格对应的付款方式，如 `alipay`、`wechat`、`card`；未知为 `null` |
| `inStock` | boolean | 返回的每条报价必须为 `true`；缺货或库存未知不入选 |
| `durationDays` | integer / null | 明确约定的有效天数，正整数；只写自然月时为 `null`，不强填 30 |
| `warrantyDays` | integer / null | 明确的质保天数，非负；`0` 表示明确无质保，`null` 表示未说明 |
| `minQuantity` | integer / null | 最低起购件数；第一版只允许 `1` 或未知 `null` |
| `isFirstPurchaseOnly` | boolean / null | 是否仅限首次购买。第一版排除已知为 `true` 的报价；未知不等于老用户可买 |
| `supportsRenewal` | boolean / null | 是否支持原账号续费；`false` 表示明确不支持，`null` 表示未知 |
| `checkedAt` | string | 最后一次实际核验价格及库存的时间，不得晚于 `generatedAt`；不能拿导出时间代填 |

`fulfillmentMode` 沿用 `recharge-market`：

| 值 | 展示含义 |
|---|---|
| `redeem_code` | 卡密兑换 |
| `payment_link` | 代付链接 |
| `session_token` | 需登录凭证 |
| `account_id` | 需账号 ID |
| `account_password` | 需账号密码 |
| `unknown` | 商家未说明 |

只导出方式枚举，绝不导出实际卡密、支付链接、密码、Token、Cookie 或账号内容。

## 4. 到手价口径

按普通用户购买 **1 件本人账号单月会员** 计算，不使用新用户资格、满减、多件折扣、会员专享券或额外充值返利。多个支付渠道可用时，在可确认的普通渠道中选单件应付总额最低的一个，保留对应的 `paymentMethod`。同一商品不能按支付方式重复计数。

金额应使用整数分或定点小数计算，按平台真实结算规则确定手续费后再相加。已计入标价的费用不能重复加收。

| 情况 | `priceCny` | `feeCny` | `finalPriceCny` | `feeIncluded` | 站点展示 |
|---|---:|---:|---:|---|---|
| 另付 2 元 | 100 | 2 | 102 | `true` | 到手 ¥102.00 |
| 明确无额外必付费用 | 100 | 0 | 100 | `true` | 到手 ¥100.00 |
| 任一必付费用无法确定 | 100 | `null` | `null` | `false` | ¥100.00 起，手续费待确认 |

只有上表两种已确认情况能参与最低到手价计算。`feeIncluded=true` 时，按分校验 `finalPriceCny = priceCny + feeCny`；为 `false` 时两个金额字段 `feeCny`、`finalPriceCny` 必须同时为 `null`。不得把未知手续费当作零。若整档均未确认，仍可返回标价，但不能宣称有最低到手价。

## 5. 后端筛选与 Top 20 规则

### 5.1 先筛选，再计算总数

1. 按 `publicOfferId` 去重，同一商品先取最近核验的状态，再执行以下筛选。若最新核验已下架或缺货，不得回退到旧的有货记录。商家去重在后端按内部稳定标识完成，不依赖名称，不导出该标识。
2. 仅保留本人账号单月开通或续费。排除成品号、共享账号、团队席位、拼车、试用、短效号、年付折算和已知仅限首购的商品。
3. 仅保留有效上架、已确认有货、正价、未要求多件起购的报价。无法确认可公开展示、缺少实际核验时间的商品不入选。第一版建议以 `generatedAt - checkedAt ≤ 24 小时` 为商品有效窗口，和下方整批快照的 8 小时限制分开计算。
4. 对全部合格商品计算 `inStockVendorCount` 和 `inStockOfferCount`，再截取代表性报价。两者不等同于 `recharge-market` 的商家数、报价数，也不能用 Top 20 重新算市场中位价。

### 5.2 确定排序与代表性样本

统一排序键：**已确认到手价优先 → 到手价升序（未知组按标价升序）→ `checkedAt` 降序 → `publicOfferId` 字典序升序**。先对每个套餐排序，再依次选取：

1. 前 10 条不同商家的最低报价，每家最多一条。
2. 再选最多 5 条尚未覆盖的已标注地区的代表报价，每个地区取一条，跳过空代码。
3. 再选最多 5 条尚未覆盖的已知开通方式的代表报价，每种取一条，跳过 `unknown`。
4. 全程按 `publicOfferId` 去重。未满 20 条时优先补未出现商家的报价，再按统一顺序补其余商品。最终对已选报价再按统一排序键排列。

无合格商品时返回两个计数均为 `0` 且 `offers: []`。接口故障、抓取失败不能伪装成全部无货。

## 6. 错误处理与前端降级

| HTTP 状态 | 含义 |
|---|---|
| `200` | 已返回有效快照，单个套餐允许无货 |
| `401` | 未提供或提供了无效的 Bearer 令牌 |
| `403` | 有效令牌未获此数据集权限 |
| `503` | 尚无可用快照，或最后一次成功快照已经过期 |

错误体沿用 Hvoy AI 现有导出接口的错误格式，不返回内部堆栈、密钥或文件路径。生成失败时可继续提供未过期的上一份完整快照，保留它原本的 `generatedAt`。

比价站独立读取两份快照。商品明细接口超时、非 200、格式异常、快照超过 8 小时或时间超前超过 5 分钟时，隐藏商品明细，不阻塞已验证的聚合行情发布。套餐无法匹配或 `planId` 不一致时跳过该档，不按名称猜测。展示商品时注明核验时间，库存和金额以最终结算页为准。

## 7. 可选增强：Hvoy AI 商品定位

第一版可以继续使用现有套餐列表链接。若主站支持 `offer` 参数，再启用单条商品定位：

```text
https://www.hvoyai.com/official-plans/chatgpt/recharge/?plan=101&form=recharge&offer=of_8f3a21
```

`offer` 为 URL 编码后的 `publicOfferId`。主站校验该商品属于当前产品与套餐后，定位并高亮商品；已下架、缺货或标识不匹配时提示失效，保留同套餐其他报价。无需返回商家直购链接，不自动下单。

## 8. 联调与验收清单

- [ ] 无令牌返回 401，无数据集权限返回 403；成功请求只读取快照，不触发业务操作。
- [ ] `productKey`、`planKey`、`planId` 与 `recharge-market` 对齐；旧接口字段保持原样。
- [ ] 示例中的 ¥110、¥125 排在未确认手续费的 ¥100 标价之前；未知费用不参与最低到手价计算。
- [ ] 同一商家的多个商品只计一个商家，同一商品多个支付方式只计一条报价。
- [ ] 用超过 20 条合格报价的套餐验证：计数取全量、样本最多 20 条、无重复商品、相同输入排序稳定。
- [ ] 无货套餐保留空数组；停售、过期、限定首购、多件起购及非本人单月商品均未混入。
- [ ] 检查返回字段和标题未包含非公开信息。提供一份脱敏样例、接口是否已开通的说明，以及是否支持 `offer` 定位即可联调；不要通过文档或聊天传递密钥。
