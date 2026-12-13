# 离线崩溃转储复核

对已有的授权转储只读操作，不启动现场程序。报告记录文件摘要、采集时间、工具版本和证据缺口，不附未清理的全量内存。

1. **日志存在不等于 core 存在。** systemd 的 `coredumpctl info` 提供崩溃事件；列表的 COREFILE 状态要单独查。`missing` 可能是原转储已被移除，`truncated` 表示有内容未存全。`journal` 是存储位置，不是损坏。见 [coredumpctl](https://www.freedesktop.org/software/systemd/man/latest/coredumpctl.html)。
2. **core 是选定映射，不是全进程逐页备份。** Linux `coredump_filter`、映射属性和转储上限都会影响包含范围。比对 core 的段与已有进程映射。对未保存地址写「不可读/未采集」；不能把工具补读的映射、零值或读失败当成采集到的原始字节。见 [Linux core(5)](https://man7.org/linux/man-pages/man5/core.5.html)。
3. **防止把宿主库符号套进目标栈。** 主文件之外也要按现场版本核对共享库；使用已核验的目标库目录作 GDB sysroot，并用 `info files`、`info sharedlibrary` 检查加载来源。匹配不上时保留模块标识和偏移，不用宿主同名库凑源码行。见 [GDB Files](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Files.html)。
4. **先识别崩溃线程，再看其他线程。** 对照转储或日志里报告的信号和线程标识，必要时用 `info threads`、`thread apply all bt` 对照。不要把当前选中的线程、编号最小的线程或最深的栈直接当作触发者。见 [GDB Backtrace](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Backtrace.html)。
5. **栈顶定位故障点，不自动给出根因。** 记录信号、故障指令位置和目标地址的各自来源；调用者保存的返回地址通常处在调用之后。区分当前 PC 与返回地址，按架构和符号化工具核对，不对所有地址盲减一个固定值。
6. **关闭自动加载，避免把转储复核变成脚本执行。** 在隔离环境中用 `gdb -nx -iex 'set auto-load off' <已核对的程序副本> <core 副本>` 读取已有材料，不使用 `run`。这里用初始化阶段的 `-iex`，普通 `-ex` 可能已经太晚。见 [GDB Auto-loading](https://sourceware.org/gdb/current/onlinedocs/gdb.html/Auto_002dloading.html)。
