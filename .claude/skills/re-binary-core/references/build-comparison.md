# 跨构建函数比对

适用于自有或获授权程序的构建产物。结果记录为“构建 A 的符号或地址范围 → 构建 B 的符号或地址范围”，允许一对多、多对一和找不到独立入口。

## 先确认比较口径

1. **保留两个原始产物及各自的构建条件。** 记架构、ABI、编译器/链接器版本、优化级别、LTO 和链接方式。源码相同但条件不同时，先归因到构建差异；不明确的选项留“未知”，不凭指令风格猜版本。
2. **每份符号文件先和自己的产物配对。** ELF 对照 Build ID，或用 `.gnu_debuglink` 记录的 CRC 核对独立调试文件。不能用 A 的调试信息给 B 标注，即使两个文件同名、同版本号。见 [GDB 独立调试文件](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Separate-Debug-Files.html)。
3. **报告写模块和地址口径。** 同一构建的运行时地址先按实际映射换算成映像地址，再查符号；不同构建各用各的映像坐标。记录地址时注明 ELF 虚拟地址、PE RVA 或文件偏移，不能拿相同数字当作跨构建匹配。
4. **ELF 去符号后先区分两张符号表。** 普通 `nm` 未列出名字时，检查 `readelf --dyn-syms -W <文件>`。动态表可能仍保留导出，但不覆盖内部函数；动态表也没找到时，仍需检查调用者或同版调试信息。

## 核对代码对应关系

5. **可重定位对象先看重定位，再比指令。** 对两边的 `.o` 用 `objdump -dr` 核对符号、重定位类型和加数；未链接的调用占位字节不能当最终目标。对已链接文件，不能因为静态重定位记录不见了就忽略地址引用。见 [GNU objdump](https://sourceware.org/binutils/docs/binutils/objdump.html)。
6. **只把已识别的地址引用换成符号或段内目标。** 相对位移随布局改变，常量操作数也可能长得像地址。只归一化能用重定位、指令语义或符号佐证的引用，保留掩码、阈值和比例常量；保留原始反汇编供复查。
7. **签名差异先查调用边界。** 比较同一 ABI 下的真实实参传递和函数体读取；GCC 的 IPA-SRA 可把聚合参数拆开或移除未使用参数。内部专化入口的参数数目不能直接覆盖原公开接口的类型。见 [GCC 跨过程优化选项](https://gcc.gnu.org/onlinedocs/gcc/Optimize-Options.html)。
8. **跨单元内联要追到调用者。** LTO 构建中符号和原调用都消失时，从调用者找原计算与结果去向；查不到对应行为时保留未知。保留“独立函数 → 调用者内指令范围”的记录，不为内联范围伪造入口。见 [LLVM 链接期优化](https://llvm.org/docs/LinkTimeOptimization.html)。
9. **匹配遇到同形函数时记录反证。** 候选如共享同一个错误字符串、导入调用或基本块形状，沿参数来源和返回值去向再核对；两个证据若都来自同一次符号传播，只算一份。仍有多个候选就列出各自独有证据，暂不转移名称。
10. **行为对照写明覆盖范围。** 对自有构建用同一组输入分别核对返回值、输出和约定的副作用，把二进制映射结论与样例结果分开。一次输出相同不能证明函数等价。

小例：两个 C 文件分别定义 `unsigned curve(unsigned x) { return x * 3u + 7u; }` 与调用 `curve((unsigned)argc)` 后打印结果的 `main`。GCC 的 `-O2 -g` 构建保留独立 `curve`；加 `-flto` 后独立入口消失，`main` 中仍能核对乘加和打印实参。两份可执行文件各传一个参数，输出都为 13；该结果只验证这个输入。

## 符号在哪一步消失

从同一次构建保留目标文件、链接完成但还未剥离的文件、最终发货文件，以及链接 map。逐对比较相邻阶段；从源码直接跳到发行包，通常只能确认“没找到名字”。

| 第一次找不到的位置 | 下一步核对 |
| --- | --- |
| 对象文件里就没有独立符号 | 看对象里是否有 IR；若已有机器码，在调用方核对相应计算。能对应到指令才报告内联，否则先写“未找到独立定义”。 |
| 归档里有，链接完成后没有 | 先看 map 有没有选入成员，再查节回收、COMDAT 或 ICF 的记录；[链接对象复核](link-objects.md)有各自的判据。 |
| 链接完成时有，发货文件只少了名字 | 对照实际剥离或打包步骤、普通符号表和动态符号表。若要证明代码仍在，还要比对函数所在代码范围，不能只凭工具提示“已剥离”。 |
| 普通表仍有定义，只有动态表没有 | 核对可见性和导出脚本；这时报告“未动态导出”，不报告“函数消失”。见 [ELF 动态导出](../../re-imports/references/elf-symbol-versions.md)。 |

核对剥离前后的机器码时，按同版 ELF 的实际段节映射分别定位。可对副本使用 `objcopy --dump-section .text=before.bin linked linked.copy` 和 `objcopy --dump-section .text=after.bin shipped shipped.copy`，然后 `cmp before.bin after.bin`。这只证明所比的 `.text` 内容一致；代码在别的节则比较对应范围。见 [GNU strip](https://sourceware.org/binutils/docs/binutils/strip.html)、[GNU objcopy](https://sourceware.org/binutils/docs/binutils/objcopy.html)。

实测三种情况在同一个 C 小程序里同时出现：`bump` 强制内联，`app.o` 就没有它的独立名字；`unused_entry` 在对象里有定义，链接器日志记录其输入节被回收；`keep` 在链接后仍有定义，`strip` 后名字消失，但前后 `.text` 逐字节一致。两份可执行文件的样例均正常退出。

## 只换构建目录，目标文件也变了

1. **先在两个目录受控重建。** 固定源码、工具链和编译参数，记录工作目录及传给编译器的源文件路径（相对或绝对），先比未链接的 `.o`。如果对象相同、最终产物不同，再查链接和打包。
2. **分别检查调试路径和程序数据。** 用 `readelf --debug-dump=info --debug-dump=decodedline <对象>` 核对编译目录、源文件和行表；用 `objdump -s <对象>` 定位程序使用的路径字符串，它可能在独立的只读节。单凭 `strings` 看见绝对路径，不能判断去掉调试信息后路径是否还在；指令字节相同也不能证明程序使用的数据相同。
3. **GCC 按路径来源选映射。** `-fdebug-prefix-map=旧根=新根` 改调试信息；`-fmacro-prefix-map=旧根=新根` 改 `__FILE__`、`__BASE_FILE__` 和 `__builtin_FILE()` 产生的路径；需要两类都改时用 `-ffile-prefix-map=旧根=新根`。宏路径如果会被打印或参与比较，映射后要测实际输出或行为。见 GCC [调试选项](https://gcc.gnu.org/onlinedocs/gcc/Debugging-Options.html)、[预处理选项](https://gcc.gnu.org/onlinedocs/gcc/Preprocessor-Options.html)和[通用选项](https://gcc.gnu.org/onlinedocs/gcc/Overall-Options.html)。
4. **核对映射结果和源码定位。** 用 `cmp a/demo.o b/demo.o` 检查整份对象，再核对调试信息和程序输出。映射后 GDB 找不到源码时，用 `set substitute-path /src /实际源码根` 指回对应构建的源码。若对象仍不同，定位首个不同的节，再检查生成文件、显式写入的字符串或构建参数等其他输入。见 [GDB 源码查找](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Source-Path.html)。

实测：用 GCC 14.2 在两个目录分别执行 `gcc -O2 -g -c "$PWD/demo.c" -o demo.o`，其中 `main` 调用 `puts(__FILE__)`。原始对象的 `.text.startup` 字节一致，但整份对象和运行输出不同。分别单加调试映射或宏映射时，另一处原始路径仍在；两边各自加 `-ffile-prefix-map="$PWD"=/src` 后，对象逐字节相同，输出均为 `/src/demo.c`。这个小例没有覆盖其他不可复现来源。
