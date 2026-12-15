# 优化后二进制复核

适用于自有或授权程序的发布构建比对。先保留现场产物及匹配的调试信息；重新构建的包只作对照，不用它的地址替换现场地址。

1. **内联层不是物理栈帧。** 对已按模块和地址空间校正的地址，用 `addr2line -e <同版文件> -f -i <地址>` 查内联链，分别记机器位置、内联函数及调用位置；不要按输出行数统计真实栈深度。见 [GNU addr2line](https://sourceware.org/binutils/docs/binutils/addr2line.html)与 [GDB 内联函数](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Inline-Functions.html)。
2. **尾调用缺中间帧不等于没执行。** 优化器可复用调用者的返回路径，调试器也可能借 DWARF 调用点信息补出逻辑帧。对照机器指令与调试器标记，区分真实、推断和无法恢复的帧，别凭栈行数推递归次数。见 [GDB Tail Call Frames](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Tail-Call-Frames.html)。
3. **同一地址可能对应多个来源。** 相同代码折叠或符号别名会让多个名字共享入口。先查原链接记录和同版符号，保留有依据的别名；不能只凭符号化工具选出的一个名字断言源码调用的是哪一个。 要区分链接器折叠、编译阶段合并和显式别名，见[两名同址复核](link-objects.md#两个名字为什么指向同一地址)。见 [GCC 优化选项](https://gcc.gnu.org/onlinedocs/gcc/Optimize-Options.html)。
4. **发布版找不到某个独立函数，先查构建差异。** 内联、消除未使用代码、跨过程专化和去符号都可能表现为少了函数名。对照同批链接产物、调试信息和调用者；需要验证时用相同输入对比自有项目的优化与非优化构建，别拿非优化地址当现场坐标。
5. **没有帧指针不一定不能回溯。** 调试器可能使用展开元数据；有帧指针编译选项也不保证每个函数都保存帧指针。回溯断在某处时先记可用的展开信息与缺失位置，栈内碰巧像代码地址的字不能补成已证实的调用帧。见 [GCC 帧指针选项](https://gcc.gnu.org/onlinedocs/gcc/Optimize-Options.html)。
6. **参数入口值、当前值和未知值分开。** 符号输出的 `val@entry` 是入口值，不是暂停时的当前值。`<optimized out>` 表明调试器未恢复该位置的值，不能写成 0、空指针或沿用上次看到的值。见 [GDB Print Settings](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Print-Settings.html)。

## 行号能查到，但变量显示 `<optimized out>`

1. **按当前指令找变量的位置描述。** 用 `readelf -wi <匹配的 ELF 或调试文件>` 找当前函数、作用域或内联实例内对应的变量条目，再读 `DW_AT_location`。若它引用位置列表，用 `readelf -wo` 查 `.debug_loc` 或 `.debug_loclists`。同名局部变量要先区分实例；源码行号相同也可能对应不同的指令地址。
2. **按地址范围选表达式。** 运行时 PC 先换成该构建的 ELF 地址，再检查列表的半开区间 `[起点, 终点)`、基址和适用的默认条目；有 GNU 位置视图时，同一地址还可能对应不同视图。当前点没有适用描述时，记录“此处无法从调试信息恢复”，不要套用前一个范围的寄存器。
3. **先辨别位置还是值。** `DW_OP_reg*` 指定寄存器，`DW_OP_fbreg` 以该帧的 DWARF frame base 为基准（不能直接当硬件帧指针），`DW_OP_stack_value` 表示计算结果就是值，无需再解引用。有 `DW_OP_piece` 时按各片段拼合，缺片段就保留未知；变量条目若提供 `DW_AT_const_value`，也不必寻找内存槽。
4. **用同版指令和现场复核。** 用 `objdump -dr` 对照范围内的读写；现场若缺寄存器或内存，即使表达式存在也可能求不出值。自己重编的 `-Og -g` 对照可帮助理解代码，但不能把新构建的位置套回旧产物。

实测：GCC `-O2 -gdwarf-5` 编译的小函数先计算 `n = x + 3`，再加 5；用空的内联汇编约束保留两步。在函数入口，`n` 已出现在变量表但没有可用位置；第一条 `lea` 完成后，位置列表才将其描述为 `rax`。后续 `add` 改变的是值，变量仍在同一寄存器。

参考：[DWARF 5 §2.6 位置描述](https://dwarfstd.org/doc/DWARF5.pdf) · [GCC 调试选项](https://gcc.gnu.org/onlinedocs/gcc/Debugging-Options.html)。
