# 离线符号定位：栈里的 `??`

仅对已有授权转储和已核验的程序副本操作。先按[离线转储复核](offline-core.md)确定模块、地址和帧来源。

1. **把符号化拆成三项。** 分别记函数名、文件:行、源码正文。能显示函数名但没有行号，可能只读到了符号表；有文件:行但打不开正文，先查源码路径和版本，不换符号包。只有原地址时，保留模块和偏移，不能据 `??` 直接说没有执行到某函数。
2. **检查同版符号是否放在查找路径上。** GDB 可按 Build ID 在调试目录的 `.build-id/xx/其余十六进制.debug` 查找，也可按 `.gnu_debuglink` 在程序同目录、同目录的 `.debug` 或全局调试目录的对应镜像路径查找。先用 `show debug-file-directory` 核对配置，再区分“文件没找到”和“找到的文件身份不符”。
3. **离线复核先固定符号目录和下载行为。** 在支持 debuginfod 的 GDB 上，启动前清空 `DEBUGINFOD_URLS`，并在打开文件前执行 `-nx -iex 'set auto-load off' -iex 'set debuginfod enabled off' -iex 'set debug-file-directory /已核验的符号目录'`；不支持 debuginfod 的构建省略该设置。目录限制不排除程序同目录的查找，因此也要检查那里实际有哪些文件。
4. **同名 `.debug` 不等于匹配。** 有 Build ID 就核对两边；按 `.gnu_debuglink` 查找时还要核对文件 CRC，不能靠改名解决不匹配。测试替换文件时用副本和明确的查找目录；否则工具可能从系统别处命中正确副本，掩盖实验差异。见 [GDB 独立调试文件](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Separate-Debug-Files.html)。
5. **Split DWARF 可能还缺第二层文件。** 如果 `readelf -wN -wi <文件>` 显示 skeleton 单元和 `DW_AT_dwo_name`，检查对应的 `.dwo` 或构建提供的 `.dwp`。DWARF 5 把 DWO ID 写在单元头里；核对 skeleton 和 split 单元的 ID，不凭 `.dwo` 文件名。只打开 split 单元时缺主文件的地址表，不能据此断定包坏了。见 [GCC 调试选项](https://gcc.gnu.org/onlinedocs/gcc/Debugging-Options.html)。
6. **有名字也可能只有精简信息。** ELF 的 `.gnu_debugdata` 是压缩的精简调试数据，可能让栈显示部分函数名，不保证有同版完整行表、局部变量或类型。用 `readelf -SW <文件>` 检查节，再按实际恢复情况记录；普通 `.debug_*` 节也可能带压缩标记，不能只按节名判断。
7. **查源码前保留符号化原文。** 记录原地址、输入模块文件、符号文件及其标识、工具和选项。文件:行已经正确时，按[源码行复核](../../re-binary-core/references/source-lines.md)映射构建路径；不要用工作区当前版本的同名文件补出源码。
8. **只对已核实的地址回填符号。** 用已知入口或另一条同模块的地址验证符号加载成功，再查目标地址。入口能解析而目标仍为 `??` 时，回查该地址是否在映射内、调试信息是否覆盖该范围；不整批套用附近函数名。

实测：GNU Binutils 2.44 对无 Build ID 的自制 ELF，`.gnu_debuglink` 找到正确的 `.debug` 时能返回 `main` 的源码行；移走文件或换为同名、CRC 不符的另一次构建后，返回 `??:0`。另用 GCC 的 `-gdwarf-5 -gsplit-dwarf` 构建样例，核对了 skeleton 与 `.dwo` 的 DWO ID 一致。


### Build ID 相同，文件内容仍可能不同

- Build ID 用于关联链接产物及其调试文件，不是当前文件完整性的校验值。GNU ld 生成的 Build ID 可在剥离、分离调试信息和链接后处理时保留。分别记录 `readelf -n <文件>` 的 Build ID 和 `sha256sum <文件>` 的当前摘要；同 ID 的不同摘要可能来自正常打包，也可能来自内容变化，不能仅凭 ID 判定是同一份发行文件。
- 对疑似经过链接后处理的模块，先用可信发行清单确认文件身份，再用 `readelf -lSW` 核对加载范围、节地址与长度；必要时比较目标代码及其引用数据的实际字节。独立调试文件本就可能不含代码载荷，不拿它的整文件摘要或空节内容当作可执行文件摘要。若不能确认目标范围仍与符号文件对应，保留地址和不确定性。

实测 GCC 14.2 / GNU Binutils 2.44：同一自制程序的未剥离文件、`objcopy --only-keep-debug` 生成的调试文件、剥离后的文件，以及链接后仅更新展示标签的副本，Build ID 全部相同，但四份 SHA-256 均不同。最后一份与原程序的 .text 逐字节一致，展示标签却由 sample A 变为 sample B。由此可见，代码节一致也不能证明引用数据或程序行为一致。

参考：[GNU ld --build-id](https://sourceware.org/binutils/docs/ld/Options.html) · [GDB 独立调试文件](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Separate-Debug-Files.html)。

### 有行号，但看不到局部变量或类型

- **行表可用不代表 Split DWARF 齐全。** 用 `readelf -wN -wL <主文件或匹配的独立调试文件>` 单独验行表；再用 `readelf -wN -wi <文件>` 检查骨架单元。主文件能给出文件和行号时，变量、类型等信息仍可能在 `.dwo` 里。排查时把“行号可用”和“完整调试信息缺失”分开记。
- **找到同名文件后，逐单元核对 ID。** 对 DWARF 5，用同样的 `readelf -wN -wi <候选.dwo>` 读 split 单元头的 DWO ID，与主文件里对应骨架单元比对；`-wN` 避免把自动跟进的文件输出误认成当前文件。若读的是多编译单元的 `.dwp`，用 `readelf --debug-dump=cu_index <候选.dwp>` 核对该单元的签名，不因为包能打开就判定目标单元在里面。参见 [DWARF 5](https://dwarfstd.org/doc/DWARF5.pdf) 的分离调试信息与包索引章节。

对照：GCC `-gdwarf-5 -gsplit-dwarf -O0` 编译后再链接，移走 `demo.dwo`，GNU `addr2line` 仍从可执行文件解析了 `main` 的行号。换入另一次构建的同名 `demo.dwo` 后，骨架单元与候选文件的 DWO ID 不同。

### 没有帧指针时，先查栈展开规则

1. **符号化和展开分别查。** 调试行号有无与能否找到上一帧是两件事；省略帧指针后仍可能有 DWARF 调用帧信息（CFI）。用 `readelf -SW <同版 ELF>` 查 `.eh_frame`、`.debug_frame`；再用 `readelf --debug-dump=frames-interp <文件>` 查覆盖目标地址的 FDE。只看到节名或 `.eh_frame_hdr`，还不能确认目标函数有规则。
2. **按当前 PC 选规则，不拿入口算整帧。** 先将现场 PC 换成同版 ELF 地址，找覆盖该点的 FDE 和对应行（也要读 CIE 给出的初始规则）。在解读返回地址形成的上层帧时，遵循展开器对调用点和信号帧的处理，不对所有帧机械减一。用 `objdump -d` 对照栈指针调整前后的规则变化。
3. **展开规则仍需要现场数据。** CFA 是规则定义的基准地址，不必等于帧指针；例如表里的 `c-8` 表示从 CFA 减 8 的内存位置恢复寄存器。若目标寄存器或该段栈内存没采到，记录首次无法恢复的帧与缺失数据，别把扫描到的疑似返回地址填成确定调用链。

实测：GCC 在 x86-64 上用 `-O2 -g -fomit-frame-pointer -fasynchronous-unwind-tables` 编译自制 C 程序，再用 `strip --strip-debug` 生成副本。`report` 没有建立帧指针，栈调整前后的 CFA 分别为 `rsp+8`、`rsp+32` 和恢复后的 `rsp+8`。同条件构建的 `_Unwind_Backtrace` 对照仍返回落在 `report` 和 `main` 符号范围内的地址。

参考：[DWARF 5 §6.4 调用帧信息](https://dwarfstd.org/doc/DWARF5.pdf) · [GCC 展开表选项](https://gcc.gnu.org/onlinedocs/gcc/Code-Gen-Options.html) · [GNU readelf](https://sourceware.org/binutils/docs/binutils/readelf.html)。
