# 磁盘取证工具准备

### sleuthkit —— 取证分析主力（fls/icat/tsk_recover/mmls/fsstat/blkls）

- Debian/Ubuntu: `apt install sleuthkit`
- Fedora: `dnf install sleuthkit`
- Arch: `pacman -S sleuthkit`（extra 仓库）
- macOS: `brew install sleuthkit`
- Windows: WSL 内 Linux 版优先（见 [[re-analyze/platform-tips]] WSL 分支）；GUI 用 Autopsy（`winget install SleuthKit.Autopsy`，内置 sleuthkit 工具）
- 验证: `fls -h`；`mmls -h`；`tsk_recover -h`；`mactime -h`

### testdisk / photorec —— 分区修复与文件雕刻（cgsecurity）

- Debian/Ubuntu: `apt install testdisk`（photorec 在同一包内，官方文档确认无独立包）
- Fedora: `dnf install testdisk`（photorec CLI 随包；GUI 版独立包 `qphotorec`）
- Arch: `pacman -S testdisk`（extra，photorec 随包）
- openSUSE: `zypper install testdisk photorec`（该发行版 photorec 为独立包）
- macOS: `brew install testdisk`
- Windows: WSL 内 Linux 版（chocolatey 上 testdisk 包极旧，不推荐）
- 验证: `testdisk /?`；`photorec /?`

### dd / ewf-tools —— 镜像获取

- dd: coreutils 自带（Linux/macOS/WSL 均可用）
- ewf-tools（E01 证据格式，带校验块）: Debian/Ubuntu `apt install ewf-tools` / Fedora `dnf install ewf-tools` / Arch `pacman -S ewf-tools`；验证: `ewfacquire -V`
- Windows: 只读镜像工具 FTK Imager（GUI，exterro 官网免费版）或 WSL 内 Linux 版

### 只读挂载 —— loop + ro（需要直接读文件内容时）

- mount 内置（util-linux）；NTFS 需 ntfs-3g: Debian/Ubuntu `apt install ntfs-3g` / Fedora `dnf install ntfs-3g` / Arch `pacman -S ntfs-3g`
- 验证: `mount -o ro,loop,noload ...` 后 `findmnt` 输出包含 `ro`

### autopsy —— 可选 GUI（团队/可视化）

- Debian/Ubuntu: `apt install autopsy`；Fedora: `dnf install autopsy`；Arch: `pacman -S autopsy`（AUR 或 extra）；Windows: `winget install SleuthKit.Autopsy`；macOS: `brew install --cask autopsy`
