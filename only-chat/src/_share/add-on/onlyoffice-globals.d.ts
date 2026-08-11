/**
 * ONLYOFFICE 插件全局对象声明
 *
 * 在 callCommand 的命令函数（运行于编辑器隔离上下文）内部，
 * 可以直接访问全局 `Api`（ONLYOFFICE 构建 API）和 `Asc.scope`（外部数据传递对象）。
 * 这里把它们声明为 any，避免 TS 报“找不到名称”。
 *
 * 注意：插件上下文（本侧）使用 `window.Asc.plugin` / `(window as any).Asc`，
 * 不应依赖这里的裸 `Asc` 声明。
 */
declare const Api: any;

declare const Asc: {
  /** callCommand 命令函数内可读取的外部数据对象 */
  scope: any;
  /** 插件运行时对象（本侧主要用 window.Asc.plugin） */
  plugin: any;
};
