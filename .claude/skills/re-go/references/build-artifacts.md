# Go 构建元数据与产物复核

- **Go Build ID 与文件摘要分开**：`go tool buildid <文件>` 读的是 Go 构建标识，不能替代逐字节哈希，也不是模块版本。对比交付件仍要算 SHA-256；ELF 的 GNU Build ID 则单独用 `readelf -n` 查。见 [Go Build ID 命令](https://pkg.go.dev/cmd/buildid)。
- **VCS 字段缺失不代表没有 Git**：`vcs.revision`、`vcs.modified` 要看是否启用了可用的 VCS 标记，`-buildvcs=false` 会禁用。保留 `go version -m` 的实际输出；有 revision 时也要把修改状态一起记录。见 [Go 1.18 发布说明](https://go.dev/doc/go1.18)。
- **模块版本看替换关系**：报告 `go version -m` 中的 dep 时一并保存紧随其后的替换项。被替换的原路径和版本只是解析入口，本地目录替换未必含版本或校验值，不能把原模块版本当成最终代码。见 [Go Modules](https://go.dev/ref/mod#go-mod-file-replace)和 [debug.BuildInfo](https://pkg.go.dev/runtime/debug#BuildInfo)。
- **核对编译目标与参与文件**：对可信构建工程，保留 `go env GOOS GOARCH CGO_ENABLED` 与显式 `-tags`，用同一条件下 `go list -json` 的 GoFiles、CgoFiles、IgnoredGoFiles 对照。仅对比仓库里的同名源码会漏掉文件名后缀和 build tag 选择。见 [Go build constraints](https://pkg.go.dev/cmd/go#hdr-Build_constraints)。
- **构建路径差异先核对 `-trimpath`**：开启后，产物里的文件名通常改用模块路径及版本或导入路径前缀。路径不同先查构建选项，不能据此认定来自不同仓库；路径相同也不能替代源码版本与文件摘要。见 [go build 参数](https://pkg.go.dev/cmd/go#hdr-Compile_packages_and_dependencies)。
