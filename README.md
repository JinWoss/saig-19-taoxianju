# 陶仙居 · 外卖评价助手

**SAIG 第 19 题　｜　T03 小店与本地生活**

店主每天收到几十条外卖评价。这个工作台把需要优先核实的评价放到一起，按具体问题起草回复，由店主核实后去平台发布。

**[打开在线演示](https://jinwoss.github.io/saig-19-taoxianju/)**　·　[门店版源码](runtime/)　·　[平台接入说明](guide/connectors.txt)　·　[自动化测试](test/review.test.cjs)

![差评列表和回复审核](guide/review.png)

## 评委体验

点击上方「打开在线演示」，或下载本仓库并双击 `docs/index.html` 即可体验。演示使用 50 条模拟评价和本地规则，刷新即重置。请勿输入真实顾客信息或向平台发布模拟内容。

1. 点击 **模拟新差评**。查看顶部提醒、优先处理数量和针对具体问题的回复。
2. 点 **试导入**，粘贴“五星 面里有头发”。检查高星评价中涉及卫生的问题是否进入人工核实流程。
3. 在草稿里输入“加微信返现”。确认复制按钮被禁用。改写草稿后需要重新勾选店主确认。
4. 点 **分类自测** 查看逐条结果。样本含 50 条带星评价和 20 条无星级案例，固定样本成绩不代表真实门店准确率。

![好评亮点与待改进问题](guide/stats.png)

## 门店版

| 模块 | 实现 |
| --- | --- |
| [评价工作台](runtime/index.html) | 多平台导入、分类、草稿审核、申诉与赠券建议、经营复盘 |
| [本机服务](runtime/server.cjs) | SQLite、手机扫码配对、版本冲突检查、本地模型调用 |
| [自动收件](runtime/auto.cjs) | 扫描 XLSX、CSV、TSV、TXT，增量去重、差评优先起草、失败重试 |
| [数据接入](runtime/connectors.cjs) | 抖音餐饮评价查询和标准化服务商取数 |
| [共享规则](runtime/shared.cjs) | 评价解析、分档、敏感信息处理和回复检查 |

演示页不调用 AI 或平台接口。门店版可在本机运行模型。抖音官方查询需要商家应用授权，其余平台需授权服务商按约定格式提供数据。未用真实商家账号联调。工具不自动发布回复，登记状态由店主确认。

## 运行源码

在仓库根目录使用 Node.js 24 运行，无需安装 npm 依赖。

```sh
node --test test/review.test.cjs
node runtime/server.cjs
```

在本机打开 [模拟空间](http://127.0.0.1:19319/?space=demo) 或 [门店工作台](http://127.0.0.1:19319/)。若电脑已有安装包服务，请先停止原服务，避免端口冲突。启动后在本机创建门店数据和自动收件箱目录。

- **局域网协作**　源码默认仅监听本机。Windows PowerShell 下先执行 `$env:TXJ_LAN='1'` 再启动服务，电脑端可扫码配对。仅在可信内网使用，禁止将未加密的服务端口暴露到公网。
- **本地 AI**　可选。将 [llama.cpp Windows CPU x64](https://github.com/ggml-org/llama.cpp/releases/tag/b13435) 的服务端程序及配套 DLL 解压到 `runtime/ai/`，将 [Qwen2.5-1.5B-Instruct-GGUF](https://www.modelscope.cn/models/Qwen/Qwen2.5-1.5B-Instruct-GGUF) 的 Q4_K_M 模型放在同一目录并命名为 `model.gguf`，重启服务。没有模型时可使用规则草稿。
- **数据保护**　先对评价脱敏。只导入有权处理的文件。接口凭证保存在服务器本地，妥善保管数据目录。所有生成结果均需人工复核。
- **可复现演示**　运行 `node demo.cjs` 从门店版界面重新生成静态演示页。

[导入表头](guide/reviews.csv)　·　[二维码组件许可](guide/third-party.txt)　·　[XML 解析组件许可](runtime/xml/LICENSE)

