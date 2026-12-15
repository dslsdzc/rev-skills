# 核对 DWARF 源码行

先按[优化后复核](optimized-code.md)和[离线转储复核](../../re-memdump/references/offline-core.md)确认产物、模块地址和帧来源。这里检查行表怎样描述该机器位置。

1. **先看行表和指令，再看单行摘要。** 对同版带符号的 ELF，用 `readelf --debug-dump=decodedline <文件>` 查行表，用 `objdump -dl <文件>` 对照指令。若文件、列、语句标记或序列边界不清楚，再看 `readelf --debug-dump=rawline <文件>`。三者各自提供不同信息，不把它们当三份独立证据。
2. **行表覆盖的是各序列内的地址区间。** 对常见每条指令一个操作的架构，行记录从该地址延伸至同序列的下一条行记录；`end_sequence` 标出首个不属于该序列的地址，不是一行源码。地址落在序列间空隙时，不用上一序列最后一行填空。有多操作指令的目标还要看 `op_index`。
3. **同一地址多行不代表执行了多条指令。** 优化后多条行记录可以共享一个地址；逐条保留列、`is_stmt`，以及工具输出的视图号。用反汇编确认该处有哪些真实操作，不把无地址推进的行记录算作独立机器步骤。
4. **断点候选与崩溃指令分开。** `is_stmt` 标出编译器推荐的断点位置，不是实际停过的记录。诊断以崩溃现场的机器地址为主；不能用附近带 `is_stmt` 的行替代没有此标记的现场地址。
5. **同一源码行可能落在多个基本块。** 文件、行、列都相同时，若有 discriminator，把它和机器地址一起记。它由编译器分配，只用来区分当前构建中的位置，不能当成跨版本编号或执行先后。
6. **行号 0 记为没有对应源码行。** LLVM 的 `llvm-symbolizer --skip-line-zero` 可返回近似行；如启用，报告保留 `approximate`，同时记录原地址。不要把近似行当根因。
7. **源码相同路径也要核对版本。** 文件索引按该行表自己的目录和文件表解释，保留完整路径，别按同名文件合并。二进制和调试信息匹配后，源码仍应来自该构建的提交或生成产物；目录换了可用 GDB `set substitute-path <构建目录> <本地目录>`，它只重写路径，不验证源码版本。
8. **报告分开“映射到哪”和“哪一步出了问题”。** 内联调用点、执行指令对应行、异常处理或合并后的尾部可以出现在不同位置。保留实际指令和定位范围；缺少足够上下文时只报告映射位置，不把对应源码行当作起因。

实测：GCC `-O2 -gdwarf-5 -c` 编译 `process(x)`，先内联 `scale(x)=x*3+7` 再异或 5。`decodedline` 在 .text 偏移 0 列了多行；`objdump -dl` 显示偏移 0 只有一条乘加用的 `lea`，异或在偏移 4。`addr2line -e toy.o -f -i 0` 返回 `scale` 内执行行和 `process` 调用行；这是同一机器位置的两个源码上下文。

参考：[DWARF 5 §6.2 行号程序](https://dwarfstd.org/doc/DWARF5.pdf#page=166) · [LLVM 符号化](https://llvm.org/docs/CommandGuide/llvm-symbolizer.html#options) · [GDB 源码路径](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Source-Path.html)。

## 行表还在，但调试工具不认

1. **先识别调试节的存储形式。** 对包含调试信息的 ELF（也可能是独立调试文件）执行 `readelf -SW <文件>`。普通 `.debug_line` 没有压缩标志；gABI 压缩仍名为 `.debug_line`，带 `C`（`SHF_COMPRESSED`）；旧 GNU 形式通常叫 `.zdebug_line`。仅检索 `.debug_line` 会漏掉旧形式，仅凭节名也分不出普通和 gABI 压缩。
2. **文件范围与解压后范围分开。** gABI 压缩节的 `sh_size` 是文件里压缩节的总大小，节开头还存有压缩头；头里的 `ch_size`、`ch_addralign` 才是解压后的大小和对齐，`ch_type` 区分算法。行表解析、节内偏移及针对该节的重定位按解压后的内容解释，不直接加到压缩节的文件偏移。见 [ELF gABI：节与压缩头](https://gabi.xinuos.com/elf/03-sheader.html)。
3. **在副本上区分压缩支持和行表解析。** 先用 `readelf --debug-dump=rawline,decodedline <原件>` 看能否解码；再用支持该算法的 `objcopy --decompress-debug-sections <原件> <副本>`，用同一个待排查工具读副本。只有副本能读时，优先查工具对 GNU/gABI 封装及 zlib/zstd 的支持；副本也失败时，再查调试文件是否配对、DWARF 版本及行表本身的问题。不要用改写过的副本替换原始符号文件：原来的 `.gnu_debuglink` CRC 是按原文件计算的。
4. **比较行表用解码结果，比较发行件才用原始字节。** 对原件和副本分别解码，比较地址、文件、行列、序列边界等实际条目，忽略因节布局重写而变化的文件偏移。制作对照时，可用 GNU objcopy 的 `--compress-debug-sections=zlib-gabi` 或 `=zlib-gnu` 分别生成副本，再用 `readelf -SW` 确认目标节实际采用了哪种形式。整文件哈希不同，不能据此判断源码行映射不同。见 [GNU objcopy](https://sourceware.org/binutils/docs/binutils/objcopy.html)。

实测：同一份 C 对象经 GNU objcopy 生成 gABI 和旧 GNU 两种 zlib 压缩副本；前者的 `.debug_line` 带 `C`，后者改名为 `.zdebug_line`。分别解压后，`readelf --debug-dump=decodedline` 的输出均与未压缩对象一致。
