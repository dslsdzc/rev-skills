# Cargo 构建产物复核

- **以构建消息定位产物**：可信项目运行 `cargo build --message-format=json` 后，取 `reason=compiler-artifact` 的 `target`、`filenames` 与 `executable`；库等非可执行目标可没有 executable。不要猜 `target/release/<包名>` 就是本次产物。见 [Cargo 外部工具](https://doc.rust-lang.org/cargo/reference/external-tools.html#json-messages)。
- **区分声明的 feature 与实际启用的 feature**：记录目标、包、CLI feature 参数，按同一目标用 `cargo tree -e features -i <依赖>` 查谁启用它；别把 Cargo.toml 的可选项当启用证据，最终核对构建消息给出的 features。见 [cargo tree](https://doc.rust-lang.org/cargo/commands/cargo-tree.html)。
- **锁文件和依赖图验收**：`cargo metadata --format-version=1 --locked` 用于按锁文件读取依赖解析资料；`--no-deps` 适合只看 workspace，不能作为传递依赖清单。已离线缓存且要求不访问网络时按需加 `--offline`；命令需在可信工程的环境下运行。见 [cargo metadata](https://doc.rust-lang.org/cargo/commands/cargo-metadata.html)。
- **release 不等于没有调试信息**：`debug` 控制生成量，`strip` 控制剥除，`split-debuginfo` 可把调试信息放到随附文件。结合实际生效 profile 与最终交付件判断，别从 `nm` 无输出推断整个发行包都没有符号。见 [Cargo profiles](https://doc.rust-lang.org/cargo/reference/profiles.html)。
- **宿主 cfg 不能代替目标 cfg**：交叉编译用 `rustc --print cfg --target <triple>` 核对架构、OS 和 ABI 相关条件，另记生效的 `target-feature` 配置。此命令不会告诉你项目启用了哪些 Cargo features。见 [rustc 命令行参数](https://doc.rust-lang.org/rustc/command-line-arguments.html)。
