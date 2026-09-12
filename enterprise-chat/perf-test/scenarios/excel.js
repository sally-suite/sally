import { makeOptions, runScenario } from '../lib/scenario.js';

/** Excel：公式/数据分析类指令，模拟携带表格上下文的大消息体 */
const PROMPTS = [
  '写一个公式：统计 A 列中「已完成」的数量',
  '分析选中区域数据，给出三个业务洞察',
  '帮我把这列日期统一成 yyyy-mm-dd 格式的公式',
  '用 VLOOKUP 根据工号把 B 表的部门带过来，写个示例',
];

// 模拟 Excel 场景消息体更大（附带表格上下文）
const CONTEXT = '表格上下文：'.padEnd(600, '数据行内容示例，');

export const options = makeOptions({
  vus: Number(__ENV.VUS || 20),
  duration: __ENV.DURATION || '3m',
  ramp: __ENV.RAMP || '30s',
});

export default function () {
  const idx = Math.floor(Math.random() * PROMPTS.length);
  runScenario({
    name: 'Excel',
    agentRegex: __ENV.AGENT_EXCEL || 'sheet|excel|表格',
    prompts: [CONTEXT + PROMPTS[idx]],
  });
}
