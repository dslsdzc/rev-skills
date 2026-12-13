# 仓库完整性与归档差异

- **完整性复核不要只跑连通性检查**：`git fsck --connectivity-only` 检查可达对象是否齐全，不验证 blob 内容。常规完整对象库用 `git fsck --full`，同时核对交付所需分支和标签都在；浅克隆或部分克隆也可能检查通过。见 [git fsck](https://git-scm.com/docs/git-fsck)。
- **`dangling` 不等于库损坏**：改基或重写引用后，可能留下当前引用不再指向的对象。与 `missing`、对象损坏等错误分开记录；核对旧引用时保留现场，不在用于复核的副本上跑垃圾回收。
- **增量 bundle 要在接收库验证**：用 `git bundle list-heads handoff.bundle` 对照预期 refs，再在接收库跑 `git bundle verify handoff.bundle` 查前置提交。增量 bundle 能列 refs 不代表能独立恢复；交接时注明基线。见 [git bundle](https://git-scm.com/docs/git-bundle)。
- **子模组目录空着不代表源码缺陷**：主仓库只记录子模组的 gitlink 提交号；`git ls-tree <提交> <路径>` 的 `160000` 条目可确认记录。核对归档完整性时另验子库该提交，别拿子库默认分支代替。见 [Git 子模组](https://git-scm.com/book/en/v2/Git-Tools-Submodules)。
- **LFS 指针不能当二进制交付物**：GitHub 源码归档默认只含 LFS 指针，具体取决于仓库设置。看到包含 `oid sha256:` 和 `size` 的指针文件时，按所需对象的摘要和长度复核实际字节。见 [GitHub：源码归档中的 Git LFS](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/managing-git-lfs-objects-in-archives-of-your-repository)。
- **同一 Git 树不保证归档字节一致**：`git archive` 传裸 tree 默认用当前时间作归档成员 mtime；传 commit 或 tag 默认用提交时间。先用固定提交、格式和压缩配置重跑；若只需验证内容，单独比成员清单、模式和内容摘要。见 [git archive](https://git-scm.com/docs/git-archive)。
- **原始 blob 与检出文件分开比**：用 `git cat-file blob <提交>:<路径>` 读 Git 中的原始字节。工作树可能按属性转换行尾或编码；两份 hash 不同时，先看 `.gitattributes` 与文件字节，再判断构建输入是否改变。见 [Git 属性](https://git-scm.com/docs/gitattributes)与 [git cat-file](https://git-scm.com/docs/git-cat-file)。
