import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor 原生壳配置（移动端 = sally-chat 的 .mobile 变体产物）。
 *
 * 关键约束：
 * 1. `webDir` 指向 `www`，即 `npm run build:mobile` 的输出目录
 *    （见 sally-chat/webpack.mobile.config.js 的 output.path）。
 * 2. **不启用 @capacitor/http**：它会全局 patch fetch，破坏
 *    `response.body.getReader()`，聊天 SSE 流式打字机效果会直接失效。
 *    所有请求走标准 fetch/XHR，由 `config/site.mobile.ts` 解析出的
 *    企业端绝对地址 + Bearer 头完成鉴权（企业服 CORS 未开 credentials）。
 * 3. `allowNavigation` 只放行当前激活企业端域名不太现实（地址是运行期 Profile
 *    决定的），因此不做 native 拦截，一律在 WebView 内以跨源请求方式访问。
 */
const config: CapacitorConfig = {
  appId: 'bot.sally.mobile',
  appName: 'Sally',
  webDir: 'www',
  bundledWebRuntime: false,
  server: {
    // 生产：使用打包进壳内的 www。
    // 本地联调真机时临时改成企业端/开发服地址，例如 http://192.168.x.x:3005
    // url: 'http://192.168.31.1:3005',
    // androidScheme / iosScheme 保持默认 https，避免 WebView 把混合内容拦掉。
  },
  android: {
    allowMixedContent: true,
  },
  ios: {
    // 明文 HTTP 不在 Capacitor 配置里：`NSAllowsArbitraryLoads` 属于原生工程
    // `Info.plist`（`cap add ios` 后由 Xcode 侧设置），此处不写未知键以免 tsc 报错。
  },
  plugins: {
    // PushNotifications 本期只注册不接推送服务（docs §八「本期不做」）。
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
  loggingBehavior: 'production',
};

export default config;
