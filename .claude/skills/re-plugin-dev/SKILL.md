---
name: re-plugin-dev
description: >
  Ghidra/IDA 插件开发：脚本→插件工程化。
  触发词：插件开发、Ghidra插件、IDA插件、插件工程
capabilities: [plugin-development]
---

# Ghidra / IDA 插件开发

## 何时使用 / 何时不用

- 用：重复性分析步骤需要固化成可复用工具（批量标注、解密循环、自定义格式解析、特殊协议字段标注）
- 用：需要交互式 UI（菜单/快捷键/面板）或"工程加载即自动执行"的常驻功能
- 用：团队内分发/多机器统一分析环境（[[re-ghidra]] / [[re-ida]] 脚本升级为工程化插件）
- 不用：一次性分析任务（脚本即用即走，[[re-ghidra]] 步骤 4 / [[re-ida]] 步骤 4 的轻量脚本足够）
- 不用：只是把已有逻辑换个语言重写（先确认场景，见步骤 1）

## 工具准备

静态分析工具开发可免沙箱；插件跑在分析工具进程内，不执行样本代码（免沙箱，[[re-analyze/platform-tips]] 静态优先）。

### Ghidra —— Java 扩展 / Python 脚本

- Ghidra 安装：JDK 随发行版变化（12.1.4 用 21、12.2 用 25），见 [[re-ghidra]] 工具准备。
- GhidraDev Eclipse 插件（官方，GitHub `NationalSecurityAgency/ghidra` 仓库内 GhidraDev 目录）: 需要 Eclipse（Linux `apt install eclipse` / Fedora `dnf install eclipse-platform` / Arch `pacman -S eclipse-java`；macOS `brew install --cask eclipse-java`；Windows 官网 zip 解压）；非必需——纯 Gradle 也能构建扩展；GhidraDev 版本与 Eclipse 版本有配套表，装不上先在官方 release notes 核对组合
- Gradle（可选，构建 Java 扩展）: Debian/Ubuntu `apt install gradle` / Fedora `dnf install gradle` / Arch `pacman -S gradle`；macOS `brew install gradle`；Windows `choco install gradle`；验证 `gradle --version`；发行版仓库的 Gradle 可能过旧（构建 Ghidra 扩展失败）——优先用 GhidraDev 工程自带的 gradle wrapper（`./gradlew`）
- 验证: Ghidra GUI Script Manager 能列出脚本；`File > Install Extensions` 能看到安装的扩展

### IDA —— idapython 插件

- IDA 安装见 [[re-ida]] 工具准备（idapython 内置，无需单独安装）
- 插件目录: Windows `%APPDATA%\Hex-Rays\IDA Pro\plugins\`（或 IDA 安装目录 `plugins\`）；Linux/macOS `~/.idapro/plugins/`
- 验证: 插件文件放入目录后 IDA 启动日志出现 `Loading plugin ...`；`File > Script command` 执行 `print(idaapi.IDA_SDK_VERSION)` 输出 SDK 版本

## 操作步骤

按顺序执行；每个插件产物（源码/构建产物/测试样本与输出）存档 sha256 + 路径，供报告与复用（[[re-ioc]] 证据链要求）。

1. **场景识别（批处理脚本 vs 交互插件）**：
   - 一次性/简单重复 → 脚本（[[re-ghidra]] 的 GhidraScript / [[re-ida]] 的 idapython 脚本）
   - 常驻/需 UI/加载即执行/多机分发 → 插件（Ghidra Java Extension / IDA idapython 插件）
   - 判据四条，命中其一即该做插件: ① 需要交互 UI（菜单/快捷键/对话框）② 工程加载后自动执行 ③ 团队多机分发（版本统一）④ 需要与外部服务/API 集成
   - 记录决策: 场景 + 工具链 + 维护责任人（坑 4 的维护成本先摊开说）

2. **Ghidra 插件骨架（Java 扩展 / 程序脚本）**：
   - Python 脚本（最轻）: `@category` 头注释 + 存 GhidraScripts 目录，Script Manager 运行；先确认是 Jython 还是 PyGhidra（见下方 Java 与 Python 环境）。
   - Java 扩展（工程化）: GhidraDev `New > Ghidra Module Project` 选 Extension → 实现 `Plugin` 类（覆写 `init`/`dispose`，在 `init` 里注册菜单动作）→ Gradle `gradle buildExtension` 产出 .zip → 目标机器 `File > Install Extensions` 安装
   - 骨架要点: 动作注册用 `ToolAction`/`AbstractAction` 挂到菜单；无头环境用 `-postScript` 测试（[[re-ghidra]] 步骤 4）；脚本与扩展的边界见 [[re-ghidra]] 坑（脚本 vs 扩展选型）
   - 扩展结构: 构建产物 .zip 内含 extension.properties（声明适用的 Ghidra 版本范围）——装到范围外版本会被拒载，分发时注明版本并锁范围
   - 验证: 安装后在菜单触发动作；无头 `analyzeHeadless ... -postScript MyPluginTest.java` 跑通输出；`gradle buildExtension` 产出 zip 后先查 extension.properties 版本范围再分发

3. **IDA 插件骨架（idapython）**：
   ```python
   # myplugin.py —— 放到 plugins 目录，IDA 启动自动加载
   import idaapi
   class MyPlugin(idaapi.plugin_t):
       flags = idaapi.PLUGIN_KEEP
       comment = "demo plugin"
       help = ""
       wanted_name = "MyPlugin"
       wanted_hotkey = "Ctrl-Shift-M"
       def init(self):
           idaapi.register_action(idaapi.action_desc_t(
               "my:action", "My Action", MyAct(), "Ctrl-Shift-M"))
           return idaapi.PLUGIN_KEEP
       def run(self, arg):
           print("hello from MyPlugin")
   def PLUGIN_ENTRY():
       return MyPlugin()
   ```
   - 菜单注册: `idaapi.register_action` + `idaapi.attach_action_to_menu("Edit/...", "my:action")`；对话框: `ida_kernwin.ask_str` / `ask_buttons`（注意 IDA 9.x 中部分 API 迁到 `ida_kernwin`，见坑 1）
   - 无头测试: 无头可执行文件名与 `-A -S` 用法见 [[re-ida]]（脚本内 `ida_auto` 等同样按该处写法）
   - 验证: 启动日志有 `Loading plugin ... MyPlugin`；快捷键触发动作输出正常

4. **与现有脚本复用（[[re-ghidra]] / [[re-ida]] 的脚本）**：
   - 起步素材: [[re-ghidra]] 步骤 4 的批量重命名/解密循环脚本、[[re-ida]] 步骤 4 的批量 patch/标注脚本——把"手动跑一遍"包成"菜单触发"
   - 场景示例: 自动扫描常量表（[[re-crypto-id]] 的 FindCrypt 思路）、花指令清除批处理（[[re-deobfuscate]] 的 D-810 思路）、PE/ELF 自定义格式解析（[[re-format-pe]] / [[re-format-elf]]）
   - 复用纪律: 脚本里的易变逻辑（模式串/表/阈值）外置为配置文件或插件选项，别硬编码进代码（降低坑 4 的维护成本）
   - 旧脚本先跑一遍验证基线输出，再包成插件——插件上线前后输出必须一致（回归测试）

5. **测试与分发**：
   - 测试矩阵: 多版本工具（IDA/Ghidra，见坑 1）、多架构样本（x86/x64/ARM）、有/无符号样本；修改型脚本先在副本 .i64/.idb 或独立工程上跑（[[re-ida]] 坑）
   - 只读验证先行: 先跑只读统计脚本确认预期，再上修改型逻辑（[[re-ida]] 坑: 修改型脚本直接在原库上跑改坏难回滚）
   - 分发: Ghidra 扩展 .zip（`gradle buildExtension`，README 注明 Ghidra 版本）；IDA 插件可用单个 .py 或插件包，注明 IDA/Python 版本。进入 HCLI/Plugin Manager 时按其插件包格式提供 `ida-plugin.json`。
   - 验收: 干净环境（新工程/新 IDB）从零安装 → 触发 → 输出与开发环境一致，才算发布完成

## 构建与分发排查

- **构建**：按生效配置 → 中间产物 → 交付物找功能首次缺失的位置。只有字节差异时，先查时间戳、构建路径和依赖，再比较行为。定位回归时用同一入口和判据；不能构建的版本标为不可测，必要时只报提交区间。见[构建环境差异](https://reproducible-builds.org/docs/env-variations/)与 [Git bisect](https://git-scm.com/docs/git-bisect.html)。
- **分发**：在报错机器上先确认宿主实际加载的插件路径与版本，再比对该版本的包清单。包里缺文件，查打包配置；文件已入包、运行时却读到旧文件，查版本解析和插件目录的加载优先级。用同版本、同入口在干净环境复测；如果项目有锁文件，保留原锁文件作对照。npm 项目可参考[包清单](https://docs.npmjs.com/cli/pack/)、[发布版本](https://docs.npmjs.com/cli/view/)和[锁定安装](https://docs.npmjs.com/cli/npm-ci/)。

- **复现构建差异**：固定源码、工具链和依赖，改一个环境变量或工作目录等条件重建。用 `diffoscope` 查看归档内首个有意义的差异，区分内层文件变了与仅归档时间戳、成员顺序变了；定位后再修生成差异的环节。见[可复现构建排查](https://reproducible-builds.org/docs/reproducibility-troubleshooting/)。
- **核对已经发布的包**：本地打包只反映当前工作树。若故障来自已发布版本，从实际使用的仓库下载精确版本对应的归档，再查内容；记录解析出的版本和归档摘要，别拿源码分支或浮动标签当现场版本。npm 可用 `npm view <包名>@<版本> dist.tarball dist.integrity` 核对归档地址和摘要。

- **自动二分遇到不可测版本**：`git bisect run` 的脚本只在提交无法测试时返回 125（如历史依赖已无法取得）；已确认属于目标回归的失败照常标坏。跳过项挨着边界时，报告候选范围，不把第一个成功构建的坏版本当作唯一引入点。见 [Git bisect](https://git-scm.com/docs/git-bisect)。
- **锁文件有包，磁盘却没有**：npm 的平台约束（`os`、`cpu`、`libc`）和 `omit` 可使可选依赖不出现在安装目录，即使锁文件里有解析结果。先记录故障机的平台和实际 npm 配置；同版本复测时保留原锁文件及其生成所用的依赖解析选项。见 [npm ci](https://docs.npmjs.com/cli/npm-ci/)与 [package.json](https://docs.npmjs.com/files/package.json/)。

- **插件 ZIP 能列目录不等于能读内容**：对可信来源的归档，可用 Python `ZipFile.testzip()` 逐成员检查头和 CRC；再核对宿主所需入口是否在正确层级。CRC 通过不证明来源可信，也不等于宿主兼容。未知归档先限制成员数和解压总量，不直接解包。见 [Python zipfile](https://docs.python.org/3/library/zipfile.html#zipfile.ZipFile.testzip)。

- **npm 标签会移动**：`npm view <包名> dist-tags --json` 查标签指向；复测、报告和对比归档用已解析出的精确版本加摘要。数字最大版本不保证是 `latest`。见 [npm dist-tag](https://docs.npmjs.com/cli/dist-tag/)。
- **打包预览不是发布物**：用 `npm pack --dry-run --ignore-scripts --json` 看当前工作树的入包清单，`--ignore-scripts` 显式关生命周期脚本。若正式包由脚本生成文件，再从可信构建产物核对；不要用脚本停用时的清单给正式包下结论。见 [npm pack](https://docs.npmjs.com/cli/pack/)。
- **Git 源码归档少文件或内容不同**：用提交号重跑 `git archive`，核对该提交的 `.gitattributes`；`export-ignore` 会排除文件，`export-subst` 会按提交展开占位符。比较 Git 树与归档时先排除这些规则。见 [git archive](https://git-scm.com/docs/git-archive)。
- **tar 包兼容与验收**：Python 3.14 起 `tarfile` 默认用 `data` 提取过滤器；旧环境检查是否有 `tarfile.data_filter`，可用时显式选 `filter="data"`。未知包优先只列清单；确需提取时仍在空目录限文件数和总大小，拒绝不需要的链接和特殊文件。过滤器不能代替资源限制。见 [Python tarfile](https://docs.python.org/3/library/tarfile.html#extraction-filters)。

移交仓库或核对源码归档时，查[仓库完整性与归档差异](references/repository-archives.md)。

## 跨域联合

- [[re-binary-core]]：本技能是其工具链扩展环节（网关工作流第 5 步反编译之后的可选工程化动作）
- [[re-ghidra]]：Ghidra 脚本/扩展开发起点（工作流步骤 4 的脚本即插件素材）
- [[re-ida]]：idapython 插件开发起点（工作流步骤 4 的脚本即插件素材；无头测试写法）
- [[re-deobfuscate]]：插件化脱混淆场景（D-810 思路）
- [[re-crypto-id]]：插件化常量表指纹扫描（FindCrypt 思路）
- [[re-format-pe]] / [[re-format-elf]] / [[re-format-macho]]：格式解析类插件的目标对象
- [[re-binaryninja]]：Binary Ninja 脚本 API 插件（多工具插件体系可互参考）
- 引用 [[re-analyze/platform-tips]] 静态优先原则（插件开发与测试免沙箱）

## 常见坑与陷阱

- **API 版本差异（Ghidra/IDA 升级破坏）**：现象——插件在旧版工具正常，升级后加载失败/运行报错/菜单消失；原因——Ghidra 11.x 有破坏性 API 变更（如函数管理类迁移）、IDA 9.x 把部分 `idc`/`idaapi` 函数重组织到新模块（`ida_bytes` 等）；对策——插件文档锁版本（写明测试过的 Ghidra/IDA 版本），测试矩阵覆盖新旧版本（步骤 5），升级工具后先跑只读脚本再改代码（[[re-ida]] 坑）
- **Java 与 Python 环境要分开查**：`UnsupportedClassVersionError` 先核对目标 Ghidra 需要的 JDK、`JAVA_HOME` 和实际运行版本。Python 报语法错或导入错时先辨认 Jython 2.7、PyGhidra 的 CPython 3 或外部 ghidra-bridge，按对应环境验证。
- **IDA 插件未加载**：先区分本地脚本和 HCLI 插件包。IDA Pro 可按[官方本地插件指南](https://docs.hex-rays.com/9.1/developer-guide/idapython/how-to-create-a-plugin)直接测试 Python 插件；不要把无加载日志归因于缺签名。若经 Plugin Manager 安装，核对包根目录的 `ida-plugin.json`、入口以及 IDA 版本约束，再用报告故障的同版宿主复测；见 [HCLI 打包格式](https://hcli.docs.hex-rays.com/reference/plugin-packaging-and-format/)。
- **维护成本失控**：现象——插件发布三个月后跟不上升级/新样本形态，没人修，反而拖慢分析；原因——插件是长期承诺（API 升级 + 场景变化都要跟进），一次性脚本没有这个成本；对策——步骤 1 先判值不值: 逻辑简单/变化快 → 脚本；稳定且复用高 → 插件；插件内把易变逻辑（模式串/表/阈值）外置配置，减少改码面；每次发布记录版本与对应工具版本
- **修改型插件直接改库，改坏不可逆**：现象——批量改名/patch 插件跑完，IDB 标注错乱且撤销困难；原因——跳过只读验证、没在副本上跑；对策——先跑只读统计脚本确认预期（[[re-ida]] 坑），修改逻辑先在副本 .i64/.idb 或独立 Ghidra 工程上验证，验收通过再上正式库
- **Ghidra 扩展版本范围拒载**：现象——扩展装进 Ghidra 无报错但列表里不出现；原因——extension.properties 声明的适用版本范围与当前 Ghidra 不匹配，被安装器拒载；对策——先解压 zip 核对 extension.properties 的版本范围（`ghidra.version` 字段），用 GhidraDev 生成工程时按目标版本建；分发文档写明测试过的 Ghidra 版本
- **无头/批处理环境不能依赖交互对话框**：现象——`analyzeHeadless` 或 IDA 无头模式（[[re-ida]]）下插件行为异常/卡住；原因——批处理模式没有 UI 事件循环，ask_* 对话框类 API 与菜单触发逻辑不可用；对策——交互参数（路径/阈值/模式串）改从命令行参数或配置文件读取，插件内先判断运行环境（是否 GUI 会话）再决定走哪条分支；无头测试脚本只验证纯计算逻辑
