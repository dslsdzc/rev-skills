---
name: re-disk-forensics
description: >
  磁盘/文件系统取证：删除恢复、时间线、可疑文件定位；只读核验 SQLite 快照、WAL 和外键违例。
  触发词：磁盘取证、文件系统、删除恢复、时间线、ext4、NTFS、SQLite、WAL、数据库快照、外键检查
capabilities: [disk-forensics]
---

# 磁盘取证与文件系统分析

## 何时使用 / 何时不用

- 磁盘镜像（dd / E01）或介质：恢复删除文件、重建时间线、查可疑文件和残留。事件响应可查删除内容、写入时间及其他痕迹；分区丢失或损坏可用 testdisk 重建分区表、抢救文件。
- 已有独立的 SQLite 数据库文件或快照：记录源文件及随附日志的校验值，在只读工作副本上直接走[数据库文件格式](#数据库文件格式)。无需先查分区或扇区大小。
- 内存取证走 [[re-mem-forensics]]。普通可写挂载不适用于取证：挂载或修复可能改写证据。加密卷没有密钥时，只分析可见的分区结构和引导链。

## 工具准备

分析用只读工作副本，不写原介质或封存镜像。TestDisk 修复分区表会改写目标，只能在另建的可丢弃副本上执行。镜像采集与可疑对象提取产物按 SHA-256 和路径存档，见 [[re-analyze/platform-tips]]。

查分区和文件系统用 `mmls`、`fsstat`；校验原始镜像用 SHA-256。工具可用就继续；缺工具或要核对平台时，查[各系统安装、替代和验证命令](references/tool-preparation.md)。

## 操作步骤

先完成第 1 步。然后按任务选对应步骤；需要从整盘镜像定位文件系统时，先做第 2 步。产物（镜像/提取文件/时间线）存档 sha256 + 路径（供 [[re-ioc]] 报告引用）。

1. **验证证据并建立工作副本**：到手已有镜像也先验证，不直接跳到分析。记录原始镜像或采集流的校验值、校验范围、扇区大小与读错日志。原始镜像封存，以下示例中的 `evidence.dd` 指已核验的工作副本。见[镜像接收、校验与扇区单位](references/evidence-integrity.md)。 压缩镜像先核验压缩容器，再流式核验解压数据；gzip 多 member 的长度与校验见[解码校验](references/evidence-integrity.md#gzip-压缩证据的解码校验)。

2. **分区与文件系统识别（ext4 / NTFS / APFS）**：
   ```sh
   file evidence.dd                          # 常见文件系统魔数初判
   mmls -b "$sector_bytes" evidence.dd        # 分区表布局（Start 的单位是扇区）
   fsstat -b "$sector_bytes" -o "$start" evidence.dd
   ```
   - `sector_bytes` 来自采集记录或可信的镜像元数据，`start` 取 `mmls` 的 Start。下面所有 Sleuth Kit 命令使用同一 `-b`；loop 挂载的字节偏移是 `start * sector_bytes`，不能固定乘 512（见 [[evidence-integrity]]）。
   - ext4: fsstat 输出 superblock/mgroup；NTFS: 输出 $MFT 位置；APFS: mmls 显示 Apple_APFS 容器分区（APFS 内部卷需要 apfs 工具，sleuthkit 对 APFS 支持有限，必要时用 macOS 本机工具）
   - 无分区表（整盘文件系统 / 隐藏分区 / 被删分区表）→ mmls 无输出：直接对镜像 fsstat；分区表重建用 testdisk（步骤 3）
   - 识别失败且扇区熵高：检查是否为加密卷（BitLocker/FileVault/LUKS）；高熵本身不能确认加密

3. **删除文件恢复（元数据法 + 雕刻法）**：
   ```sh
   # 元数据法（保留文件名/路径/时间）—— sleuthkit
   fls -r -b "$sector_bytes" -o "$start" evidence.dd                       # 递归列出可到达目录，含已删除条目
   fls -b "$sector_bytes" -o "$start" evidence.dd <inode>                  # 指定目录 inode 下文件
   icat -b "$sector_bytes" -o "$start" evidence.dd <inode> > rec.bin       # 按 inode 提取（含删除文件）
   tsk_recover -b "$sector_bytes" -o "$start" evidence.dd out/             # 恢复已删除（未分配）文件——这是默认行为
   tsk_recover -e -b "$sector_bytes" -o "$start" evidence.dd out_all/      # -e = 已分配 + 未分配全部导出（-a 则只导已分配）
   ```
   - `fls` 文本模式可能用 `*` 标示已删除条目（如 `r/r * 12345-128-1: 文件名`）；用完整元数据地址交给 `icat`，不要丢掉 NTFS 的属性类型/ID 后缀。未删除文件也可按地址提取。另注意 `fls -r` 不会递归已删除的目录，不能用没列到文件证明不存在；已知目录地址时对该地址单查。见 [fls](https://www.sleuthkit.org/sleuthkit/man/fls.html)。
   - **恢复结果长度与文件内容分开复核**：`icat -h` 跳过稀疏孔洞，会改变输出逻辑偏移；`-s` 包含 slack，输出不再只含文件逻辑内容。需要与原文件摘要比较时不要用这两项，复核逻辑长度；如需保存 slack，另成文件并独立标记。见 [icat](https://www.sleuthkit.org/sleuthkit/man/icat.html)。
   - **inode 号只在该文件系统中解释**：同一号在不同分区不代表同一对象；用 `istat` 在同一镜像、分区偏移和扇区单位下读分配状态与元数据，记录路径条目和对象状态两份结果。旧目录条目遇到已重新分配的对象，不能把当前内容直接归给旧文件。见 [istat](https://www.sleuthkit.org/sleuthkit/man/istat.html)。
   - 找到删除条目不代表能恢复内容；SSD TRIM 和后续覆写都可能使原内容不可读
   - **分区丢失/损坏、元数据法失效 → testdisk / photorec（雕刻）**：
     ```sh
     testdisk repair-copy.dd       # 修复分区表时只用另建的可丢弃副本
     photorec /d <输出目录> evidence.dd   # 雕刻: 按文件签名恢复；不保留文件名，恢复结果可能误报
     ```
   - photorec 恢复类型可交互过滤（只雕刻目标扩展名，缩小结果集）；`/d` 指定输出目录

4. **时间线重建（fls -m → mactime）**：
   ```sh
   fls -r -m / -b "$sector_bytes" -o "$start" evidence.dd > bodyfile      # -m 生成 body file（挂载点写 /）
   mactime -b bodyfile -d -z UTC > timeline.csv           # -d CSV、-z 指定时区
   ```
   - 时间线回答"什么时候创建/修改/删除/访问"——找异常窗口（凌晨批量写、删除+复制组合、反常的访问时间）
   - 时间戳可被伪造（timestomp）；时间线要与其他来源（USN Journal、系统日志、[[re-mem-forensics]] 内存时间线）交叉验证
   - CSV 里按 MAC 时间过滤删除动作: `grep -i ',d,' timeline.csv`（删除记录）

5. **可疑文件提取（未分配空间/隐藏分区）**：
   ```sh
   # 未分配块（含删除文件残留、缓存、临时数据）
   blkls -b "$sector_bytes" -o "$start" evidence.dd > unallocated.bin
   strings -n 8 unallocated.bin | grep -iE 'key|password|flag|http' | head -50
   # 分区表空隙（slack space）/隐藏分区: 按 mmls 相邻分区起止手工截取
   dd if=evidence.dd of=gap.bin bs="$sector_bytes" skip=$((A_end+1)) count=$((B_start-A_end-1))   # mmls 的 End 是含端点的末扇区（Length=End-Start+1）；两分区之间的空白 = A_end+1 .. B_start-1。更省事：直接用 mmls 列出的 Unallocated 项 Start/Length
   ```
   - 未分配空间是"删除≠消失"的主战场：凭据/密钥/URL/文档残片常留在那里
   - 被删除/隐藏分区: testdisk 扫描重建分区表项后，把重建分区按步骤 3 流程恢复文件
   - 提取对象（文件/残片）先算 sha256 再分析；可疑二进制转 [[re-binary-core]] 深挖，敏感串进 [[re-ioc]] IOC 列表

## 数据库文件格式

分析快照时，保留同一时点的数据库主文件和所需事务日志，或使用数据库提供的一致性备份。在副本上查一条已知提交的记录，复核快照是否包含预期状态。SQLite 只拿到主文件也可能正常打开，但尚未写回主文件的已提交记录可能仍在 WAL；缺 WAL 时，不能用查不到某行来判定它已被删除。见 [SQLite WAL](https://sqlite.org/wal.html)。

- **活库与快照验收**：能访问活库时，用 [SQLite Online Backup API](https://sqlite.org/backup.html) 生成一致快照；不要分别从仍在写入的目录复制主库与 WAL。若要保留原始 WAL 帧，仍需用同一文件系统快照保留主库与 WAL；逻辑备份不保留原始 WAL。对副本运行 `PRAGMA integrity_check;` 检查结构，有外键时再跑 `PRAGMA foreign_key_check;`；结构通过也不能替代上面的已知记录检查。见 [SQLite PRAGMA](https://sqlite.org/pragma.html#pragma_integrity_check)。

- **区分数据库快照与原始页证据**：已知经过重建的 SQLite 副本（如由 VACUUM INTO 生成）只能作为该快照的逻辑内容证据，不能代替原始 freelist、页布局或事务日志。数据行相同、结构校验通过也不证明物理布局相同。见[数据库副本验收](references/evidence-integrity.md#sqlite-数据库副本的页级验收)。

- **SQLite 检查结果按范围记录**：`PRAGMA quick_check;` 适合初筛，跳过 UNIQUE 检查及索引与表内容的一致性检查；需要核对这些时跑 `integrity_check`。两者的 `ok` 都不涵盖外键；用 `foreign_key_check` 查子表、子行 rowid、父表、外键编号，最后一列对应 `foreign_key_list(子表)` 的编号。子表是 `WITHOUT ROWID` 时第二列为 NULL，按[复合外键定位](references/evidence-integrity.md#sqlite-复合外键没有-rowid-时怎么定位)查子表主键，别用 NULL 当行号。实测同一份含孤儿记录的库，前两项都返回 `ok`，外键检查分别报出普通表的 rowid 和无 rowid 表的 NULL。见 [SQLite PRAGMA](https://sqlite.org/pragma.html#pragma_foreign_key_check)。

- **只读打开 WAL 库失败**：SQLite 3.22.0 起，已有可读的 `-wal`、`-shm`，或可在目录创建它们，或库确实不可变时，才可按相应条件只读打开 WAL 库。保留封存件；把配对文件放在独立副本目录验证。不要把 `immutable=1` 用于仍会更新的库：SQLite 会跳过锁与变更检测。只读连接不保证目录和 SHM 不变；也不要仅凭 immutable 打开成功就认定已读到 WAL 中的提交，按[副本校验](references/evidence-integrity.md#sqlite-只读连接与-wal-可见性)复核。见 [SQLite WAL](https://sqlite.org/wal.html#read_only_databases)和 [URI 参数](https://sqlite.org/uri.html)。
- **SQLite 结构**：页头（page header 字段）、btree 页（interior/leaf 类型）、记录格式（varint 长度编码 / 类型码）、溢出页（大字段跨页）
- **WAL 恢复**：区分 checkpoint 边界和提交边界。按 WAL 头的 salt 与连续校验链确认有效帧；帧头的提交后页数非零才标记提交。单独报告最后一个有效提交帧之后的未提交痕迹；WAL 重用可能留下旧帧，不能仅凭文件长度或最后一页推断提交。见 [SQLite 文件格式](https://www.sqlite.org/fileformat2.html#the_write_ahead_log)。
- **取证应用**：浏览器/App 数据库——删除记录恢复（freelist 页残留）、未提交事务提取（WAL 内）
- **工具**：`sqlite3` CLI 只读模式（`sqlite3 -readonly`）、页级解析脚本（python 按页结构遍历）

## 跨域联合

- [[re-forensics]]：本技能是该网关的磁盘侧取证分支（内存侧为 [[re-mem-forensics]]）——网关选择树按"内存 vs 磁盘"分派
- [[re-mem-forensics]]：并列的取证分支——内存残留与磁盘证据互证（进程行为 ↔ 文件落地）；BitLocker 密钥可先从内存取证插件拿（再回本技能解密卷）
- [[re-ti]]：提取对象（哈希/域名/IP）做情报查询
- [[re-ioc]]：磁盘证据（文件/时间线/残留数据）汇总成 IOC 与报告证据段
- [[re-binary-core]]：提取的可疑二进制/脚本深挖（[[re-ghidra]] / [[re-ida]]）
- [[re-crypto-keys]] / [[re-crypto-decrypt]]：加密卷密钥提取（BitLocker/LUKS）与加密文件解密
- [[re-firmware]]：固件/嵌入式存储镜像同样按"磁盘镜像"流程处理（binwalk 解包层）
- [[re-memdump]]：内存转储是磁盘取证的上游佐证（密钥/凭据/执行痕迹，默认转储优先）
- 引用 [[re-analyze/platform-tips]] WSL 分支（Windows 盘镜像在 WSL 内用 Linux 取证工具）与取证证据链要求

## 常见坑与陷阱

- **写入会改变证据。** 原设备上运行恢复工具、默认可写挂载，或挂载时重放文件系统日志，都可能改变文件系统状态。前后摘要不一致时，原报告已不能用该镜像复核；保留副本和操作记录，从封存镜像重建工作副本。
  - **原件：** 物理介质用写保护器，或用 `blockdev --setro` 设置软件只读；封存的原始镜像不挂载。
  - **工作副本：** 优先用 Sleuth Kit（`fsstat`、`fls`、`icat`）直接读取。必须挂载时，Linux loop 用 `mount -o ro,loop,noexec,nodev,nosuid`；分析前记录 SHA-256，分析后复核。
  - **文件系统例外：** ext4 即使指定 `ro` 也可能重放日志，须加 `noload`。NTFS 若用 ntfs-3g，指定 `-o ro,norecover`；如果驱动因卷未正常卸载而拒绝挂载，保留副本，改用只读解析。见 [ext4 文档](https://docs.kernel.org/admin-guide/ext4.html) 和 [ntfs-3g 手册](https://github.com/tuxera/ntfs-3g/wiki/Manual)。
- **加密卷（BitLocker/FileVault/LUKS）**：现象——fsstat/testdisk 报"无法识别文件系统"，扇区全是高熵；原因——全卷加密，无密钥看不到内容；对策——密钥路径: ① 系统运行时的内存转储取密钥（[[re-mem-forensics]] 的 Bitlocker FVEK 扫描插件 → `dislocker` 挂载）② 用户密码/恢复密钥（BitLocker 48 位恢复密钥、FileVault 恢复密钥、LUKS passphrase）③ 未加密的启动分区（UEFI/Boot 分区不加密，可提取启动链证据）；工具: dislocker（BitLocker）、`cryptsetup luksOpen`（LUKS）；拿不到密钥则该镜像只能做非内容取证（分区结构/引导链），并如实标注局限
- **文件系统日志干扰**：现象——fls 看到的文件状态与分析时不一致（文件"回滚"到旧状态），或挂载后镜像哈希变化；原因：挂载恢复可能重放 ext4 jbd2 或 NTFS 的日志，改变副本中可见的状态。对照挂载前后的摘要，按上面的对应文件系统选项重新检查工作副本，勿在原件上重放
- **时间戳伪造（timestomp）**：现象——时间线里成批文件的时间戳完全一致或明显不合理（如删除时间早于创建时间、全部改为同一时刻）；原因——攻击者/样本用 timestomp 类手法改写 MFT/inode 时间戳（[[re-malware]] 常见收尾动作）；对策——交叉验证: NTFS 的 USN Journal（记录部分变更；按下述范围解释）、ext4 的访问时间 vs crtime、系统日志、[[re-mem-forensics]] 内存时间线；发现伪造行为本身就是重要取证结论，写进报告而不是当脏数据滤掉
- **NTFS USN 不等于逐操作审计**：同一次打开期间可能累积多个 Reason，带 `CLOSE` 的记录不能拆成每个动作的发生时间；日志大小有限，旧记录可能已不在。按卷和有效 USN 范围说明缺口，与 MFT、系统日志互证。见 [Microsoft：变更日志记录](https://learn.microsoft.com/en-us/windows/win32/fileio/change-journal-records)。
- **atime 没变不能排除访问**：采集前可能使用 `noatime`、`relatime` 或 `lazytime`；后者可暂留内存未落盘。先查当时的挂载选项；不要把 ext4 的 `ctime` 当创建时间，创建看适用的 `crtime`。见 [mount(8)](https://man7.org/linux/man-pages/man8/mount.8.html)和 [ext4 inode](https://docs.kernel.org/filesystems/ext4/inodes.html)。
- **删除 ≠ 可恢复（SSD TRIM/覆写）**：现象——fls 列出一堆 [DELETED] 但 icat 读出来全 0 或取不到；原因——SSD TRIM 已擦除物理块、数据被后续写入覆盖、NTFS 压缩/加密文件；对策——先确认介质类型（HDD/SSD）与删除时间窗口（越早恢复概率越高）；未分配空间走 blkls 看是否有残留，全 0 只报告读到的范围及内容，不能单凭零值区分 TRIM、采集补零和原数据
- **photorec 雕刻误报**：现象——恢复出大量"文件"但打不开/内容与扩展名不符；原因——签名雕刻只认文件头，真实文件碎片化或被覆写后拼接出假文件；对策——交互菜单按文件类型过滤（只恢复目标类型）、优先验证小文件与关键类型、恢复结果抽查内容并算 sha256 入库（[[re-ioc]]）
