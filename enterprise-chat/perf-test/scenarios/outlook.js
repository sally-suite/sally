import { makeOptions, runScenario } from '../lib/scenario.js';

/** Outlook：邮件撰写/回复/摘要（对应 email-chat-v2 / email-read-v2 页面） */
const PROMPTS = [
  '帮我写一封回复客户询价的邮件，语气专业，附上报价待确认的说明',
  '把这封长邮件总结成两句话',
  '写一封会议改期通知，礼貌且简短',
  '根据以下要点写一封项目风险预警邮件',
];

// 模拟邮件正文上下文
const CONTEXT = '邮件原文：'.padEnd(800, '这是一封很长的邮件正文内容示例，');

export const options = makeOptions({
  vus: Number(__ENV.VUS || 20),
  duration: __ENV.DURATION || '3m',
  ramp: __ENV.RAMP || '30s',
});

export default function () {
  const idx = Math.floor(Math.random() * PROMPTS.length);
  runScenario({
    name: 'Outlook',
    agentRegex: __ENV.AGENT_OUTLOOK || 'email|mail|邮件',
    prompts: [CONTEXT + PROMPTS[idx]],
  });
}
