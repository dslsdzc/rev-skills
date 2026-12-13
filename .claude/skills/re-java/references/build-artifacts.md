# JAR 分发与 class 文件复核

- **版本目录不自动启用覆盖**：按 JAR 规范，先看 manifest 的 `Multi-Release: true`，再根据目标 JDK 与实际是否存在该类的版本条目选层。基础层、选中层和目标 JDK 分开记。见 [JAR 规范](https://docs.oracle.com/en/java/javase/21/docs/specs/jar/jar.html#multi-release-jar-files)。
- **`javap` 不替你选择现场版本**：普通 classpath 调用可能展示基础条目。用 `jar tf` 先列成员，选择确定的 ZIP 路径，只对该 class 副本运行 `javap -v`；用版本分支时保留路径作为证据。见 [javap](https://docs.oracle.com/en/java/javase/21/docs/specs/man/javap.html)。
- **识别预览 class**：较新的 class 若 minor 为 65535，依赖该 major 对应发行版的预览特性，不能只凭 major 判定更高版本 JVM 能加载。记录 major、minor 和目标 JVM 是否允许预览。见 [JVMS §4.1](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-4.html#jvms-4.1)。
- **依赖分析标注目标版本和盲区**：对同一 Multi-Release JAR 用 `jdeps --multi-release <目标主版本> <包>`，或用 `base` 看基础层；遇到 missing 先核对分析用 classpath/module path。静态依赖结果不包含所有反射或运行时才决定的类。见 [jdeps](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jdeps.html)。
- **JAR 中有签名文件不等于成员全签**：用 `jarsigner -verify -strict -verbose -certs <包>` 查看每项状态、证书和严重警告，记录验证 JDK。不能拿一个已签名项代替整包覆盖；旧算法在目标 JDK 上可能已禁用。见 [jarsigner](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jarsigner.html)。
