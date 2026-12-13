# CPython 字节码与 wheel 复核

- **失效模式**：PEP 552 中 flags 最低位为 1 表示 hash；第二位区分 checked 与 unchecked。检查两份构建时同时记解释器、源字节和模式；较新的 CPython 在未显式选模式且设了 `SOURCE_DATE_EPOCH` 时默认 checked hash，不能按时间戳 pyc 的头比较。见 [PEP 552](https://peps.python.org/pep-0552/)和 [py_compile](https://docs.python.org/3/library/py_compile.html)。
- **编译时文件名不是安装路径**：`py_compile` 的 `dfile` 可改变代码对象中的文件名。若同源构建除路径外一致，先对照编译命令与归档入口；异常栈的文件名不能证明机器上曾有同一路径。见 [py_compile](https://docs.python.org/3/library/py_compile.html)。
- **区别磁盘字节码和运行时专化**：CPython 3.11+ 对可信样例可用 `dis.dis(fn, show_caches=True, adaptive=False)` 列缓存槽和未专化视图；`adaptive=True` 的结果可随运行变化。对比构建时保持解释器版本、视图和偏移单位一致。见 [dis](https://docs.python.org/3/library/dis.html)。
- **wheel 标签不替代 `Requires-Python`**：文件名和 `WHEEL` 的标签共同说明解释器、ABI 和平台；`py3-none-any` 不承诺每个 Python 3 小版本都满足 `METADATA` 中的版本下限。先对照现场解释器与标签，不用试装来判断。见 [wheel 格式](https://packaging.python.org/en/latest/specifications/binary-distribution-format/)。
- **`RECORD` 校验是包内一致性**：直接对照 wheel 的成员与 `.dist-info/RECORD`，按条目的算法验证内容，规范使用无补位的 URL-safe Base64 摘要；`RECORD` 自身不要求哈希。对未知来源仍需独立可信的发行包摘要；不要拿安装后重写的 `RECORD` 反验归档。见 [wheel 格式](https://packaging.python.org/en/latest/specifications/binary-distribution-format/)。
