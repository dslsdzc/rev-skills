# 通用二进制初判与分流

用于理解自有或获授权的构建产物。先记录文件实际保存了什么，再决定读哪个入口。按成员或模块分别判断；结果可以是“容器已定、内部表示已定、源码语言未知”。

## 共用判断顺序

1. **识别外层和边界。** 记录文件摘要、长度、验证过的头字段和成员范围。扩展名、魔数和 `file` 输出先作线索，再用格式表或成员结构确认。单有魔数，或者成员越界、表截断时，停在 [[re-triage]]，不强行解释余下字节。
2. **建立字节地图。** 把容器头、表、实际代码、数据和元数据分开；记清每个位置是文件偏移、链接/运行地址、RVA、模块内偏移还是 VM 指令索引。有文件格式不一定有运行地址：可重定位对象、脱离加载信息的原始片段和 VM 模块分别处理。
3. **确认执行表示和读法。** 从已验证的结构判断是机器指令、字节码、中间表示还是纯数据。只在有证据时填 ISA、位宽、端序、ABI 或 VM 版本。容器可同时装多种表示；一个 PE 有托管元数据不排除其中还有本机代码。 对象文件可能装原生代码、链接期 IR 或两者，见[目标文件初判](link-objects.md)。
4. **语言线索单独记。** 先看调试元数据、有效运行时结构或可核验的符号；普通字符串只能给候选。目标架构不等于源码语言，依赖某语言的库也不等于整个程序用它写。语言不明时照常按格式和表示推进。
5. **按问题选最窄入口。** 问依赖就核对导入与加载，问地址就换算坐标，问类型与对象布局才按 ABI 复核。问题已能由表和字节回答时，到这里结束；只有需要理解具体程序逻辑时才选反汇编或反编译。

## 证据 → 下一入口

| 已确认的证据 / 当前问题 | 下一入口 |
| --- | --- |
| 有效 ELF、PE、Mach-O 头和结构；要看加载、区段或符号 | [[re-format-elf]]、[[re-format-pe]]、[[re-format-macho]] |
| 已确认是 JVM class 或归档内有可解析 class；PE 有有效 CLI 头和元数据 | 分别走 [[re-java]]、[[re-dotnet]]；混合产物的本机部分另走格式入口 |
| 已确认 DEX、Wasm 或 Python 字节码结构 | 分别走 [[re-apk]]、[[re-wasm]]、[[re-python]]；按成员记录版本和偏移 |
| 有实际支持语言判断的符号或运行时结构 | 仅把对应模块交给相应语言入口，如 [[re-go]]、[[re-rust]]、[[re-cpp-abi]]；未识别的模块不跟着走 |
| 要判断有哪些依赖，或把现场地址对回文件 | 分别走 [[re-imports]]、[[re-address-space]]；已有转储另走 [[re-memdump]] |
| 只确认了是归档、数据、原始片段或有未知区段 | 留在 [[re-triage]]，先确定成员和数据边界，不默认输入可执行 |

交接记一行即可：`成员/范围｜格式与表示｜地址口径｜确认依据｜未知项｜问题及下一入口`。例如，一个 ZIP 同时内含 ELF 和编译后的 Python 模块：外层归档单独记，ELF 去格式入口，Python 成员去字节码入口；不给整个 ZIP 标一个源码语言。

## 混合容器：一个成员一条证据

1. **先读目录，再读成员。** 有归档目录、切片表或资源表时，用它划定候选范围；无目录时，扫描到的魔数先记为候选。只有内层的长度、版本及至少一项结构约束也对得上，才按内层格式分流。文本里的 `\0asm` 不足以证明有 Wasm 模块。
2. **相同魔数用各自的后续字段排歧义。** `CA FE BA BE` 既可能是 Java class，也可能是 Mach-O 通用容器。前者核对 class 版本与常量池，后者核对切片数量、表大小以及切片内的 Mach-O 头。两个解释均缺证据时保留歧义。见 [JVM 规范 §4.1](https://docs.oracle.com/javase/specs/jvms/se11/html/jvms-4.html#jvms-4.1)、[Apple fat_header](https://developer.apple.com/documentation/kernel/fat_header)。
3. **成员名可以重复。** 用目录序号、成员头偏移或成员对象标识具体那一项，不能只按路径取。Python `zipfile` 可对 `infolist()` 返回的 `ZipInfo` 逐个读取；`read(name)` 看不到所有同名项。见 [Python zipfile](https://docs.python.org/3/library/zipfile.html#zipfile.ZipFile.open)。
4. **不跨压缩层加偏移。** 报告区分“外层成员头位置”和“解压后的成员内偏移”。只有确认内层数据直接连续存放、已找对载荷起点，才可换算成外层偏移；归档成员头一般也不是数据起点。
5. **确认内层后再解释代码。** 归档或资源表能证明成员存在，不能证明运行时会加载它。找入口引用、清单或已采集加载记录才能进一步判断用途；没有关联证据时，只报告“包内存在”。
6. **遇到重叠或截断，把失败限定在相应范围。** 超出父成员边界、长度不符或无法解释的重叠先记为异常，不能读到下一成员来补齐。其他边界独立、结构完整的成员仍可分流；格式明确允许共享区间时记录共享关系。
7. **给递归读取设上限。** 只读任务需要的成员；限制嵌套层数、成员数和累计解压字节，流式读取时按实际字节计数。超限记“未检查”而不是“无代码”；判断类型不需要执行、导入或实例化成员。

实测：两个名称都叫 `same` 的 ZIP 成员，一个是 ELF 对象，一个是 Python 字节码。逐个读 `ZipInfo` 才能都识别；按名字读只得到后一项。第三个成员的文本中也出现了 Wasm 魔数，但它没有可验证的模块边界。


### ZIP 流式写入的成员边界

- ZIP local file header 的通用标志 bit 3 置位时，CRC32 和两个长度字段可暂留零值；ZIP64 的长度字段也可能为 `0xffffffff`，由扩展字段和后续 data descriptor 描述。不能据此判定成员为空或损坏。
- 对有完整中央目录的单卷 ZIP，用 Python `zipfile.ZipFile.infolist()` 枚举成员。以 `ZipInfo.header_offset` 核对 local header，载荷起点为该偏移 + 30 + 本地文件名长度 + 本地扩展字段长度（不要用中央目录的长度替代）；载荷终点用中央目录的 `compress_size` 换算。bit 3 置位时，descriptor 紧随压缩数据，记录 CRC32 与压缩前后的长度。普通长度字段为 4 字节，ZIP64 长度字段为 8 字节；descriptor 的 `0x08074b50` 签名可省略，因此不能只凭扫描该魔数判断边界。
- 同时检查中央目录、本地头、descriptor 和成员的预期范围是否自洽；在解压限额内用 `ZipFile.open(info)` 逐块读取至 EOF（Python 会核对成员 CRC）。记录实际解压长度和 CRC 是否通过。目录可读不代表成员内容完整；CRC 通过也不等于来源可信。中央目录缺失时先标明结构不完整，不从零长度或单个签名推定完整成员。

实测 Python 3.12.16：同一 84 字节文本压缩为 26 字节，可定位输出的本地头直接记录长度和 CRC；不可定位输出的本地头 bit 3 置位且三个字段为 0，载荷后为 16 字节 descriptor。强制 ZIP64 的小样本则在本地头使用 `0xffffffff` 与 ZIP64 扩展字段，载荷后 descriptor 为 24 字节。三份样本均可正确读取，CRC 校验通过。

参考：[PKWARE APPNOTE §4.3.7–4.3.9、§4.4.4、§4.5.3](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT) · [Python 3.12 zipfile](https://docs.python.org/3.12/library/zipfile.html#zipfile.ZipFile.open)。

### tar/PAX 的原始头与有效成员

- tar 的 PAX 扩展头不是独立文件：类型 `x` 描述下一文件，`g` 描述后续文件的全局属性。本地扩展属性优先于同名全局属性；`path`、`linkpath`、`mtime` 等可覆盖普通头字段。记录原始头和解析后的有效属性，不能把普通头中截断的名称当成成员身份。
- 对未压缩的普通 tar，Python `tarfile.open(path, 'r:')` 逐个枚举 `TarInfo`，记录 `name`、`offset`、`offset_data`、`size`、`type` 与 `pax_headers`。有扩展头时 `offset` 可能指向扩展头，不能用 `offset + 512` 推定载荷。普通非稀疏文件用 `offset_data` 与有效长度定位载荷，核对范围和 512 字节块填充；稀疏成员要另读稀疏映射，压缩 tar 的这些偏移属于解压后的 tar 字节流。只读普通成员可用 `extractfile(info)`，无需解包整个归档。
- 时间线保留 PAX 的原始十进制时间文本，有 `mtime` 扩展属性时用 `decimal.Decimal(info.pax_headers['mtime'])` 比较精确时间；Python 的 `info.mtime` 浮点值可能合并不同纳秒时间。普通头的秒级时间也不代表归档实际记录的最高精度。GNU tar 可用 `tar --full-time -tvf archive.tar` 交叉检查。

实测 GNU tar 1.35 / Python 3.12.16：两个相同前 110 字符的长文件名在普通头均截为相同的 100 字节；PAX `path` 保留完整名称。第一个成员 `offset=0`、`offset_data=1536`，载荷 16 字节。两份文件的 PAX mtime 分别为 `1700000000.000000001` 和 `1700000000.000000002`，Python 浮点 mtime 都为 `1700000000.0`，十进制比较和 GNU tar 列表仍能区分。

参考：[GNU tar：POSIX 格式](https://www.gnu.org/software/tar/manual/tar.pdf#page=162) · [Python 3.12 TarInfo](https://docs.python.org/3.12/library/tarfile.html#tarinfo-objects)。

### tar 稀疏成员的逻辑偏移与实存偏移

- GNU PAX 稀疏格式把文件的非孔洞区间按顺序存放。0.0 用重复的 `GNU.sparse.offset` / `GNU.sparse.numbytes` 属性记录区间，0.1 用 `GNU.sparse.map`，1.0 将十进制区间表放在成员数据区开头并填充至 512 字节边界。1.0 的普通头长度包含这段表和实存数据，不是恢复后的文件长度。
- Python 3.12 对未压缩 tar 解析后，可用 `TarInfo.sparse` 取得完整的 (逻辑起点, 长度) 集合；0.0 的重复属性不能只从 `pax_headers` 字典读取。在实测三种 PAX 格式中，`offset_data` 已指向第一段实存数据，`size` 是恢复后的逻辑长度。先核对区间有序、不重叠、不越过逻辑长度，且实存长度之和对应原始成员边界（1.0 另计区间表及填充）。若逻辑偏移 x 落在第 i 段，归档偏移为 `offset_data + 前面各段长度之和 + (x - 第 i 段逻辑起点)`；孔洞读为零，没有对应的实存字节。零长度结束区间不占载荷。后续成员位置按实存数据结束和块对齐确定，不能加逻辑长度。
- 在逻辑字节限额内逐块读取 `extractfile(info)`，校验恢复后的长度和可信摘要；不要把实存片段串联后的摘要当成原文件摘要。压缩 tar 中的映射指向解压后的 tar 流。

实测 GNU tar 1.35 / Python 3.12.16：同一 65536 字节文件，实存区间为 (4096, 4096)、(16384, 4096)，另有 (65536, 0) 结束区间；0.0/0.1 与 1.0 的数据起点分别为 1536、2048，数据均仅 8192 字节，下一个普通成员头分别在 9728、10240。按区间恢复的字节与原文件及 `extractfile(info)` 完全一致，SHA-256 相同。

参考：[GNU tar 附录 E：Sparse Formats](https://www.gnu.org/software/tar/manual/tar.pdf#page=223) · [Python 3.12 tarfile](https://docs.python.org/3.12/library/tarfile.html)。
