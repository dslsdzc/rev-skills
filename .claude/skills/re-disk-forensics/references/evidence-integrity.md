# 镜像接收、校验与扇区单位

## 接收镜像时先核对哈希对象

- 从采集记录确认参考摘要覆盖的对象：源数据流、单个文件、容器分卷或完整数据集。不要把 E01 容器文件的哈希直接与原始数据流的哈希比较；容器数据用对应验证工具检查，容器文件本身的 SHA-256 用于交接复核。
- 用采集时或可信交接时记录的参考值验证接收物，再建立并验证只读工作副本。没有先前的参考值时，当前计算的值是接收基线，不证明它与原始介质一致。
- 读错、跳过范围或补零要单独记录。镜像能打开、摘要后来稳定，都不能证明采集没有丢数据。例如 GNU `dd` 的 `conv=noerror,sync` 会继续处理读错并以零补齐输入块；不能把这些字节当作源数据，也不能把该参数当作完整性验证。

- GNU ddrescue 遇到读错不会主动清零，也不会默认截短已有输出。保留与该镜像同一次采集的 mapfile，区分已读、未尝试与坏区；输出若曾被复用，未恢复范围甚至可能保有旧字节。交接时把镜像与 mapfile 分别验摘要，别用镜像可读或非零替代读区覆盖率。见 [GNU ddrescue 手册](https://www.gnu.org/software/ddrescue/manual/ddrescue_manual.html)。

以下只复核已存在的普通文件，不访问设备。对已验证的单文件 raw 镜像：

```sh
# 在封存目录之外创建工作副本；文件名仅为示例。
cp sealed/evidence.dd evidence.dd
# 清单中的参考值必须来自可信采集或交接记录，不是现场用待验证副本算出来的。
sha256sum --check --strict trusted.sha256
```

清单须包含工作副本相对于当前目录的路径。分析前后用同一份清单复核；若校验失败，先保留两者和日志，不覆盖原件或改参考摘要。上述 GNU 命令与镜像容器自身的验证是两件事。

- **整批交接校验**：先审可信清单中的路径和应交付文件数，确认都在工作目录内再校验。`--strict` 让 GNU 校验器在遇到格式错误时返回失败；不要用 `--ignore-missing` 掩盖漏交，也不要把少数文件通过当作清单覆盖齐全。见 [GNU 校验选项](https://www.gnu.org/software/coreutils/manual/html_node/cksum-common-options.html)。
- **稀疏镜像大小**：GNU `stat -c '%s %b %B' evidence.dd` 分别给逻辑字节数、已分配块数、块单位；稀疏副本占用空间可变，孔洞读取为零。对照的是逻辑长度与逻辑字节流摘要；若采集报告另标未读范围，摘要相同也不能证明那些零来自源盘。见 [GNU stat](https://www.gnu.org/software/coreutils/manual/html_node/stat-invocation.html)。

### 稀疏镜像的复制与交接

- **复制前按逻辑长度预留空间。** 目标文件系统或传输工具不保留孔洞时，副本可能占满整个逻辑长度。GNU `cp --reflink=never --sparse=always -- 原件.dd 工作副本.dd` 可在支持稀疏文件的目标上把足够长的零段存成孔洞；源码或采集记录没有指明的孔洞语义不会因此恢复。用前述 `stat` 分别检查长度和分配量，再核对可信的镜像摘要。
- **归档要在接收端验解包结果。** 用 GNU tar 交接已核验的稀疏文件，可用 `tar --sparse --format=pax -cf image.tar evidence.dd`，在支持 GNU 稀疏扩展的接收端解到新的工作目录。先作小样往返，确认接收端的工具和目标文件系统能恢复逻辑字节；要保留稀疏占用时，再检查分配量。归档和解出的镜像分别校验，不拿 tar 的摘要替代镜像原摘要。
- **哈希只覆盖逻辑字节。** 若还需保留原文件的分配布局，将该布局作为单独证据记录，不能依赖 `--sparse=always` 复刻：逻辑上同为零的区段可从已分配块变成孔洞。原镜像有未读、重试或补零区域时，交接仍需配套采集记录或 mapfile。

实测：自制 16 MiB 镜像在测试文件系统只占 4 KiB；GNU `cp --reflink=never --sparse=never` 的副本占 16 MiB，GNU tar 稀疏归档解包后仍只占 4 KiB。两份副本的逻辑长度、SHA-256 和逐字节比对结果都与原件一致。

参考：[GNU cp 的稀疏选项](https://www.gnu.org/software/coreutils/manual/html_node/cp-invocation.html) · [GNU tar 的稀疏文件说明](https://www.gnu.org/software/tar/manual/html_node/sparse.html)。

### tar 归档的结构与内容校验

- tar 普通头的 checksum 只覆盖 512 字节头部，不覆盖成员内容；`tar -tf archive.tar` 能列出成员不等于成员字节正确。先核对可信归档摘要；需要验成员时，按成员序号或头偏移逐个读取普通文件，核对实际长度与可信成员 SHA-256。重复成员名不能只验最后一个。tar.gz 的 gzip 校验只覆盖压缩成员的解码字节流，不替代可信摘要。
- tar 规定用两个 512 字节零块标记结束。GNU tar 默认可接受缺失的结束块；`tar --warning=missing-zero-blocks -tf archive.tar` 可报告缺失，但仍可能返回 0。检查警告和解析后的归档边界，区分成员内部截断、仅缺结束标记与完整结构。缺结束标记时，已读成员仍可独立校验，但不能据此证明原归档没有后续成员。
- 如有可信的原目录，且已确认归档只含预期的安全路径，可在独立副本中用 `tar -df archive.tar -C trusted-tree` 比对归档成员与对应文件（包含内容、长度和部分元数据）。该命令不查原目录中未入档的文件，完整交接仍需另验清单；无可信原件时，仅报告结构及可读性结果。

实测 GNU tar 1.35 / Python 3.12.16：20 字节普通成员的归档发生单字节内容损坏后，头 checksum 不变、列表成功、读取长度仍为 20，成员 SHA-256 改变，`tar -df` 报内容不同并返回 1。仅缺结束块的副本仍能列出并比对成员，开启缺失零块警告才报告异常，退出值仍为 0。

参考：[GNU tar 手册 §10 可靠性](https://www.gnu.org/software/tar/manual/tar.pdf#page=197) · [附录 E 归档结构](https://www.gnu.org/software/tar/manual/tar.pdf#page=213) · [§4.2.6 成员比对](https://www.gnu.org/software/tar/manual/tar.pdf#page=79)。

### tar 硬链接与对象关系

- 用 `tar -tvf archive.tar` 或 Python `TarInfo.islnk()`、`linkname` 区分普通成员与硬链接；硬链接目标相对于归档根目录，成员大小通常为 0，并不表示目标文件为空。`extractfile(info)` 可读取已解析链接的目标内容；目标缺失或归档成员名重复时，记录成员序号、链接目标和解析结果，不按最后一个同名成员猜测。
- 交接前后分别记录路径、内容摘要及设备号/inode 分组（`stat -c '%d:%i %h %s %n'`）。比较分组关系而非跨文件系统直接比较 inode 数值。GNU tar 默认记录硬链接，创建时的 `--hard-dereference` 会将其保存为独立普通成员；字节一致不能证明原来的链接关系仍在。采集范围要求覆盖所有硬链接时，检查 `tar --check-links -cf archive.tar ...` 的缺失链接警告，不只看退出值。

实测 GNU tar 1.35 / Python 3.12.16：两个路径指向同一个 16 字节文件，默认归档的第二个成员大小为 0，读取链接仍得 16 字节；解包后仍共享 inode。`--hard-dereference` 归档解包所得两个文件 inode 不同，SHA-256 却与原件一致。`tar -df` 用硬链接归档比对独立文件时返回 1，反向用普通成员归档比对共享 inode 的文件时返回 0。仅归档其中一路径时，`--check-links` 报缺失但返回 0。

参考：[GNU tar §8.3.3 硬链接](https://www.gnu.org/software/tar/manual/tar.pdf#page=158) · [Python TarInfo](https://docs.python.org/3.12/library/tarfile.html#tarinfo-objects)。

### gzip 压缩证据的解码校验

- gzip 可连续存放多个 member。每个 member 的 CRC32 和 ISIZE 只描述自己的解压内容，且 ISIZE 是长度对 2³² 取模后的值。GNU `gzip -lv` 的解压长度和 CRC 只对应最后一个 member，不能作为整份镜像长度或完整性证明。
- 在已核验副本上，用 `gzip -t evidence.dd.gz` 检查压缩流。需要总逻辑长度时，在设定 CPU、时间和磁盘配额的环境中用 Bash 的 `set -o pipefail; gzip -cd evidence.dd.gz | wc -c`，必须同时检查管道退出状态。压缩流末尾缺失时，解码器可能已经输出全部字节，却没有验证末尾校验值。容器 SHA-256 与解压数据流的参考 SHA-256 分开核验。
- 自行实现解析器时，小型已知样本的 Python `gzip.decompress(data)` 支持多 member；`zlib.decompress(data, wbits=31)` 只返回第一个。流式处理用 `zlib.decompressobj(wbits=31)`，对每个 member 确认 `eof`，并用新解码器处理 `unused_data` 中的后续 member；达到输出限额留下的 `unconsumed_tail` 仍属于当前解码任务。未到 EOF、超限或 CRC 校验失败均不得报告完整解码。严格按 RFC 1952 验收时，member 之外的尾部字节另行记录；GNU gzip 和 Python gzip 可接受尾部零填充，解码成功不代表容器严格符合规范。大镜像不要整体载入内存。

实测 GNU gzip 1.13 / Python 3.12：两个 member 分别解压为 5 和 9 字节；`gzip -lv` 报 9，完整解码报 14。截去第二个 member 的最后 4 字节后，管道仍计出 14，但 gzip 返回失败，第二个解码器的 `eof` 为假。

参考：[RFC 1952 §2.2–2.3](https://www.rfc-editor.org/rfc/rfc1952.html) · [GNU gzip 手册 §4](https://www.gnu.org/software/gzip/manual/gzip.html) · [Python gzip](https://docs.python.org/3.12/library/gzip.html#gzip.decompress) · [Python zlib](https://docs.python.org/3.12/library/zlib.html#zlib.Decompress.eof)。

### 目录副本验收

- **`cp -a` 成功也要检查元数据**：GNU `cp -a` 尽量保留属主、模式、时间和链接；某些扩展属性或 SELinux 上下文保留失败不会令它报错退出。需要这些证据时，从源与副本分别记录 ACL、扩展属性和属主，并说明目标文件系统不支持的项目。见 [GNU cp](https://www.gnu.org/software/coreutils/manual/html_node/cp-invocation.html)。
- **硬链接不要只按路径计数**：在同一个挂载视图中，用 GNU `stat -c '%d:%i %h %n' -- 文件` 记录设备号、inode、链接数与路径。两个路径的设备号和 inode 都相同，才按同一对象记录；分别拷贝可能让副本丢掉这个关系。见 [GNU stat](https://www.gnu.org/software/coreutils/manual/html_node/stat-invocation.html)。
- **reflink 副本不算独立介质备份**：CoW 克隆起初共享存储块，独立文件名与独立摘要都不能抵御共享块的底层故障。reflink 可用作工作副本；需要独立备份时另存到独立介质后复核。见 [GNU cp 的 reflink 说明](https://www.gnu.org/software/coreutils/manual/html_node/cp-invocation.html)。

### 副本的时间戳不能替代源记录

- **内容和时间戳分开验收。** GNU `cp -p` 的时间戳保留范围是 atime 和 mtime。用 `TZ=UTC stat -c '%n %d:%i birth=%w atime=%x mtime=%y ctime=%z' -- 文件` 分别记录来源及副本；`birth=-` 表示未报告创建时间。新副本的 birth 和 ctime 不能用于还原原件的时间线，即使 mtime 和 SHA-256 相同。
- **先记录元数据，再读内容。** 对已封存镜像或只读快照，优先从其中提取原始文件元数据；若只能检查活文件，先记录时间戳和采集方式，再做读取或哈希，标注访问时间可能被采集本身影响。目标是保持证据不变时，不在源上重设时间戳。
- **ctime 单独变化时先查元数据操作。** 实测在 Linux 上，`cp -p` 创建的新文件与源逐字节相同且 mtime 一致，但 inode、birth 和 ctime 不同。在测试副本上改权限又改变了 ctime，内容和 mtime 仍相同；采集时读源也观察到了 atime 更新。仅凭 ctime 变化不能判定有人改过文件内容。

参考：[GNU cp 的保留属性](https://www.gnu.org/software/coreutils/manual/html_node/cp-invocation.html) · [GNU stat 的时间戳字段](https://www.gnu.org/software/coreutils/manual/html_node/stat-invocation.html)。

## SQLite 数据库副本的页级验收

- 从采集记录区分文件系统快照、SQLite Online Backup API 的一致性快照、以及经过重建的数据库（如 VACUUM INTO 产生的副本）。后两者不能代替原始主文件与同一时点 WAL/回滚日志；一致性快照不保证与磁盘上的主文件逐字节相同。
- 在隔离的工作副本上分别以只读方式查询 `PRAGMA page_size;`、`PRAGMA page_count;`、`PRAGMA freelist_count;`、`PRAGMA integrity_check;`，另核对已知记录和文件 SHA-256。前三项描述当前数据库视图的页大小、总页数和空闲页数；WAL 存在时不能直接将页数乘页大小当作主文件长度。空闲页数不同说明页级状态不同，但空闲页数相同也不证明页内容相同。
- 经过重建的副本即使所有现存记录一致、`integrity_check` 返回 `ok`，也不能据此认定原库没有删除痕迹；未取得原始页和事务日志时，明确限制结论范围。

实测 SQLite 3.55.0：自制数据库（页大小 1024）删除测试记录后为 20 页、11 个空闲页；Online Backup API 副本仍为 20/11，重建副本为 8/0。三份的现存记录及结构检查结果相同，源库 SHA-256 未变。另一个 WAL 样本的主文件仅 1024 字节，查询的逻辑页数为 32（每页 1024 字节）。

参考：[SQLite Online Backup API](https://sqlite.org/backup.html) · [SQLite VACUUM](https://sqlite.org/lang_vacuum.html) · [SQLite PRAGMA](https://sqlite.org/pragma.html#pragma_freelist_count)。

## SQLite 只读连接与 WAL 可见性

- `mode=ro` 限制数据库连接的写操作，并不保证旁路文件不变。SHM 是 WAL 索引和并发协调数据，不是提交日志；应保留采集到的原始 SHM，在独立可写工作目录放置同一时点的主库与 WAL，让 SQLite 必要时重建索引。查询前后分别记录主库、WAL、SHM 的长度和 SHA-256，不将生成的 SHM 认作原始证据。
- 用 Python `sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)` 在工作副本检查 `PRAGMA journal_mode;`、`PRAGMA integrity_check;` 及已知提交记录。对 immutable 方式另用一份相同的固定副本交叉验证；打开成功、结构检查通过或无新增文件均不能证明 WAL 已被读取。如两种连接的记录不同，先核对主库与 WAL 配对、有效提交边界、SQLite 版本及 VFS，再解释缺失记录。不要在封存件上执行 checkpoint。

实测本地 SQLite 3.46.1 / 3.55.0：主库包含 base 行，checkpoint 后仅在 WAL 提交 wal 行（WAL 4152 字节）。`mode=ro` 读到两行，自动生成 32768 字节 SHM；已有 SHM 的副本也出现其摘要变化，主库和 WAL 摘要不变（3.55.0）。同环境下 `mode=ro&immutable=1` 有无 SHM 均只读到 base 行且报告 journal_mode=delete，两者的完整性检查均为 ok。此为这些本地构建的实测行为，不推定所有版本或 VFS 均忽略 WAL。

参考：[SQLite WAL 只读数据库](https://sqlite.org/wal.html#read_only_databases) · [WAL 文件及索引格式](https://sqlite.org/walformat.html) · [URI 参数](https://sqlite.org/uri.html)。

## SQLite 复合外键没有 rowid 时怎么定位

在已核验的工作副本上，先用 `PRAGMA foreign_key_check(child);` 确认哪条约束出错，再用 `PRAGMA foreign_key_list(child);` 按外键编号和列顺序找全父子列。示例中的子表是 `WITHOUT ROWID`，主键为 `id`，外键 `(a,b)` 对应父表同名列；实际子表若有复合主键，返回全部主键列。

```sql
SELECT c.id
FROM child AS c
WHERE c.a IS NOT NULL AND c.b IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM parent AS p WHERE p.a = +c.a AND p.b = +c.b
  );
```

SQLite 外键允许任一子键分量为 NULL，所以每列都要先排除 NULL。比较采用父键的类型亲和性和排序规则：父列放在等号左侧，子列的一元 `+` 去掉表达式的类型亲和性，不改变值。两边直接用列比较可能用子列的数值亲和性，把父表文本 `'01'` 和子表整数 `1` 错当匹配。最后按同一约束核对查出的行数与 `foreign_key_check` 报出的违规数；数量不符先查列映射和比较条件。

实测 SQLite 3.55.0：四行样本含数值转换陷阱、部分 NULL、合法匹配和缺父行；检查报两条无 rowid 的违规。上面的查询定位第 1、4 行；去掉一元 `+` 漏掉第 1 行，去掉非空条件则误报第 2 行。

参考：[SQLite 外键比较规则](https://sqlite.org/foreignkeys.html#fk_basics) · [SQLite 表达式亲和性](https://sqlite.org/datatype3.html#affinity_of_expressions)。

## 用逻辑扇区大小换算偏移

`mmls` 的 Start 和 Sleuth Kit 的 `-o` 用扇区；loop 的偏移用字节。裸镜像通常不带源设备的扇区大小，优先查采集记录，不用工具默认的 512 当证据。假设逻辑扇区为 4096 字节、Start 为 256，字节偏移为 1,048,576 而不是 131,072。向各 Sleuth Kit 命令传同一个 `-b` 值；不知道扇区大小时，记录不确定性，不按猜测所得的偏移写结论。

出处：[SWGDE 17-F-002 2.1](https://www.swgde.org/documents/published-complete-listing/17-f-002-2-1/)、[GNU Coreutils：dd](https://www.gnu.org/software/coreutils/manual/html_node/dd-invocation.html)、[Sleuth Kit：mmls](https://www.sleuthkit.org/sleuthkit/man/mmls.html)、[Sleuth Kit：fsstat](https://www.sleuthkit.org/sleuthkit/man/fsstat.html)。
