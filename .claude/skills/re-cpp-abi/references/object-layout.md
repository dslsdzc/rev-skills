# C++ 对象布局复核

以下虚表细节以 Itanium C++ ABI 为例；不要把它的前缀或析构槽顺序移植到 MSVC。结论以目标构建而不是反编译器当前的类名为准。

1. **记录 address point，不用虚表符号起点代替。** 对照构造位置真正写入 vptr 的值，再解释它前后的槽。offset-to-top 是相对子对象所指位置、到完整对象顶端的有符号位移；不要把负值解释成超大的无符号文件偏移。
2. **同一类可以有多个 vptr。** 多继承下的不同基类子对象可各自指向表组中的不同 address point。记录「完整对象、子对象偏移、表槽」三元组；两个表有同样 typeinfo，不能把它们合成一张槽表。
3. **区分调整桩和实际实现。** 虚表槽可先到调整 `this` 的入口，再进入共享函数体；协变返回还可能在返回时调整指针。分别记录槽的目标、调整方向和实现身份，避免把一个重写函数报告成多份不同逻辑。
4. **构造、析构阶段的写入不是最终对象布局。** 同一位置的 vptr 可能随着对象生命周期多次写入；有虚基类的构建还可能用 construction vtable。先标阶段，再用构造完成后的证据判断长期布局。
5. **多个析构入口不等于多个源码析构函数。** Itanium ABI 的虚析构槽可有 complete-object 和 deleting 入口，另外还能有 base-object 变体。查看谁调用哪种入口、该入口负责哪段清理，不因名字相近合并，也不因地址不同多算一个源码析构函数。
6. **缺 RTTI 不能排除多态。** 例如 MSVC 可关闭 RTTI；没有类型名或 typeinfo 引用时，保留由构造写入和调用关系确认的对象布局，把无法确认的继承边留空。不要用另一 ABI 的 RTTI 结构硬套。

规范：[Itanium C++ ABI 的虚表布局与入口](https://itanium-cxx-abi.github.io/cxx-abi/abi.html#vtable) · [MSVC RTTI 选项](https://learn.microsoft.com/en-us/cpp/build/reference/gr-enable-run-time-type-information)。
