# C++ 模板与 ELF COMDAT

不同编译单元可能各生成一份相同的模板实例。ELF COMDAT 以组签名去重，不需要先比较机器码。以下是 ELF / Itanium C++ ABI 的读法，不能直接套到 COFF。

1. **先看输入对象的组签名。** 用 `readelf --section-groups a.o b.o` 核对是否都有 `GRP_COMDAT` 和同一个签名，再用 `readelf -sW` 对照修饰名与节索引。节名相同或 `nm` 都显示 `W`，都不能单独证明发生了 COMDAT 去重。
2. **记录整个组，不只记函数代码节。** COMDAT 按组保留或丢弃；组可能还含关联的重定位或只读数据。用组表确认实际成员，别把同一对象文件里所有节都归进该组。
3. **用同次链接的 map 确认来源。** GNU ld 的 `-Wl,-Map=app.map` 可核对被丢弃和进入输出的输入节及其所属对象。成品中的 `nm -C` 只证明还剩哪个符号，不能独自证明哪份输入提供了它。
4. **区分三种减少代码的原因。** 同签名的 COMDAT 组选一份；ICF 可让不同符号共用相同输出代码；节回收移除未被保留的节。成品只剩一处函数地址时，回到组表、链接 map 或对应日志，不能凭数量判原因。
5. **交换输入顺序只用于验证具体构建。** 两份定义来自同一头文件且无语义差异时，可在自有小样例里只改对象顺序，观察 map 的来源是否改变。不要把“这次选第一个”推广到归档、LTO 或其他链接器；链接成功也不证明多个定义符合 C++ 单一定义规则。
6. **没有输入或同版 map，就把来源标为未知。** 成品可能不保留原始 COMDAT 组；不能根据最终节名、符号类型或调试器列出的源码文件反推是哪一个对象获选。

实测：GCC 把同一个 `twice<int>` 模板实例编进 `red.o` 和 `blue.o`，两个对象的 COMDAT 签名相同。用 GNU ld 直接链接这两个对象，交换它们的顺序会改变 map 中保留的对象；两个成品仍各只有一个 `twice<int>` 定义，样例结果相同。

参考：[ELF gABI 节组](https://gabi.xinuos.com/elf/03-sheader.html#section-groups) · [Itanium C++ ABI：Vague Linkage](https://itanium-cxx-abi.github.io/cxx-abi/abi.html#vague)。
