# tcpdump / tshark / mitmproxy 工具特有坑与边界

## 捕获层：权限、丢包与轮转

- **普通用户抓不到包**：需要 CAP_NET_RAW——加 `sudo`，或 Debian 系把用户加入 wireshark 组（`sudo usermod -aG wireshark $USER` 后重登）；WSL1 不支持原生抓包，WSL2 可用
- **抓包点不在流量必经路径**：交换机端口/无线网卡不保证把流量镜像给本机——本机抓包只能看到本机收发；跨主机目标在网关/虚拟网卡（virbr0/vboxnet0）抓；物理旁路用 tap 或交换机镜像口
- **轮转切文件丢会话**：`-C`/`-G` 轮转只按大小/时间切，不感知会话边界——长抓包后会话可能被腰斩，先 capinfos 核对时长再下结论
- **接口选错静默无流量**：VM 桥接/多网卡宿主常见——先用 `tcpdump -i any` 确认流量在哪个接口出现

## 过滤层：语法与字段名

- **捕获过滤 ≠ 显示过滤**：`host`/`port`/`net` 是 BPF 语法，只能用于 `tcpdump -i` 与 `tshark -f`；`-Y` 与 Wireshark 过滤框用字段语法（`ip.addr == ...`/`tcp.port == ...`）——混用报 filter error 或静默无结果
- **字段名易错三例**：`tcp.dport` 不存在（合法名 `tcp.dstport`/`tcp.srcport`/`tcp.port`，`tshark -e tcp.dport` 直接报错）；`ip.addr` 匹配源或目标任一端，单侧用 `ip.src`/`ip.dst`；Wireshark 3.x 起协议名 `ssl` 全部改 `tls`（`tls.handshake.*` 而非 `ssl.*`）
- **BPF 括号被 shell 吃掉**：`( )` 在 shell 里是子 shell——过滤表达式整体加引号
- **过滤语法版本差异**：4.0 起 AND 优先级高于 OR（旧写法需加括号）；仅空白分隔（如 `ip.addr 10.0.0.1`）为语法错误；集合元素须逗号分隔；`ip.addr==1.2.3.4` 无空格写法在 3.x 同样合法

## 中间人层：TLS 解密边界

- **证书不信任则无明文**：证书固定/自有 CA/内置证书库的客户端，mitmproxy 解不开——先评估目标证书校验强度（[[re-tls]]）；固定证书场景放弃中间人，改抓 SNI 与元数据
- **透明代理只覆盖命中的端口**：REDIRECT 规则按 dport 匹配，漏配端口的流量原样直连；QUIC/HTTP3（UDP 443）不在 TCP REDIRECT 范围内，需要 QUIC 专用中间人或降级目标
- **TLS 1.3 ECH 隐藏 SNI**：加密 ClientHello 场景下 SNI 过滤失效（DoH/DoT 同理，见 SKILL.md 坑）——靠端点 IP 与信标周期补线索
- **NFQUEUE 与透明代理互相干扰**：NFQUEUE 需要用户态 handler 逐包 verdict（无 handler 流量阻塞）；mitmproxy 透明模式走 nat REDIRECT 不消费 NFQUEUE——两套规则并存时行为不可预测，只保留需要的一套

## pcap 分析层：数据质量

- **空字段可能是包被截断**：`capinfos` 给文件级线索，逐帧复核用 `tshark -r out.pcap -Y "frame.cap_len < frame.len" -T fields -e frame.number -e frame.cap_len -e frame.len`。先看缺字段的帧是否在列表内；文件级摘要不能代替这一步。见 [Wireshark 帧字段](https://www.wireshark.org/docs/dfref/f/frame.html)。
- **发送端校验和异常**：本机抓包可能发生在网卡计算校验和前；Wireshark 4.2 起可识别部分校验和。若要判断线上数据是否损坏，对照同一帧的接收侧或链路侧抓包，别把发送侧的告警直接判为坏包。见 [Wireshark：Offloading](https://wiki.wireshark.org/CaptureSetup/Offloading)。
- **时间戳漂移**：抓包机时钟不准则会话时序失真——跨源关联（INetSim/系统日志）时核对各自时间基准
- **巨大 pcap 卡死**：几十 GB 的抓包可能使 GUI 无响应——capinfos → 统计 → 子集三步走（见 [[commands]] 序列 3）
- **半路抓包缺握手**：缺握手不能证明 TCP 会话从未建立；只按抓到的完整段重建，不补造初始状态。需要判断握手是否失败时，找时间窗更完整的原始记录。

### 对齐 pcapng 时间戳

- **查对应接口**：Enhanced Packet Block（EPB）的接口编号只在当前 Section 有效，遇到新的 Section Header Block（SHB）按其字节序重读，接口从 0 重新编号。保留帧号、Section、接口编号和时间列：`tshark -n -r original.pcapng -T fields -e frame.number -e frame.section_number -e frame.interface_id -e frame.time_epoch`。旧版没有 `frame.section_number` 时，分段检查原始块，别把接口编号当全文件唯一键。
- **换算原始计数**：按对应 Interface Description Block（IDB）换算：`epoch 秒 = ((高32位 << 32) | 低32位) / 每秒计数 + if_tsoffset`。两半组成一个无符号计数，不是秒和微秒。缺 `if_tsresol` 时每秒 10⁶；最高位为 0 时每秒 10^n，为 1 时每秒 2^n，n 取低 7 位。`if_tsoffset` 是有符号秒数，缺省 0。例：计数 1,500,000 在微秒接口是 1.5 s，在纳秒接口是 0.0015 s；`if_tsresol=0x8a`、计数 1536、偏移 +2 s 得 3.5 s。
- **区分解码和校时**：对原始计数保留整数或有理数，别先转浮点再比较亚微秒差；对已解码的 `frame.time_epoch` 不要重复应用 IDB 偏移。Simple Packet Block 没有时间戳，留空，不填 0 或沿用上一帧。单位和偏移解析正确也不能证明多台采集机同步；跨源先后需要同一可识别事件或已知同步误差，无法校准时分别报告各源时间线。

见 [pcapng 草案 §4.2–4.4](https://datatracker.ietf.org/doc/html/draft-ietf-opsawg-pcapng-06#section-4.2) 和 [Wireshark 帧字段](https://www.wireshark.org/docs/dfref/f/frame.html)。

### 离线切分、合并与复核

- **导出旧式 pcap 会丢采集上下文**：输出格式用 `editcap -F` 查本机支持项；目标工具支持纳秒时可用 `editcap -F nsecpcap original.pcapng copy.pcap`。微秒 pcap 中，原本相隔 1 ns 的两帧可能得到相同时间戳；纳秒 pcap 仍只有一个文件级 LinkType，没有逐包接口编号、注释或接口丢包统计。输入含不同链路类型时，按采集接口或封装分别导出；`editcap -T` 只改封装标记，不改包头字节。保留 pcapng 原件，复读副本核对包数、封装、时间精度和关键帧；需要按采集点追溯时另存接口到副本的对应关系。见 [pcap 草案 §4–5](https://datatracker.ietf.org/doc/html/draft-ietf-opsawg-pcap-09#section-4) 和 [editcap](https://www.wireshark.org/docs/man-pages/editcap.html)。
- **包序和时间序分开记录**：`capinfos -a -e -o original.pcapng` 分别给最早时间、最晚时间、包序是否按时钟排列。文件首尾帧不一定就是时间窗两端；时间倒序先保留原始帧号和接口，不直接重排原件。见 [capinfos](https://www.wireshark.org/docs/man-pages/capinfos.html)。
- **合并前校准各采集时钟**：`mergecap` 默认按时间合并，并假设每份输入内的包已按时间排序；`-a` 则按输入顺序拼接，没做时钟校正。输入时钟偏差尚不明确时，保留各源的时间线和不确定范围，不能用合并帧序断定跨源先后。
- **别让合并吞掉来源差异**：需保留各输入的接口描述时，输出 pcapng 可用 `mergecap -I none -w merged.pcapng a.pcapng b.pcapng`，并另外保存「输入文件 → 采集点」映射。输出接口号可能重编，不能拿它直接回查输入。见 [mergecap](https://www.wireshark.org/docs/man-pages/mergecap.html)。
- **按时间切片要查边界**：`editcap -A` 保留起点及之后的包，`-B` 排除终点及之后的包。附带显式时区并保存切片前后包数；对边界事件回原件核对，别把切片外事件当作未发生。见 [editcap](https://www.wireshark.org/docs/man-pages/editcap.html)。
- **两遍解析有适用范围**：对可回读的离线文件，`tshark -2 -r original.pcapng` 可计算依赖后续帧的字段；不用于实时输入或管道。过滤导出写文件时仍可能保留为解析所需的依赖帧，交付前检查实际包数。见 [TShark](https://www.wireshark.org/docs/man-pages/tshark.html)。
- **TCP Expert 标记需要复核**：`ACKed unseen segment` 表示解析器没在当前记录里看到被确认的数据；不能区分从中途开抓、采集丢包等情况。判断 TCP 重传或乱序时回看原件的 SEQ、ACK、时间顺序，注明判断所用的采集侧。见 [Wireshark TCP Analysis](https://www.wireshark.org/docs/wsug_html_chunked/ChAdvTCPAnalysis.html)。
- **不要用去重产物统计重传**：`editcap` 去重按窗口内的数据比较，不能分清多个采集点的重复与真实重发。原件保留；如要为显示生成去重副本，记录窗口、来源和前后包数，重传统计仍使用原件。见 [editcap 去重选项](https://www.wireshark.org/docs/man-pages/editcap.html)。

## 版本差异

- **Wireshark/tshark 4.x**：显示过滤空白要求收紧（仅空白分隔在 4.0 起为语法错误，3.6 起弃用）；AND 优先级高于 OR（旧写法需加括号）；协议名 `ssl` 已于 3.x 改名 `tls`，4.x 不再兼容旧名；4.2+ 持续新增字段与导出格式
- **tcpdump 的默认截取长度别用 libpcap 大版本推断**：当前上游手册默认 262144 字节，`-s 0` 也选该默认值，不是无限长度。旧环境按实际 `tcpdump` 版本查手册；需要足够负载时明确选 `-s`，并以落盘帧长复核。传统单位下 `-C` 用十进制 MB、`-G` 用秒，转交记录时写清选项。见 [tcpdump 手册](https://github.com/the-tcpdump-group/tcpdump/blob/master/tcpdump.1.in)。
- **mitmproxy**：新版统一 `--mode regular|transparent` 显式指定（旧版 `--transparent` 独立参数形式随版本移除，以本机 `mitmproxy --help` 为准）；CA 在 `~/.mitmproxy/`，旧版本 CA 文件名有差异，信任库导入前先 `ls ~/.mitmproxy/` 核对
- **字段名跨版本漂移**：升级 Wireshark 后旧过滤/导出脚本失效，先 `tshark -G fields` 对一遍再跑

## 使用注意

- 全部在沙箱内执行（[[re-analyze/platform-tips]] 最高原则）
- 捕获产物 sha256 与路径入档；过滤与统计结论记入分析笔记（[[re-triage]] / [[re-analyze/analysis-contract]]）
