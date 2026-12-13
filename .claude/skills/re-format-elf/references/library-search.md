# GNU/Linux ELF 库搜索路径

适用于 glibc 加载器的依赖排查；其他加载器另查规则。对目标环境中的实际部署包逐个用 `readelf -dW <文件>` 查 `NEEDED`、`SONAME`、`RPATH`、`RUNPATH`，不要运行来路不明的 ELF。

1. **先找报错库是谁的直接依赖。** `app → libmid → libleaf` 中，`libleaf` 缺失时先读 `libmid` 的动态表，不只检查 `app`。保留哪份文件声明了这条 `NEEDED` 和所需库名。
2. **`RUNPATH` 只管声明它的对象自己的直接依赖。** 主程序有 `RUNPATH` 并能加载 `libmid`，不能据此认为同目录的 `libleaf` 也能被找到。旧 `RPATH` 可影响后代的搜索；有 `RUNPATH` 时不要再把同一对象的 `RPATH` 算进去。对自有部署，优先让声明依赖的对象带上正确的 `RUNPATH`，而不是把主程序改回旧标签。
3. **从标签所属对象展开 `$ORIGIN`。** 主程序在 `bin/`、库在 `lib/` 时，两者的 `$ORIGIN` 不同；构建参数用单引号保护字面量，发布前检查成品标签里的值。不要按当前工作目录展开。
4. **`NEEDED` 含斜杠时先查记录的路径。** glibc 会将它当作相对或绝对路径处理，而不是把它当库名走通常的目录搜索。安装树移动后报错时检查实际写入的字符串，不能只调 `RUNPATH`。
5. **构建能链接不代表安装包能加载。** GNU ld 的 `-rpath-link` 可在链接阶段找到共享库的依赖，但不会写入运行时搜索标签。`-L` 让链接器找到 `-l` 指定的库，也不能代替发行文件里的运行时配置。以部署副本的动态表和干净环境中的自有测试为准。
6. **候选路径与现场结果分别记录。** 目标环境的库缓存、默认目录和环境变量会影响结果（glibc 安全执行模式会忽略 `LD_LIBRARY_PATH`）。开发机碰巧装过同名库时，能启动不代表安装包完整；已有进程或转储时用实际映射验证。对找到的候选库再做[符号版本核对](../../re-imports/references/elf-symbol-versions.md)。
7. **移除环境变量后重测自有样例。** 借临时环境变量能启动，只说明多了一个搜索来源。要确认包修好了，移除开发机额外配置，再验证实际安装目录中的直接和间接依赖；记录成功加载哪份库，不只看退出码。

实测：自制 `app → libmid → libleaf`，两库都在 `lib/`。只有 `app` 的 `RUNPATH=$ORIGIN/lib` 时，报错缺 `libleaf`；给 `libmid` 加 `RUNPATH=$ORIGIN` 后，程序正确返回样例输出 7。用于对照的旧 `RPATH` 构建也能找到间接库。

参考：[glibc ld.so(8)](https://man7.org/linux/man-pages/man8/ld.so.8.html) · [GNU ld 选项](https://sourceware.org/binutils/docs/ld/Options.html)。
