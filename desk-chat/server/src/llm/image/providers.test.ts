/**
 * Golden tests for the image provider registry: the expectations below encode
 * the routing behavior of the pre-registry heuristics (usesCompatImagesGenerations /
 * usesAliyunMultimodalGeneration / isMinimaxH3ImageCfg), so refactors must keep them.
 * Run: npx tsx src/llm/image/providers.test.ts
 */
import assert from 'node:assert/strict';
import { compatPayloadStyle, imageModelFamily, resolveImageEndpoint } from './providers';

type Cfg = { model: string; provider?: string; baseUrl?: string };

function endpointOf(cfg: Cfg): string {
  return resolveImageEndpoint(cfg).endpoint;
}

function testModelFamily(): void {
  assert.equal(imageModelFamily('MiniMax-H3-Image'), 'minimax-h3');
  assert.equal(imageModelFamily('qwen-image-2.0-pro'), 'qwen-image');
  assert.equal(imageModelFamily('qwen/qwen-image-edit'), 'qwen-image');
  assert.equal(imageModelFamily('qwen-mt-image'), 'qwen-mt-image');
  assert.equal(imageModelFamily('wan2.7-image'), 'wan');
  assert.equal(imageModelFamily('wan2.6'), 'wan');
  assert.equal(imageModelFamily('wanx2.1-t2i-turbo'), 'other'); // wanx is a different API
  assert.equal(imageModelFamily('doubao-seedream-3-0'), 'seedream');
  assert.equal(imageModelFamily('seedream-4-0'), 'seedream');
  assert.equal(imageModelFamily('Kolors-v1'), 'kolors');
  assert.equal(imageModelFamily('dall-e-3'), 'other');
}

function testEndpoints(): void {
  // MiniMax: only its own family routes native; other models keep scanning.
  assert.equal(endpointOf({ provider: 'minimax', baseUrl: 'https://api.minimax.io', model: 'MiniMax-H3-Image' }), 'minimax-h3');
  assert.equal(endpointOf({ provider: 'minimax', baseUrl: 'https://api.minimax.io', model: 'qwen-image' }), 'compat-generations');

  // SiliconFlow: every model goes through compat generations.
  assert.equal(endpointOf({ provider: 'siliconflow', baseUrl: 'https://api.siliconflow.cn/v1', model: 'FLUX.1-dev' }), 'compat-generations');
  assert.equal(endpointOf({ provider: 'other', baseUrl: 'https://api.siliconflow.cn/v1', model: 'anything' }), 'compat-generations');

  // OpenRouter: compat only for qwen-image/seedream/kolors families, else OpenAI SDK.
  assert.equal(endpointOf({ provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'qwen/qwen-image' }), 'compat-generations');
  assert.equal(endpointOf({ provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'kolors' }), 'compat-generations');
  assert.equal(endpointOf({ provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'dall-e-3' }), 'openai-sdk');

  // Volcengine: seedream family only; everything else stays on the SDK path.
  assert.equal(endpointOf({ provider: 'volcengine', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-seedream-3-0-t2i' }), 'compat-generations');
  assert.equal(endpointOf({ provider: 'proxy', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'seedream-4-0' }), 'compat-generations');
  assert.equal(endpointOf({ provider: 'volcengine', baseUrl: 'https://ark.volces.com', model: 'kolors' }), 'openai-sdk');

  // Bailian (aliyun/qianwen): workspace /api/v1 → DashScope multimodal.
  assert.equal(endpointOf({ provider: 'aliyun', baseUrl: 'https://llm-abc.cn-beijing.maas.aliyuncs.com/api/v1', model: 'qwen-image-2.0-pro' }), 'dashscope-multimodal');
  assert.equal(endpointOf({ provider: 'aliyun', baseUrl: 'https://llm-abc.cn-beijing.maas.aliyuncs.com/api/v1/', model: 'qwen-image-edit' }), 'dashscope-multimodal');
  // qianwen platform host without path → multimodal.
  assert.equal(endpointOf({ provider: 'qianwen', baseUrl: 'https://cn-beijing.maas.qianwenaiapi.com', model: 'wan2.6' }), 'dashscope-multimodal');
  // legacy dashscope compatible-mode → multimodal (dispatch throws earlier for provider=aliyun).
  assert.equal(endpointOf({ provider: 'unknown', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-image' }), 'dashscope-multimodal');
  // workspace compat-mode → OpenAI-style compat generations.
  assert.equal(endpointOf({ provider: 'aliyun', baseUrl: 'https://llm-abc.cn-beijing.maas.aliyuncs.com/compatible-mode/v1', model: 'qwen-image' }), 'compat-generations');
  assert.equal(endpointOf({ provider: 'qianwen', baseUrl: 'https://cn.maas.qianwenaiapi.com/compatible-mode/v1', model: 'wan2.7-image' }), 'compat-generations');
  // any other baseUrl with aliyun provider + qwen/wan family → compat.
  assert.equal(endpointOf({ provider: 'aliyun', baseUrl: 'https://custom-gw.example.com/v1', model: 'qwen-image' }), 'compat-generations');
  // Bailian provider swallows unrelated families (not the default rule).
  assert.equal(endpointOf({ provider: 'aliyun', baseUrl: 'https://custom-gw.example.com/v1', model: 'dall-e-3' }), 'openai-sdk');
  assert.equal(endpointOf({ provider: 'aliyun', baseUrl: 'https://llm-abc.cn.maas.aliyuncs.com/api/v1', model: 'wanx2.1-t2i' }), 'openai-sdk');

  // No known provider: family decides between compat and SDK.
  assert.equal(endpointOf({ model: 'kolors-v1', baseUrl: 'https://gw.example.com/api/v1' }), 'compat-generations');
  assert.equal(endpointOf({ model: 'qwen-mt-image', baseUrl: 'https://gw.example.com/api/v1' }), 'compat-generations');
  assert.equal(endpointOf({ model: 'dall-e-3', baseUrl: 'https://gw.example.com/api/v1' }), 'openai-sdk');
  assert.equal(endpointOf({ model: 'flux-dev' }), 'openai-sdk');
}

function testPayloadStyle(): void {
  assert.equal(compatPayloadStyle({ provider: 'siliconflow', baseUrl: 'https://api.siliconflow.cn/v1' }), 'siliconflow');
  assert.equal(compatPayloadStyle({ provider: 'x', baseUrl: 'https://api.siliconflow.cn/v1' }), 'siliconflow');
  assert.equal(compatPayloadStyle({ provider: 'volcengine', baseUrl: 'https://ark.volces.com' }), 'volcengine');
  assert.equal(compatPayloadStyle({ provider: 'x', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3' }), 'volcengine');
  assert.equal(compatPayloadStyle({ provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1' }), 'openai');
  assert.equal(compatPayloadStyle({ provider: 'aliyun', baseUrl: 'https://llm-abc.cn.maas.aliyuncs.com/compatible-mode/v1' }), 'openai');
}

const tests: [string, () => void][] = [
  ['imageModelFamily', testModelFamily],
  ['resolveImageEndpoint', testEndpoints],
  ['compatPayloadStyle', testPayloadStyle],
];

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`✅ ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`❌ ${name}: ${err?.message ?? err}`);
  }
}
if (failed) {
  console.error(`${failed} image-provider test group(s) failed`);
  process.exit(1);
}
console.log('image-provider registry tests OK');
