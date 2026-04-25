async function main(pptxgen) {
    let pres = new pptxgen();
    pres.layout = 'LAYOUT_16x9';
    pres.author = 'Formula Test';
    pres.title = '数学公式测试页';

    let slide = pres.addSlide();
    slide.background = { color: "1A1A2E" };

    // 顶部装饰线
    slide.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 10, h: 0.06, fill: { color: "E8B84B" }
    });

    // 标题
    slide.addText("数学公式渲染测试", {
        x: 0.6, y: 0.2, w: 8.8, h: 0.7,
        fontSize: 32, bold: true, color: "FFFFFF", fontFace: "Arial Black", margin: 0
    });

    // 副标题
    slide.addText("Mathematical Formula Rendering Test", {
        x: 0.6, y: 0.85, w: 8.8, h: 0.35,
        fontSize: 14, color: "E8B84B", fontFace: "Arial", margin: 0
    });

    // 分隔线
    slide.addShape(pres.shapes.RECTANGLE, {
        x: 0.6, y: 1.3, w: 8.8, h: 0.02, fill: { color: "E8B84B", transparency: 50 }
    });

    // === 左侧列：公式 1-4 ===
    // 公式卡片1：二次方程
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 0.5, y: 1.5, w: 4.3, h: 0.85,
        fill: { color: "16213E" }, line: { color: "E8B84B", width: 0.5 }
    });
    slide.addText([
        { text: "二次方程求根公式", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
        { text: "$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$", options: { fontSize: 16, color: "FFFFFF", margin: 0 } }
    ], { x: 0.7, y: 1.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

    // 公式卡片2：勾股定理
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 0.5, y: 2.5, w: 4.3, h: 0.85,
        fill: { color: "16213E" }, line: { color: "4ECDC4", width: 0.5 }
    });
    slide.addText([
        { text: "勾股定理", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
        { text: "$$a^2 + b^2 = c^2$$", options: { fontSize: 16, color: "FFFFFF", margin: 0 } }
    ], { x: 0.7, y: 2.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

    // 公式卡片3：欧拉公式
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 0.5, y: 3.5, w: 4.3, h: 0.85,
        fill: { color: "16213E" }, line: { color: "FF6B6B", width: 0.5 }
    });
    slide.addText([
        { text: "欧拉恒等式", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
        { text: "$$e^{i\\pi} + 1 = 0$$", options: { fontSize: 16, color: "FFFFFF", margin: 0 } }
    ], { x: 0.7, y: 3.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

    // 公式卡片4：积分
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 0.5, y: 4.5, w: 4.3, h: 0.85,
        fill: { color: "16213E" }, line: { color: "A78BFA", width: 0.5 }
    });
    slide.addText([
        { text: "高斯积分", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
        { text: "$$\\int_{-\\infty}^{\\infty} e^{-x^2} dx = \\sqrt{\\pi}$$", options: { fontSize: 14, color: "FFFFFF", margin: 0 } }
    ], { x: 0.7, y: 4.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

    // === 右侧列：公式 5-8 ===
    // 公式卡片5：泰勒展开
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 5.2, y: 1.5, w: 4.3, h: 0.85,
        fill: { color: "16213E" }, line: { color: "4ECDC4", width: 0.5 }
    });
    slide.addText([
        { text: "泰勒级数", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
        { text: "$$e^x = \\sum_{n=0}^{\\infty} \\frac{x^n}{n!}$$", options: { fontSize: 14, color: "FFFFFF", margin: 0 } }
    ], { x: 5.4, y: 1.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

    // 公式卡片6：三角函数恒等式
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 5.2, y: 2.5, w: 4.3, h: 0.85,
        fill: { color: "16213E" }, line: { color: "FF6B6B", width: 0.5 }
    });
    slide.addText([
        { text: "三角恒等式", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
        { text: "$$\\sin^2\\theta + \\cos^2\\theta = 1$$", options: { fontSize: 14, color: "FFFFFF", margin: 0 } }
    ], { x: 5.4, y: 2.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

    // 公式卡片7：极限
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 5.2, y: 3.5, w: 4.3, h: 0.85,
        fill: { color: "16213E" }, line: { color: "A78BFA", width: 0.5 }
    });
    slide.addText([
        { text: "重要极限", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
        { text: "$$\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$$", options: { fontSize: 14, color: "FFFFFF", margin: 0 } }
    ], { x: 5.4, y: 3.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

    // 公式卡片8：矩阵
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 5.2, y: 4.5, w: 4.3, h: 0.85,
        fill: { color: "16213E" }, line: { color: "E8B84B", width: 0.5 }
    });
    slide.addText([
        { text: "矩阵乘法", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
        { text: "$$\\mathbf{A}\\mathbf{B} = \\mathbf{C}$$", options: { fontSize: 14, color: "FFFFFF", margin: 0 } }
    ], { x: 5.4, y: 4.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

    // 底部装饰线
    slide.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 5.565, w: 10, h: 0.06, fill: { color: "E8B84B" }
    });

    // 底部页码
    slide.addText("公式测试页 · 共 8 个公式", {
        x: 0.6, y: 5.2, w: 8.8, h: 0.3,
        fontSize: 9, color: "556677", fontFace: "Arial", align: "right", margin: 0
    });

    return await pres.write({ outputType: 'base64' });
}


export default main