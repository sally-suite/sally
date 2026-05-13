const PptxGenJS = require('/Users/hongyin/Workfolder/PptxGenJS/dist/pptxgen.cjs.js');

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE';
pptx.author = 'Codex';
pptx.subject = '余弦相似度';
pptx.title = '余弦相似度公式介绍';
pptx.lang = 'zh-CN';

const C = { bg: 'F7F9FC', title: '0F172A', text: '334155', accent: '2563EB', accent2: '0EA5E9', ok: '059669', warn: 'D97706' };

function addHeader(slide, title, subtitle = '') {
  slide.background = { color: C.bg };
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.42, fill: { color: C.accent }, line: { color: C.accent } });
  slide.addText(title, { x: 0.6, y: 0.62, w: 12, h: 0.55, fontSize: 28, bold: true, color: C.title, fontFace: 'Microsoft YaHei' });
  if (subtitle) slide.addText(subtitle, { x: 0.62, y: 1.2, w: 12, h: 0.4, fontSize: 14, color: C.text, fontFace: 'Microsoft YaHei' });
}

function bullet(slide, items, x, y, w, h) {
  const runs = items.map(t => ({ text: t, options: { bullet: { indentPt: 14 }, breakLine: true } }));
  slide.addText(runs, { x, y, w, h, fontSize: 20, color: C.text, fontFace: 'Microsoft YaHei', paraSpaceAfterPt: 8 });
}

let s = pptx.addSlide();
addHeader(s, '余弦相似度公式介绍', 'Cosine Similarity');
s.addText('用于衡量两个向量方向是否相似，而不是长度是否接近。', { x: 0.62, y: 2.0, w: 12.0, h: 0.7, fontSize: 24, color: C.text, fontFace: 'Microsoft YaHei' });
s.addShape(pptx.ShapeType.roundRect, { x: 0.85, y: 3.0, w: 11.7, h: 2.0, rectRadius: 0.08, fill: { color: 'E0F2FE' }, line: { color: C.accent2, pt: 1.25 } });
s.addText('核心思想：两个向量夹角越小，余弦值越接近 1，相似度越高。', { x: 1.15, y: 3.62, w: 11.2, h: 0.9, fontSize: 24, bold: true, color: '0C4A6E', align: 'center', fontFace: 'Microsoft YaHei' });

s = pptx.addSlide();
addHeader(s, '1. 公式定义');
s.addText('余弦相似度定义为两个向量点积与模长乘积的比值：', { x: 0.62, y: 1.7, w: 11.9, h: 0.5, fontSize: 20, color: C.text, fontFace: 'Microsoft YaHei' });
s.addShape(pptx.ShapeType.roundRect, { x: 1.0, y: 2.45, w: 11.2, h: 1.6, rectRadius: 0.08, fill: { color: 'FFFFFF' }, line: { color: C.accent, pt: 1.5 } });
s.addText('cos(θ) = (A · B) / (||A|| ||B||)', { x: 1.3, y: 2.88, w: 10.6, h: 0.7, fontSize: 34, bold: true, color: C.accent, align: 'center', fontFace: 'Calibri' });
bullet(s, ['A · B：向量点积，反映方向一致程度', '||A||、||B||：向量长度（L2 范数）', '结果范围：[-1, 1]'], 0.9, 4.45, 11.8, 2.1);

s = pptx.addSlide();
addHeader(s, '2. 计算示例');
s.addText('设 A=(1,2,3), B=(2,1,0)', { x: 0.62, y: 1.65, w: 12.0, h: 0.45, fontSize: 22, color: C.title, bold: true, fontFace: 'Calibri' });
bullet(s, ['点积：A·B = 1×2 + 2×1 + 3×0 = 4', '模长：||A|| = √(1²+2²+3²) = √14，||B|| = √(2²+1²+0²)=√5', '余弦相似度：4/(√14×√5)=4/√70≈0.478'], 0.8, 2.35, 12.0, 2.5);
s.addShape(pptx.ShapeType.roundRect, { x: 0.95, y: 5.2, w: 11.5, h: 1.0, rectRadius: 0.08, fill: { color: 'ECFDF5' }, line: { color: C.ok, pt: 1.25 } });
s.addText('结论：两向量存在一定相似性，但方向并不非常接近。', { x: 1.2, y: 5.5, w: 11.0, h: 0.4, fontSize: 20, color: '065F46', align: 'center', fontFace: 'Microsoft YaHei' });

s = pptx.addSlide();
addHeader(s, '3. 结果如何解读');
s.addTable([
  [{ text: 'cos 值区间', options: { bold: true } }, { text: '含义', options: { bold: true } }],
  ['接近 1', '方向几乎一致，相似度高'],
  ['接近 0', '接近正交，相关性弱'],
  ['接近 -1', '方向相反，负相关强']
], {
  x: 1.1, y: 2.1, w: 11.2, colW: [3.2, 8.0],
  border: { type: 'solid', color: 'CBD5E1', pt: 1 },
  fill: 'FFFFFF', fontSize: 18, color: C.text, valign: 'mid',
  rowH: [0.6, 0.75, 0.75, 0.75], fontFace: 'Microsoft YaHei'
});

s = pptx.addSlide();
addHeader(s, '4. 典型应用场景');
bullet(s, ['文本检索/NLP：比较句向量、文档向量相似度', '推荐系统：比较用户兴趣向量与物品特征向量', '图像/音频特征匹配：衡量特征嵌入方向一致性', '聚类与去重：判断样本是否语义接近'], 0.8, 1.8, 12.0, 3.0);
s.addShape(pptx.ShapeType.roundRect, { x: 0.9, y: 5.25, w: 11.6, h: 1.1, rectRadius: 0.08, fill: { color: 'FFF7ED' }, line: { color: C.warn, pt: 1.25 } });
s.addText('注意：余弦相似度忽略向量长度，适合“方向比大小更重要”的任务。', { x: 1.15, y: 5.58, w: 11.1, h: 0.5, fontSize: 19, color: '9A3412', align: 'center', fontFace: 'Microsoft YaHei' });

s = pptx.addSlide();
addHeader(s, '5. 总结');
bullet(s, ['公式：cos(θ) = (A · B) / (||A|| ||B||)', '本质：比较向量方向，不受统一缩放影响', '取值：1（最相似）→0（弱相关）→-1（反向）', '在高维表示学习中是最常用的相似度度量之一'], 0.9, 2.0, 11.8, 2.8);
s.addText('Q & A', { x: 0.0, y: 6.45, w: 13.33, h: 0.5, align: 'center', fontSize: 24, bold: true, color: C.accent, fontFace: 'Calibri' });

pptx.writeFile({ fileName: '/Users/hongyin/Workfolder/mate-chat/outputs/余弦相似度公式介绍.pptx' })
  .then(() => console.log('OK'));
