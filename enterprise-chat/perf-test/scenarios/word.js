import { makeOptions, runScenario } from '../lib/scenario.js';

/** Word：长文写作/总结/润色类指令，消息体偏大 */
const PROMPTS = [
  '帮我把选中的这段话总结成三个要点',
  '根据以下要点写一段 300 字的项目周报：进度正常、风险是联调延期、下周开始压测',
  '润色这段英文邮件，语气更正式',
  '把这份合同的关键条款列成表格',
];

export const options = makeOptions({
  vus: Number(__ENV.VUS || 20),
  duration: __ENV.DURATION || '3m',
  ramp: __ENV.RAMP || '30s',
});

export default function () {
  runScenario({
    name: 'Word',
    agentRegex: __ENV.AGENT_WORD || 'doc|word|文档|写作',
    prompts: PROMPTS,
  });
}
