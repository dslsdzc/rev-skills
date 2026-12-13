# 调用约定复核

用于读自有或授权产物，验证反编译原型。不按猜出的原型调用未知程序。每次留下构建、架构、ABI、调用点及被调方实际使用位置。

1. **先认调用边界，而非只认 CPU。** Windows x64 和 SysV AMD64 用同一指令集但传参规则不同；手写汇编、FFI 和 ABI 适配层也可能在同一模块内转换规则。以明确的编译目标和实际这条调用边作证，不用文件格式替代检查。
2. **混合参数看槽位还是看寄存器类。** 默认 Windows x64 的前四个参数按位置选整数或浮点槽；SysV AMD64 的常规整数与浮点寄存器分别排队。如 C 原型 `f(int, double, int)`，Windows 读 RCX、XMM1、R8，SysV 读 RDI、XMM0、RSI 的相应宽度。先拿同 ABI 的小样例核对，再调整反编译签名。
3. **Windows shadow store 不代表实际传了四参。** 调用方会预留 32 字节寄存器 home space，参数少也要留。栈帧还可能含对齐、保存寄存器和临时区；不能从 `sub rsp` 的立即数除以 8 得参数个数。
4. **隐藏返回地址不算源码形参。** 先查调用方是否传出结果缓冲区、被调方是否写回、返回后调用方是否读取。按 ABI 跟踪，例如 AAPCS64 的间接结果位置用 x8，不因此平移 x0 起的常规实参。
5. **可变参数的辅助值不要重复计数。** Windows x64 的可变参数调用可能把同一浮点参数放到同位整数寄存器及 XMM；SysV AMD64 的可变参数调用用 AL 携带用于传参的向量寄存器个数上界。这些是 ABI 辅助数据，不是源码多出的参数。
6. **AAPCS64 的小结构不能仅按大小定传法。** 同质浮点聚合（HFA）受成员类型、数量及可用 FP/SIMD 寄存器影响；同样字节数的混合结构不一定走同一通道。标明目标是否遵循标准 AAPCS64，再按成员布局和调用方写入来定类型。

规范：[Microsoft x64](https://learn.microsoft.com/en-us/cpp/build/x64-calling-convention) · [x86-64 psABI](https://gitlab.com/x86-psABIs/x86-64-ABI) · [Arm AAPCS64](https://github.com/ARM-software/abi-aa/blob/main/aapcs64/aapcs64.rst)。
