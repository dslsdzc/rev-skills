# 技术结论怎么复核

适用于防御性故障分析、取证和产物验收。版本号、命令和工具名放在案例里；这里保留换工具仍成立的判断规则。

1. **先写判据，再选工具。** 指明测的是源码、安装后的产物，还是运行中的行为。先定什么结果支持结论、什么会推翻它。结构正确、内容完整、行为符合预期是不同检查，不能互相替代。参见 [NIST CFTT](https://www.nist.gov/itl/csd/secure-systems-and-applications/computer-forensics-tool-testing-program-cftt/cftt-general-0)。
2. **保存原件和变化过程。** 对原件、工作副本、导出结果分别标明身份和来源；记录中间转换与失败。摘要只能比对同一范围的字节：压缩包摘要对得上，不说明内容齐全、来源可信或导出正确。把清单覆盖与摘要复核分开验。参见 [SWGDE 17-F-002 v2.1](https://www.swgde.org/documents/published-complete-listing/17-f-002-2-1/) 和 [RFC 8493](https://datatracker.ietf.org/doc/html/rfc8493)。
3. **用已知结果试一下观测链。** 用无害的已知有、已知无、无法判读三类输入，确认检查能区分命中、正常未命中和检查失败。要排除某件事，先确认观测覆盖了它本应出现的位置和时段；覆盖不明就只写「未观测到」。尝试次数不代替覆盖率。参见 [SWGDE 18-Q-001 v2.1](https://www.swgde.org/documents/published-complete-listing/18-q-001-minimum-requirements-for-testing-tools-used-in-digital-and-multimedia-forensics/) 和 [Git 的不可测版本处理](https://git-scm.com/docs/git-bisect.html)。
4. **一致不一定是独立佐证。** 两个界面若读的是同一份缓存，仍只有一个来源。关键结论用原始记录或不同数据路径复核；逐项保留原值与转换约定。时间线尤其要区分发生与采集、时区与偏移；不能可靠排序就保留时间范围。参见 [OpenTelemetry 日志模型](https://opentelemetry.io/docs/specs/otel/logs/data-model/) 和 [RFC 9557](https://datatracker.ietf.org/doc/html/rfc9557)。
5. **把一次成功变成别人能重跑的验证。** 只记录会影响判据的输入、版本、环境与预期输出；遇到差异，在不改其他条件的情况下替换一个变量。把「同一环境重跑成功」与「换环境仍成立」分开写。参见 [Reproducible Builds 定义](https://reproducible-builds.org/docs/definition/) 和 [SLSA v1.2 出处记录](https://slsa.dev/spec/v1.2/build-provenance)。
6. **结论只提到证据支持的范围。** 写清实际观察、推断、未检查的范围和仍会改变结论的反例。入库时只保留能改变下一次判断或操作的经验；同一条件下被推翻的旧说法直接替换，仍有效的版本分支保留。参见 [SWGDE 18-Q-002 v1.0](https://www.swgde.org/documents/published-complete-listing/18-q-002-swgde-requirements-for-report-writing-in-digital-and-multimedia-forensics/) 和 [NIST SP 800-61r3](https://csrc.nist.gov/pubs/sp/800/61/r3/final)。

例如：日志导出显示「成功」，只能确认导出程序走完。用一条确定存在的记录核对导出是否覆盖目标时段，再抽查原始记录与导出值是否一致。若时段不完整，结论只能是「导出中未看到」，不能说「没有发生」。
