# 目标文件初判：原生代码还是链接期 IR

先区分“目标文件是什么格式”和“里面有什么代码表示”。`.o` 扩展名、ELF 的 `ET_REL`、以及机器架构字段都不能单独回答第二个问题。

1. **查节的类型、标志和大小。** ELF 用 `readelf -hSW <对象>`。普通原生目标文件可含多个非空可执行节，例如开启函数分节后代码在 `.text.<函数>`；只看 `.text` 会误判。节的可执行标志是线索，仍要核对内容和指令范围。
2. **GCC 的 slim LTO 和 fat LTO 分开。** `.gnu.lto_*` 是 GCC LTO 数据线索。先确认有没有非空、可核对的原生实现：slim 对象可只有 IR，fat 对象同时保存 IR 和原生代码。两种对象都可显示为同一架构的 ELF。见 [GCC LTO 选项](https://gcc.gnu.org/onlinedocs/gcc/Optimize-Options.html)。
3. **LLVM bitcode 先识别封装。** `.o` 也可能直接装 LLVM bitcode，而不是 ELF 或 Mach-O；有时 bitcode 还会放在原生容器的节中。分别记录外层格式、bitcode 所在范围及原生节，使用与生产工具链兼容的解析器；解析器报版本不支持，不直接判文件损坏。见 [LLVM Bitcode 格式](https://llvm.org/docs/BitCodeFormat.html)。
4. **符号名不能证明有可反汇编的函数体。** 工具可经 LTO 插件读出 IR 符号。记录符号来源，再对照原生节和符号所在地址；只有符号时可以确认名字，不能据此标注机器码范围。
5. **归档按成员判断。** 用 `ar t` 看成员；同一个静态库可混合普通目标文件与 LTO 对象。若是 GNU thin archive，成员是对外部文件的引用，必须核对那些文件是否齐全，不能把归档本身当成完整副本。见 [GNU ar](https://sourceware.org/binutils/docs/binutils/ar.html)。
6. **调查成品行为时，以最终链接产物为准。** fat 对象中的原生代码是可供非 LTO 链接使用的实现；实际启用 LTO 时，链接器插件可重新生成代码，使函数消失、被内联或改变布局。要查实际指令和地址，就用同一次链接的成品；若只有中间对象，报告能确认到哪一层。
7. **按问题分流。** 格式、节、重定位走 [[re-format-elf]]；需要解释未链接的符号和地址时，见[ELF 可重定位对象](../../re-format-elf/references/relocatable-objects.md)；只看到 IR 时，先查 IR 类型和工具链版本，不送给本机反编译器；比较中间对象与成品时按[跨构建函数比对](build-comparison.md)核对对应关系，不强配地址。

实测：同一个 C 函数分别生成普通、slim LTO 和 fat LTO 三份 x86-64 ELF 对象。三者的文件类型相同；slim 有 `.gnu.lto_*` 但 `.text` 为零，fat 同时有 LTO 节和原生指令。只看文件头或扩展名区分不出来。

## 静态库里的函数有没有进入成品

以 GNU ld 的 ELF 构建为例。核对顺序：归档成员 → 链接器选入的对象 → 保留的节 → 成品。

1. **先确认函数在哪个成员。** `ar t lib.a` 列成员，`nm -A --defined-only lib.a` 查定义和归属；LTO 对象需要能读相应 IR 的符号工具。库里有定义只证明编译产物里有它，不代表最终链接了该成员。
2. **用同次链接的 map 查成员为什么被选入。** 对自有构建加 `-Wl,-Map=app.map`；GNU ld 的 map 可列出被选入的归档成员，以及触发选入的引用。仅看到一个 `LOAD lib.a` 不等于所有成员被选入。多个库都定义同名符号时，检查实际选入的库和成员，不按文件名猜。
3. **成员选入后，节仍可能被回收。** 开启 `--gc-sections` 时，按输入节看 map 的丢弃部分或 `--print-gc-sections`。用 `-ffunction-sections` 构建时，同一成员里的两个函数可一留一删；没有独立输入节时，不能把回收日志当作逐函数名单。
4. **强制选入归档成员和强制保留节是两回事。** `--whole-archive` 改的是成员选择，不能据此推断节会避开回收；如项目依赖未被普通调用引用的登记表，检查链接脚本的保留规则（例如 `KEEP`）和 map 中对应的输出范围。
5. **缺符号名时区分三种结论。** 未选入、输入节被移除、成品不再保留该独立名字，证据不同。已剥离符号的文件用同次构建的 map 或调试文件核对；若开启 LTO，还要考虑内联或重写。没有同版证据时，只写“未找到独立符号”。
6. **不要把重建结果当历史证据。** 留存成品标识与对应 map，写明链接器、优化及回收选项。只有后来重建的一份 map 时，将它标为实验，并分别报告归档中存在、链接选入、成品可定位的结果。

实测：样例库的 `both.o` 提供 `used` 和 `unused_in_member`，`other.o` 提供 `unused_member`。map 记录 `main.o` 引用 `used`，所以选入 `both.o`；回收日志另记 `.text.unused_in_member` 被删。没有选入 `other.o`，因此这两种“成品没有该函数”的原因不同。

参考：[GNU ld 选项（链接 map、归档与节回收）](https://sourceware.org/binutils/docs/ld/Options.html) · [GNU ld KEEP](https://sourceware.org/binutils/docs/ld/Input-Section-Keep.html)。
