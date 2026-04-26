// async function main(pptxgen) {
//     let pres = new pptxgen();
//     pres.layout = 'LAYOUT_16x9';
//     pres.author = 'Formula Test';
//     pres.title = '数学公式测试页';

//     let slide = pres.addSlide();
//     slide.background = { color: "1A1A2E" };

//     // 顶部装饰线
//     slide.addShape(pres.shapes.RECTANGLE, {
//         x: 0, y: 0, w: 10, h: 0.06, fill: { color: "E8B84B" }
//     });

//     // 标题
//     slide.addText("数学公式渲染测试", {
//         x: 0.6, y: 0.2, w: 8.8, h: 0.7,
//         fontSize: 32, bold: true, color: "FFFFFF", fontFace: "Arial Black", margin: 0
//     });

//     // 副标题
//     slide.addText("Mathematical Formula Rendering Test", {
//         x: 0.6, y: 0.85, w: 8.8, h: 0.35,
//         fontSize: 14, color: "E8B84B", fontFace: "Arial", margin: 0
//     });

//     // 分隔线
//     slide.addShape(pres.shapes.RECTANGLE, {
//         x: 0.6, y: 1.3, w: 8.8, h: 0.02, fill: { color: "E8B84B", transparency: 50 }
//     });

//     // === 左侧列：公式 1-4 ===
//     // 公式卡片1：二次方程
//     slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
//         x: 0.5, y: 1.5, w: 4.3, h: 0.85,
//         fill: { color: "16213E" }, line: { color: "E8B84B", width: 0.5 }
//     });
//     slide.addText([
//         { text: "二次方程求根公式", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
//         { text: "$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$", options: { fontSize: 16, color: "FFFFFF", margin: 0 } }
//     ], { x: 0.7, y: 1.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

//     // 公式卡片2：勾股定理
//     slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
//         x: 0.5, y: 2.5, w: 4.3, h: 0.85,
//         fill: { color: "16213E" }, line: { color: "4ECDC4", width: 0.5 }
//     });
//     slide.addText([
//         { text: "勾股定理", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
//         { text: "$$a^2 + b^2 = c^2$$", options: { fontSize: 16, color: "FFFFFF", margin: 0 } }
//     ], { x: 0.7, y: 2.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

//     // 公式卡片3：欧拉公式
//     slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
//         x: 0.5, y: 3.5, w: 4.3, h: 0.85,
//         fill: { color: "16213E" }, line: { color: "FF6B6B", width: 0.5 }
//     });
//     slide.addText([
//         { text: "欧拉恒等式", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
//         { text: "$$e^{i\\pi} + 1 = 0$$", options: { fontSize: 16, color: "FFFFFF", margin: 0 } }
//     ], { x: 0.7, y: 3.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

//     // 公式卡片4：积分
//     slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
//         x: 0.5, y: 4.5, w: 4.3, h: 0.85,
//         fill: { color: "16213E" }, line: { color: "A78BFA", width: 0.5 }
//     });
//     slide.addText([
//         { text: "高斯积分", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
//         { text: "$$\\int_{-\\infty}^{\\infty} e^{-x^2} dx = \\sqrt{\\pi}$$", options: { fontSize: 14, color: "FFFFFF", margin: 0 } }
//     ], { x: 0.7, y: 4.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

//     // === 右侧列：公式 5-8 ===
//     // 公式卡片5：泰勒展开
//     slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
//         x: 5.2, y: 1.5, w: 4.3, h: 0.85,
//         fill: { color: "16213E" }, line: { color: "4ECDC4", width: 0.5 }
//     });
//     slide.addText([
//         { text: "泰勒级数", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
//         { text: "$$e^x = \\sum_{n=0}^{\\infty} \\frac{x^n}{n!}$$", options: { fontSize: 14, color: "FFFFFF", margin: 0 } }
//     ], { x: 5.4, y: 1.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

//     // 公式卡片6：三角函数恒等式
//     slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
//         x: 5.2, y: 2.5, w: 4.3, h: 0.85,
//         fill: { color: "16213E" }, line: { color: "FF6B6B", width: 0.5 }
//     });
//     slide.addText([
//         { text: "三角恒等式", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
//         { text: "$$\\sin^2\\theta + \\cos^2\\theta = 1$$", options: { fontSize: 14, color: "FFFFFF", margin: 0 } }
//     ], { x: 5.4, y: 2.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

//     // 公式卡片7：极限
//     slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
//         x: 5.2, y: 3.5, w: 4.3, h: 0.85,
//         fill: { color: "16213E" }, line: { color: "A78BFA", width: 0.5 }
//     });
//     slide.addText([
//         { text: "重要极限", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
//         { text: "$$\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$$", options: { fontSize: 14, color: "FFFFFF", margin: 0 } }
//     ], { x: 5.4, y: 3.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

//     // 公式卡片8：矩阵
//     slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
//         x: 5.2, y: 4.5, w: 4.3, h: 0.85,
//         fill: { color: "16213E" }, line: { color: "E8B84B", width: 0.5 }
//     });
//     slide.addText([
//         { text: "矩阵乘法", options: { fontSize: 11, color: "8899AA", breakLine: true, margin: 0 } },
//         { text: "$$\\mathbf{A}\\mathbf{B} = \\mathbf{C}$$", options: { fontSize: 14, color: "FFFFFF", margin: 0 } }
//     ], { x: 5.4, y: 4.55, w: 3.9, h: 0.75, valign: "middle", margin: 0 });

//     // 底部装饰线
//     slide.addShape(pres.shapes.RECTANGLE, {
//         x: 0, y: 5.565, w: 10, h: 0.06, fill: { color: "E8B84B" }
//     });

//     // 底部页码
//     slide.addText("公式测试页 · 共 8 个公式", {
//         x: 0.6, y: 5.2, w: 8.8, h: 0.3,
//         fontSize: 9, color: "556677", fontFace: "Arial", align: "right", margin: 0
//     });

//     return await pres.write({ outputType: 'base64' });
// }

async function main(pres) {
    pres.layout = 'LAYOUT_16x9';
    pres.author = '销售数据分析';
    pres.title = '销售数据汇总分析报告';

    // ============================================================
    // Color Palette (Teal Trust + warm accent)
    // ============================================================
    const C = {
        primary: "028090",
        secondary: "00A896",
        accent: "F4A261",
        dark: "0D1B2A",
        dark2: "1B2838",
        card: "F0F9F6",
        white: "FFFFFF",
        text: "1A1A2E",
        muted: "6B7280",
        lightBg: "F7FCFA",
    };

    // ============================================================
    // SLIDE 1: Title / Cover
    // ============================================================
    let s1 = pres.addSlide();
    s1.background = { color: C.dark };

    // Decorative gradient-like overlay shapes
    s1.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 10, h: 5.625,
        fill: { color: C.dark2, transparency: 40 }
    });
    // Bottom accent bar
    s1.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 4.6, w: 10, h: 1.025,
        fill: { color: C.primary, transparency: 30 }
    });
    // Accent line
    s1.addShape(pres.shapes.RECTANGLE, {
        x: 0.8, y: 2.8, w: 1.8, h: 0.06,
        fill: { color: C.accent }
    });

    s1.addText("销售数据汇总分析报告", {
        x: 0.8, y: 1.2, w: 8.4, h: 1.5,
        fontSize: 44, bold: true, color: C.white, fontFace: "Arial Black", margin: 0
    });
    s1.addText("2024年1月 — 2024年5月", {
        x: 0.8, y: 3.0, w: 8.4, h: 0.6,
        fontSize: 20, color: C.secondary, fontFace: "Arial", margin: 0
    });
    s1.addText("总销售额 ¥50,500  |  总利润 ¥14,261  |  平均利润率 33.42%", {
        x: 0.8, y: 3.7, w: 8.4, h: 0.5,
        fontSize: 14, color: "94A3B8", fontFace: "Arial", margin: 0
    });
    s1.addText("数据分析结果 · 内部报告", {
        x: 0.8, y: 4.8, w: 8.4, h: 0.4,
        fontSize: 12, color: "64748B", fontFace: "Arial", margin: 0
    });

    // ============================================================
    // SLIDE 2: 整体概览
    // ============================================================
    let s2 = pres.addSlide();
    s2.background = { color: C.white };

    s2.addText("📋 整体概览", {
        x: 0.6, y: 0.3, w: 9, h: 0.7,
        fontSize: 32, bold: true, color: C.dark, fontFace: "Arial Black", margin: 0
    });
    // Sub accent line
    s2.addShape(pres.shapes.RECTANGLE, {
        x: 0.6, y: 1.0, w: 1.2, h: 0.04,
        fill: { color: C.primary }
    });

    // 6 stat cards in 3x2 grid
    const stats = [
        { label: "总订单数", value: "50 单", color: C.primary },
        { label: "总销售额", value: "¥50,500", color: C.accent },
        { label: "总销售数量", value: "66 件", color: C.secondary },
        { label: "总利润额", value: "¥14,261", color: "E76F51" },
        { label: "平均利润率", value: "33.42%", color: "2A9D8F" },
        { label: "平均客单价", value: "¥1,010", color: "8B5CF6" },
    ];

    const cardW = 2.7;
    const cardH = 1.6;
    const startX = 0.6;
    const startY = 1.3;
    const gapX = 0.3;
    const gapY = 0.3;

    stats.forEach((stat, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = startX + col * (cardW + gapX);
        const y = startY + row * (cardH + gapY);

        // Card bg
        s2.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x, y, w: cardW, h: cardH,
            fill: { color: C.card },
            roundedCorners: 0.1,
            shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.08 }
        });
        // Top accent stripe
        s2.addShape(pres.shapes.RECTANGLE, {
            x: x + 0.15, y: y + 0.15, w: 0.06, h: cardH - 0.3,
            fill: { color: stat.color }
        });
        // Value
        s2.addText(stat.value, {
            x: x + 0.35, y: y + 0.25, w: cardW - 0.5, h: 0.65,
            fontSize: 24, bold: true, color: stat.color, fontFace: "Arial", margin: 0
        });
        // Label
        s2.addText(stat.label, {
            x: x + 0.35, y: y + 0.95, w: cardW - 0.5, h: 0.4,
            fontSize: 13, color: C.muted, fontFace: "Arial", margin: 0
        });
    });

    // Time range footnote
    s2.addText("数据时间范围：2024-01-05 ~ 2024-05-02", {
        x: 0.6, y: 5.0, w: 8, h: 0.4,
        fontSize: 11, color: C.muted, fontFace: "Arial", margin: 0
    });

    // ============================================================
    // SLIDE 3: 产品类别分析
    // ============================================================
    let s3 = pres.addSlide();
    s3.background = { color: C.lightBg };

    s3.addText("🏷️ 按产品类别分析", {
        x: 0.6, y: 0.3, w: 9, h: 0.7,
        fontSize: 32, bold: true, color: C.dark, fontFace: "Arial Black", margin: 0
    });
    s3.addShape(pres.shapes.RECTANGLE, {
        x: 0.6, y: 1.0, w: 1.2, h: 0.04,
        fill: { color: C.primary }
    });

    // Left: Bar chart
    const catData = [{
        name: "销售额",
        labels: ["电子产品", "服装", "家居", "食品"],
        values: [37586, 6888, 3808, 2218]
    }];

    s3.addChart(pres.charts.BAR, catData, {
        x: 0.4, y: 1.3, w: 5.2, h: 3.8,
        barDir: "col",
        chartColors: [C.primary],
        showTitle: true,
        title: "各品类销售额 (¥)",
        titleColor: C.dark,
        titleFontSize: 12,
        catAxisLabelColor: C.text,
        catAxisLabelFontSize: 11,
        valAxisLabelColor: C.muted,
        valGridLine: { color: "E2E8F0", size: 0.5 },
        catGridLine: { style: "none" },
        showValue: true,
        dataLabelPosition: "outEnd",
        dataLabelColor: C.dark,
        dataLabelFontSize: 10,
        showLegend: false,
    });

    // Right: Category breakdown cards
    const categories = [
        { name: "电子产品", sales: "¥37,586", pct: "74.4%", color: C.primary },
        { name: "服装", sales: "¥6,888", pct: "13.6%", color: C.secondary },
        { name: "家居", sales: "¥3,808", pct: "7.5%", color: C.accent },
        { name: "食品", sales: "¥2,218", pct: "4.4%", color: "E76F51" },
    ];

    categories.forEach((cat, i) => {
        const y = 1.3 + i * 0.95;
        // Card
        s3.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x: 5.8, y, w: 3.7, h: 0.8,
            fill: { color: C.white },
            roundedCorners: 0.08,
            shadow: { type: "outer", color: "000000", blur: 4, offset: 1, angle: 135, opacity: 0.06 }
        });
        // Color dot
        s3.addShape(pres.shapes.OVAL, {
            x: 5.95, y: y + 0.2, w: 0.4, h: 0.4,
            fill: { color: cat.color }
        });
        // Name
        s3.addText(cat.name, {
            x: 6.5, y: y + 0.08, w: 1.5, h: 0.35,
            fontSize: 13, bold: true, color: C.text, fontFace: "Arial", margin: 0
        });
        // Sales
        s3.addText(cat.sales, {
            x: 6.5, y: y + 0.42, w: 1.5, h: 0.3,
            fontSize: 11, color: C.muted, fontFace: "Arial", margin: 0
        });
        // Percentage - big
        s3.addText(cat.pct, {
            x: 8.3, y: y + 0.1, w: 1.1, h: 0.6,
            fontSize: 20, bold: true, color: cat.color, fontFace: "Arial",
            align: "right", margin: 0
        });
    });

    // ============================================================
    // SLIDE 4: 可视化图表（使用图片）
    // ============================================================
    let s4 = pres.addSlide();
    s4.background = { color: C.white };

    s4.addText("📈 可视化图表分析", {
        x: 0.6, y: 0.3, w: 9, h: 0.7,
        fontSize: 32, bold: true, color: C.dark, fontFace: "Arial Black", margin: 0
    });
    s4.addShape(pres.shapes.RECTANGLE, {
        x: 0.6, y: 1.0, w: 1.2, h: 0.04,
        fill: { color: C.primary }
    });

    // Chart 1: 产品类别 & 地区分析
    s4.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 0.5, y: 1.3, w: 4.4, h: 3.9,
        fill: { color: C.card },
        roundedCorners: 0.1,
        shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.08 }
    });
    s4.addText("产品类别 & 地区分析", {
        x: 0.7, y: 1.4, w: 4, h: 0.4,
        fontSize: 13, bold: true, color: C.dark, fontFace: "Arial", margin: 0
    });
    s4.addImage({
        path: "https://sally-image.app/1.png",
        x: 0.7, y: 1.85, w: 4.0, h: 3.15
    });

    // Chart 2: 销售员 & 月度趋势
    s4.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 5.1, y: 1.3, w: 4.4, h: 3.9,
        fill: { color: C.card },
        roundedCorners: 0.1,
        shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.08 }
    });
    s4.addText("销售员 & 月度趋势", {
        x: 5.3, y: 1.4, w: 4, h: 0.4,
        fontSize: 13, bold: true, color: C.dark, fontFace: "Arial", margin: 0
    });
    s4.addImage({
        path: "https://sally-image.app/2.png",
        x: 5.3, y: 1.85, w: 4.0, h: 3.15
    });

    // ============================================================
    // SLIDE 5: 图表3 + 客户分析
    // ============================================================
    let s5 = pres.addSlide();
    s5.background = { color: C.lightBg };

    s5.addText("🔍 客户 & 支付分析", {
        x: 0.6, y: 0.3, w: 9, h: 0.7,
        fontSize: 32, bold: true, color: C.dark, fontFace: "Arial Black", margin: 0
    });
    s5.addShape(pres.shapes.RECTANGLE, {
        x: 0.6, y: 1.0, w: 1.2, h: 0.04,
        fill: { color: C.primary }
    });

    // Left: Chart 3
    s5.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 0.5, y: 1.3, w: 5.5, h: 3.9,
        fill: { color: C.white },
        roundedCorners: 0.1,
        shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.08 }
    });
    s5.addText("客户类型 & 支付方式 & 利润率", {
        x: 0.7, y: 1.4, w: 5, h: 0.4,
        fontSize: 13, bold: true, color: C.dark, fontFace: "Arial", margin: 0
    });
    s5.addImage({
        path: "https://sally-image.app/3.png",
        x: 0.7, y: 1.85, w: 5.1, h: 3.15
    });

    // Right: Key insights cards
    const insights = [
        { label: "老客户占比", value: "66.9%", subtitle: "客户留存表现良好", color: C.primary },
        { label: "支付宝占比", value: "62.5%", subtitle: "主流支付方式", color: C.secondary },
        { label: "李四贡献", value: "62.5%", subtitle: "销售额 ¥31,587", color: C.accent },
    ];

    insights.forEach((ins, i) => {
        const y = 1.3 + i * 1.35;
        s5.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x: 6.3, y, w: 3.3, h: 1.15,
            fill: { color: C.white },
            roundedCorners: 0.08,
            shadow: { type: "outer", color: "000000", blur: 4, offset: 1, angle: 135, opacity: 0.06 }
        });
        // Left accent
        s5.addShape(pres.shapes.RECTANGLE, {
            x: 6.3, y: y + 0.15, w: 0.05, h: 0.85,
            fill: { color: ins.color }
        });
        s5.addText(ins.value, {
            x: 6.55, y: y + 0.08, w: 2.8, h: 0.5,
            fontSize: 22, bold: true, color: ins.color, fontFace: "Arial", margin: 0
        });
        s5.addText(ins.label + "  ·  " + ins.subtitle, {
            x: 6.55, y: y + 0.6, w: 2.8, h: 0.4,
            fontSize: 11, color: C.muted, fontFace: "Arial", margin: 0
        });
    });

    // ============================================================
    // SLIDE 6: 关键发现
    // ============================================================
    let s6 = pres.addSlide();
    s6.background = { color: C.dark };

    // Decorative shapes
    s6.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 10, h: 5.625,
        fill: { color: C.dark2, transparency: 50 }
    });
    s6.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 5.0, w: 10, h: 0.625,
        fill: { color: C.primary, transparency: 40 }
    });

    s6.addText("🔑 关键发现", {
        x: 0.6, y: 0.3, w: 9, h: 0.7,
        fontSize: 32, bold: true, color: C.white, fontFace: "Arial Black", margin: 0
    });
    s6.addShape(pres.shapes.RECTANGLE, {
        x: 0.6, y: 1.0, w: 1.2, h: 0.04,
        fill: { color: C.accent }
    });

    const findings = [
        { num: "01", title: "电子产品一枝独秀", desc: "贡献了74.4%的销售额，是绝对核心品类，但平均利润率（26%）为所有类别中最低" },
        { num: "02", title: "食品利润率最高", desc: "平均利润率高达42%，虽然销售额仅占4.4%，但利润贡献可观" },
        { num: "03", title: "地区分布均衡", desc: "华北（41.3%）、华东（34%）、华南（24.7%）三大区域分布较为均衡" },
        { num: "04", title: "李四表现突出", desc: "贡献了62.5%的销售额（¥31,587），远超其他销售员，主要负责大量电子产品订单" },
        { num: "05", title: "老客户留存良好", desc: "老客户贡献了66.9%的销售额，客户留存表现优秀" },
        { num: "06", title: "月度趋势下滑", desc: "1月为销售高峰（¥23,019），之后呈下降趋势，需关注后续月份的销售策略" },
    ];

    // 3x2 grid layout
    findings.forEach((item, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = 0.6 + col * 3.1;
        const y = 1.3 + row * 1.95;

        // Number circle
        s6.addShape(pres.shapes.OVAL, {
            x, y: y + 0.05, w: 0.45, h: 0.45,
            fill: { color: C.secondary, transparency: 20 }
        });
        s6.addText(item.num, {
            x, y: y + 0.05, w: 0.45, h: 0.45,
            fontSize: 13, bold: true, color: C.white, fontFace: "Arial",
            align: "center", valign: "middle", margin: 0
        });
        // Title
        s6.addText(item.title, {
            x: x + 0.6, y: y, w: 2.3, h: 0.45,
            fontSize: 15, bold: true, color: C.white, fontFace: "Arial", margin: 0
        });
        // Description
        s6.addText(item.desc, {
            x: x + 0.6, y: y + 0.5, w: 2.3, h: 0.8,
            fontSize: 11, color: "94A3B8", fontFace: "Arial", margin: 0
        });
        // Separator line
        if (col < 2) {
            s6.addShape(pres.shapes.RECTANGLE, {
                x: x + 2.85, y: y + 0.1, w: 0.02, h: 1.2,
                fill: { color: "FFFFFF", transparency: 80 }
            });
        }
    });

    // ============================================================
    // SLIDE 7: 总结与行动建议
    // ============================================================
    let s7 = pres.addSlide();
    s7.background = { color: C.lightBg };

    s7.addText("🎯 总结与行动建议", {
        x: 0.6, y: 0.3, w: 9, h: 0.7,
        fontSize: 32, bold: true, color: C.dark, fontFace: "Arial Black", margin: 0
    });
    s7.addShape(pres.shapes.RECTANGLE, {
        x: 0.6, y: 1.0, w: 1.2, h: 0.04,
        fill: { color: C.primary }
    });

    // 3 recommendation cards
    const recs = [
        {
            icon: "📱",
            title: "巩固核心品类",
            desc: "电子产品贡献74.4%销售额，应继续深耕该品类，同时优化成本结构提升利润率（当前仅26%）",
            color: C.primary
        },
        {
            icon: "📈",
            title: "扭转下滑趋势",
            desc: "1月销售高峰后持续下滑，建议制定季度促销计划，激活老客户复购，拓展新客户群体",
            color: C.accent
        },
        {
            icon: "👤",
            title: "复制成功经验",
            desc: "李四贡献62.5%销售额，分析其销售方法并推广至团队；同时关注食品等高利润品类发展",
            color: C.secondary
        },
    ];

    recs.forEach((rec, i) => {
        const x = 0.6 + i * 3.1;
        // Card
        s7.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x, y: 1.3, w: 2.85, h: 3.8,
            fill: { color: C.white },
            roundedCorners: 0.1,
            shadow: { type: "outer", color: "000000", blur: 8, offset: 3, angle: 135, opacity: 0.1 }
        });
        // Top color bar
        s7.addShape(pres.shapes.RECTANGLE, {
            x, y: 1.3, w: 2.85, h: 0.06,
            fill: { color: rec.color }
        });
        // Icon circle
        s7.addShape(pres.shapes.OVAL, {
            x: x + 0.85, y: 1.65, w: 1.0, h: 1.0,
            fill: { color: rec.color, transparency: 85 }
        });
        s7.addText(rec.icon, {
            x: x + 0.85, y: 1.65, w: 1.0, h: 1.0,
            fontSize: 32, align: "center", valign: "middle", margin: 0
        });
        // Title
        s7.addText(rec.title, {
            x: x + 0.2, y: 2.8, w: 2.45, h: 0.5,
            fontSize: 18, bold: true, color: C.dark, fontFace: "Arial",
            align: "center", margin: 0
        });
        // Description
        s7.addText(rec.desc, {
            x: x + 0.25, y: 3.35, w: 2.35, h: 1.5,
            fontSize: 12, color: C.muted, fontFace: "Arial",
            align: "center", margin: 0
        });
    });

    return await pres.write({ outputType: 'base64' });
}

export default main