# ELF 可重定位对象：读符号与重定位

先用 `readelf -hW file.o` 确认是 `ET_REL`。这里讨论普通 ELF 对象文件，不把这些坐标套到已链接的程序上。

1. **地址记为“节 + 偏移”。** `readelf -sW` 的普通已定义符号，`Ndx` 指向节索引，`Value` 是节内偏移；拿 `readelf -SW` 对上节。两个函数的 `Value` 都是零，可能只是都在各自节的开头，不能按值合并。
2. **特殊节索引单独解释。** `UND` 是这个对象里的未定义引用，值为零不表示调用空地址，也不说明最终一定要动态导入。`ABS` 不按节换算；`COM` 的 `Value` 是对齐要求，`Size` 是预留大小，未分配最终地址。
3. **先找重定位修改的是哪个节。** `readelf -rW` 按重定位节列出记录。对 `ET_REL`，`r_offset` 是被修改节内的偏移，不是整个文件的偏移或跳转目的地。按重定位节的 `sh_info` 找目标节，按 `sh_link` 找关联的符号表，不从节名后缀猜。
4. **加数按记录类型读。** `RELA` 有显式 `r_addend`；`REL` 的隐式加数要从被修改位置按该架构的重定位类型解码，不能一律当整字整数。给指令加注释时同时保留类型、符号和加数。
5. **调用位移与链接引用分开。** 用 `objdump -dr file.o` 对照指令和重定位。指令的暂存值可能显示为跳到下一条指令，但重定位记录引用另一个符号；报告应写该符号引用，最终目标留到链接产物确认。
6. **不是每条重定位都是调用。** 先看被修改的位置属于指令、数据、调试信息还是展开表。同一个函数可能被调用指令、函数指针和 `.eh_frame` 同时引用。只有指令语义支持时才记作调用边。
7. **文件字节要核实节是否实际存储。** 对有文件内容的节，节内偏移在范围内时可用 `sh_offset + 偏移` 回到文件。`SHT_NOBITS`（常见如 `.bss`）的 `sh_size` 不代表有可读的文件字节，不能去读同一偏移碰巧落到的其他节。

实测：用 GCC `-ffunction-sections -fcommon` 编译两个函数，`first` 和 `second` 的符号值都是 0，但分处不同节。未链接的 `call` 被显示成指向下一条指令，重定位却是 `external_value-4`；另一个 `total` 符号的 `COM` 值 4 是对齐要求。

参考：[ELF gABI：符号表](https://gabi.xinuos.com/elf/05-symtab.html) · [ELF gABI：重定位](https://gabi.xinuos.com/elf/06-reloc.html)。

## 目标文件能否一起链接

1. **先核对链接实际收到的文件。** 用构建日志或链接器跟踪（GNU ld 的 `-t`；两次 `-t` 也列归档成员）看选中的路径。对报错对象用 `readelf -hW` 查 `Class`、字节序、`Machine` 和 `Flags`；平台有扩展属性时用 `readelf -A`。静态库外层是归档，核对被选成员的 ELF 头，别拿库名里的 `32` 或 `64` 当证据。
2. **ELF 类别与指令集分别读。** 在 GNU x86 工具链，GCC `-m32` 生成 ELF32/Intel 80386，`-mx32` 生成 ELF32/x86-64，`-m64` 生成 ELF64/x86-64。前两者的指针同为 32 位，却使用不同指令模式；后两者同为 x86-64，指针宽度和对象格式不同。保留实际编译、链接的目标选项，不能只看主机的 `uname -m`。
3. **把链接器目标和运行库依赖分开检查。** 对自己的纯目标文件，可用 `ld -m <仿真名> -r <输入.o> -o probe.o` 做不引入启动文件或 libc 的对照（`ld -V` 查看支持的仿真）。即使成功，也只说明这次可重定位链接能完成；完整链接仍需检查目标启动文件和库，动态成品的解释器及依赖可用 `readelf -lW` 和 `readelf -dW` 核对。
4. **头部相同仍需核对跨对象调用。** `Machine` 和 `Class` 对上、链接也通过，不能据此断定调用约定一致。在调用点与被调函数两边用 `objdump -dr` 比较实参寄存器、栈及返回约定；函数声明或编译选项里显式指定的 ABI 也要查。参见 [C++ ABI 复核入口](../../re-cpp-abi/SKILL.md)。

实测：GCC 14.2 把返回 `sizeof(void *)` 的函数编成三个对象，常量分别为 4、4、8。GNU ld 的 `elf32_x86_64` 仿真能对 x32 对象做 `-r`，但拒绝 i386 对象；`elf_x86_64` 拒绝同一个 x32 对象。另将二参减法分别用 `-m64 -mabi=sysv` 和 `-m64 -mabi=ms` 编译，两个 ELF 头相同，但取参分别用 `edi/esi` 和 `ecx/edx`。

参考：[GCC x86 选项](https://gcc.gnu.org/onlinedocs/gcc/x86-Options.html) · [GNU ld 选项](https://sourceware.org/binutils/docs/ld/Options.html) · [GNU readelf](https://sourceware.org/binutils/docs/binutils/readelf.html)。
