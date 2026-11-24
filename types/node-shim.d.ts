// 不引入 @types/node：所有 node:* 模块和少量全局对象按 any 处理，
// tsc 只负责检查我们自己的代码和 statusline.d.ts 契约。
declare module "node:*";
declare var process: any;
declare var console: any;

interface ImportMeta {
  url: string;
}

// 只声明用到的 WHATWG URL 成员
declare class URL {
  constructor(input: string, base?: string | URL);
  readonly protocol: string;
  readonly hostname: string;
  readonly href: string;
}
