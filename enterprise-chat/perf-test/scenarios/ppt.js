import { makeOptions, runScenario } from '../lib/scenario.js';

/** PPT：大纲生成/配图/单页润色，图片生成场景可另开 images 用例 */
const PROMPTS = [
  '给这个季度销售复盘生成一份 8 页的 PPT 大纲',
  '把这一页的要点精简到 3 条，每条不超过 15 字',
  '为封面页写一句有冲击力的标题和副标题',
  '根据这段文字生成一个三步流程图的建议',
];

export const options = makeOptions({
  vus: Number(__ENV.VUS || 20),
  duration: __ENV.DURATION || '3m',
  ramp: __ENV.RAMP || '30s',
});

export default function () {
  runScenario({
    name: 'PPT',
    agentRegex: __ENV.AGENT_PPT || 'slide|ppt|幻灯|演示',
    prompts: PROMPTS,
  });
}
