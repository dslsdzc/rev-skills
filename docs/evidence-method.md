# 复核方法

## 日志

- 以同一请求 ID 对齐多端记录，用多组记录估计时钟偏差。保留原始时区，分开记事件时间和采集时间。误差区间重叠时不判先后。
- 用已知事件逐段查：源日志 → 采集端 → 索引 → 查询过滤。两个界面共用一个索引，只算一个来源。

[日志字段](https://opentelemetry.io/docs/specs/otel/logs/data-model/) · [时区与偏移](https://datatracker.ietf.org/doc/html/rfc9557)

## 磁盘镜像

封存原件，用工作副本。交接摘要验收到的文件，采集摘要验指定的数据流；漏读范围和补零另查采集日志。扇区号转字节偏移前查逻辑扇区大小，别默认乘 512。

[镜像校验与偏移](../.claude/skills/re-disk-forensics/references/evidence-integrity.md) · [采集规范](https://www.swgde.org/documents/published-complete-listing/17-f-002-2-1/)

## 数据库快照

取同一时点的主文件及所需事务日志，或用数据库提供的一致性备份。在副本上查已知提交的记录。SQLite 主文件单独能打开，但可能漏掉 WAL 中已提交的行；缺 WAL 时不据此判断删除。

[SQLite WAL](https://sqlite.org/wal.html)

## 离线抓包

1. 清除显示过滤，核对采集接口、时间范围和可用的丢包统计。
2. 捕获长度小于原始长度，说明该帧在记录里被截断。上层消息缺段时，只报告抓到的部分；这份抓包不能证明对端没收到。

[抓包指南](https://www.wireshark.org/docs/wsug_html/) · [捕获长度](https://wiki.wireshark.org/snaplen)

## 构建

从生效配置、中间产物到交付物，找功能首次缺失的位置。产物仅字节不同时，先查时间戳、路径和依赖，再测行为。定位回归时用同一入口和判据；构建不了的版本标为不可测，必要时只报提交区间。

[构建环境](https://reproducible-builds.org/docs/env-variations/) · [Git bisect](https://git-scm.com/docs/git-bisect.html)

## 包分发

从报错机器查实际加载路径和版本，再查该版本的包清单。包里缺文件，查打包配置；包里有、运行时却读到旧文件，查版本解析和路径优先级。用同版本、同入口在干净环境复测，原锁文件留着对照。

[包清单](https://docs.npmjs.com/cli/pack/) · [发布版本](https://docs.npmjs.com/cli/view/) · [锁定安装](https://docs.npmjs.com/cli/npm-ci/)
