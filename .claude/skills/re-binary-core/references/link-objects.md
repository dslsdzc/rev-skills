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
