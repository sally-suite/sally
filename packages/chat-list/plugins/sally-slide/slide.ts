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
    pres.author = '数据分析团队';
    pres.title = '销售数据汇总分析报告';

    // ========== COLOR PALETTE ==========
    const colors = {
        primary: "1E2761",    // 深蓝 - 主色
        secondary: "028090",  // 青绿 - 辅助色
        accent: "F96167",     // 珊瑚红 - 强调色
        light: "F5F7FA",      // 浅灰背景
        white: "FFFFFF",
        dark: "1A1A2E",
        text: "2D3436",
        muted: "636E72",
        cardBg: "F0F3F8"
    };

    // ========== SLIDE 1: 封面 ==========
    let slide1 = pres.addSlide();
    slide1.background = { color: colors.primary };

    // 装饰形状 - 左上角
    slide1.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 3.5, h: 0.08, fill: { color: colors.accent }
    });
    // 装饰形状 - 右下大色块
    slide1.addShape(pres.shapes.RECTANGLE, {
        x: 6, y: 3.8, w: 4, h: 1.825, fill: { color: "162050" }
    });
    // 装饰圆
    slide1.addShape(pres.shapes.OVAL, {
        x: 8.5, y: 0.3, w: 1.2, h: 1.2, fill: { color: colors.accent, transparency: 80 }
    });
    slide1.addShape(pres.shapes.OVAL, {
        x: 8.8, y: 0.6, w: 0.6, h: 0.6, fill: { color: colors.secondary, transparency: 60 }
    });

    // 主标题
    slide1.addText("销售数据汇总分析报告", {
        x: 0.8, y: 1.6, w: 8.4, h: 1.2,
        fontSize: 44, bold: true, color: colors.white, fontFace: "Arial Black", margin: 0
    });

    // 副标题
    slide1.addText("2024年1月 — 2024年5月  |  总销售额 ¥50,500", {
        x: 0.8, y: 2.9, w: 8.4, h: 0.6,
        fontSize: 16, color: "CADCFC", fontFace: "Arial", margin: 0
    });

    // 分隔线
    slide1.addShape(pres.shapes.RECTANGLE, {
        x: 0.8, y: 3.7, w: 2.5, h: 0.04, fill: { color: colors.accent }
    });

    // 底部信息
    slide1.addText("数据分析团队  |  报告日期：2024年5月", {
        x: 0.8, y: 4.6, w: 5, h: 0.5,
        fontSize: 12, color: "8899BB", fontFace: "Arial", margin: 0
    });

    // ========== SLIDE 2: 整体概览 ==========
    let slide2 = pres.addSlide();
    slide2.background = { color: colors.white };

    // 顶部装饰条
    slide2.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 10, h: 0.06, fill: { color: colors.primary }
    });

    // 标题
    slide2.addText("📋  整体概览", {
        x: 0.6, y: 0.3, w: 8.8, h: 0.7,
        fontSize: 28, bold: true, color: colors.primary, fontFace: "Arial Black", margin: 0
    });

    // 6个关键指标卡片 - 2行3列
    const metrics = [
        { label: "总订单数", value: "50 单", color: colors.primary },
        { label: "总销售额", value: "¥50,500", color: colors.accent },
        { label: "总销售数量", value: "66 件", color: colors.secondary },
        { label: "总利润额", value: "¥14,261", color: colors.primary },
        { label: "平均利润率", value: "33.42%", color: colors.accent },
        { label: "平均客单价", value: "¥1,010", color: colors.secondary }
    ];

    metrics.forEach((m, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = 0.6 + col * 3.1;
        const y = 1.3 + row * 2.0;

        // 卡片背景
        slide2.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x: x, y: y, w: 2.8, h: 1.7,
            fill: { color: colors.cardBg },
            rectRadius: 0.1,
            shadow: { type: "outer", color: "000000", blur: 4, offset: 1, angle: 135, opacity: 0.08 }
        });

        // 数值
        slide2.addText(m.value, {
            x: x, y: y + 0.2, w: 2.8, h: 0.9,
            fontSize: 30, bold: true, color: m.color, fontFace: "Arial Black",
            align: "center", margin: 0
        });

        // 标签
        slide2.addText(m.label, {
            x: x, y: y + 1.1, w: 2.8, h: 0.4,
            fontSize: 13, color: colors.muted, fontFace: "Arial",
            align: "center", margin: 0
        });
    });

    // 时间范围
    slide2.addText("数据时间范围：2024-01-05  ~  2024-05-02", {
        x: 0.6, y: 5.0, w: 8.8, h: 0.4,
        fontSize: 11, color: colors.muted, fontFace: "Arial", italic: true, margin: 0
    });

    // ========== SLIDE 3: 产品类别分析 ==========
    let slide3 = pres.addSlide();
    slide3.background = { color: colors.white };

    slide3.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 10, h: 0.06, fill: { color: colors.primary }
    });

    slide3.addText("🏷️  按产品类别分析", {
        x: 0.6, y: 0.3, w: 8.8, h: 0.7,
        fontSize: 28, bold: true, color: colors.primary, fontFace: "Arial Black", margin: 0
    });

    // 左侧：柱状图
    slide3.addChart(pres.charts.BAR, [{
        name: "销售额",
        labels: ["电子产品", "服装", "家居", "食品"],
        values: [37586, 6888, 3808, 2218]
    }], {
        x: 0.4, y: 1.2, w: 5.2, h: 3.8,
        barDir: "col",
        chartColors: ["1E2761", "028090", "F96167", "F9E795"],
        chartArea: { fill: { color: colors.white } },
        catAxisLabelColor: colors.text,
        valAxisLabelColor: colors.muted,
        valGridLine: { color: "E2E8F0", size: 0.5 },
        catGridLine: { style: "none" },
        showValue: true,
        dataLabelPosition: "outEnd",
        dataLabelColor: colors.text,
        dataLabelFontSize: 10,
        showLegend: false,
        showTitle: true,
        title: "各品类销售额 (¥)",
        titleColor: colors.text,
        titleFontSize: 12
    });

    // 右侧：占比表格
    const categories = [
        { name: "电子产品", sales: "¥37,586", pct: "74.4%", color: "1E2761" },
        { name: "服装", sales: "¥6,888", pct: "13.6%", color: "028090" },
        { name: "家居", sales: "¥3,808", pct: "7.5%", color: "F96167" },
        { name: "食品", sales: "¥2,218", pct: "4.4%", color: "F9E795" }
    ];

    // 右侧卡片背景
    slide3.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x: 5.9, y: 1.2, w: 3.7, h: 3.8,
        fill: { color: colors.cardBg },
        rectRadius: 0.1,
        shadow: { type: "outer", color: "000000", blur: 4, offset: 1, angle: 135, opacity: 0.08 }
    });

    slide3.addText("品类占比", {
        x: 6.1, y: 1.3, w: 3.3, h: 0.5,
        fontSize: 16, bold: true, color: colors.primary, fontFace: "Arial", margin: 0
    });

    // 分隔线
    slide3.addShape(pres.shapes.RECTANGLE, {
        x: 6.1, y: 1.85, w: 3.3, h: 0.02, fill: { color: "DDE2EB" }
    });

    categories.forEach((cat, i) => {
        const y = 2.0 + i * 0.7;

        // 色块
        slide3.addShape(pres.shapes.RECTANGLE, {
            x: 6.1, y: y + 0.12, w: 0.28, h: 0.28,
            fill: { color: cat.color }
        });

        // 名称
        slide3.addText(cat.name, {
            x: 6.5, y: y, w: 1.3, h: 0.5,
            fontSize: 13, color: colors.text, fontFace: "Arial", margin: 0
        });

        // 销售额
        slide3.addText(cat.sales, {
            x: 7.8, y: y, w: 1.0, h: 0.5,
            fontSize: 13, color: colors.text, fontFace: "Arial", bold: true, margin: 0
        });

        // 占比
        slide3.addText(cat.pct, {
            x: 8.8, y: y, w: 0.6, h: 0.5,
            fontSize: 14, bold: true, color: cat.color, fontFace: "Arial Black", margin: 0
        });
    });

    // 底部注释
    slide3.addText("💡 电子产品贡献了 74.4% 的销售额，是绝对的核心品类", {
        x: 0.6, y: 5.0, w: 8.8, h: 0.4,
        fontSize: 11, color: colors.muted, fontFace: "Arial", italic: true, margin: 0
    });

    // ========== SLIDE 4: 可视化图表1 - 产品类别 & 地区分析 ==========
    let slide4 = pres.addSlide();
    slide4.background = { color: colors.white };

    slide4.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 10, h: 0.06, fill: { color: colors.secondary }
    });

    slide4.addText("📈  产品类别 & 地区分析", {
        x: 0.6, y: 0.3, w: 8.8, h: 0.7,
        fontSize: 28, bold: true, color: colors.primary, fontFace: "Arial Black", margin: 0
    });

    // 使用文档中的图表图片
    slide4.addImage({
        path: "https://sally-image.app/moffyllt2g7eh.png",
        x: 0.5, y: 1.1, w: 9.0, h: 4.0
    });

    // ========== SLIDE 5: 可视化图表2 - 销售员 & 月度趋势 ==========
    let slide5 = pres.addSlide();
    slide5.background = { color: colors.white };

    slide5.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 10, h: 0.06, fill: { color: colors.secondary }
    });

    slide5.addText("📈  销售员 & 月度趋势分析", {
        x: 0.6, y: 0.3, w: 8.8, h: 0.7,
        fontSize: 28, bold: true, color: colors.primary, fontFace: "Arial Black", margin: 0
    });

    slide5.addImage({
        path: "https://sally-image.app/moffyllx9g98f.png",
        x: 0.5, y: 1.1, w: 9.0, h: 3.9
    });

    // ========== SLIDE 6: 可视化图表3 - 客户类型 & 支付方式 & 利润率 ==========
    let slide6 = pres.addSlide();
    slide6.background = { color: colors.white };

    slide6.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 10, h: 0.06, fill: { color: colors.secondary }
    });

    slide6.addText("📈  客户类型 & 支付方式 & 利润率", {
        x: 0.6, y: 0.3, w: 8.8, h: 0.7,
        fontSize: 28, bold: true, color: colors.primary, fontFace: "Arial Black", margin: 0
    });

    slide6.addImage({
        path: "https://sally-image.app/moffyllyy8vf1.png",
        x: 0.5, y: 1.1, w: 9.0, h: 2.8
    });

    // ========== SLIDE 7: 关键发现 ==========
    let slide7 = pres.addSlide();
    slide7.background = { color: colors.white };

    slide7.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 10, h: 0.06, fill: { color: colors.accent }
    });

    slide7.addText("🔍  关键发现与洞察", {
        x: 0.6, y: 0.3, w: 8.8, h: 0.7,
        fontSize: 28, bold: true, color: colors.primary, fontFace: "Arial Black", margin: 0
    });

    // 7个发现 - 左侧4个，右侧3个
    const findings = [
        { title: "电子产品一枝独秀", desc: "贡献 74.4% 销售额，但利润率仅 26%，为所有品类最低" },
        { title: "食品利润率最高", desc: "平均利润率高达 42%，销售额虽仅占 4.4%，利润贡献可观" },
        { title: "地区分布均衡", desc: "华北 41.3% 、华东 34% 、华南 24.7%，三大区域较为均衡" },
        { title: "李四表现突出", desc: "贡献 62.5% 销售额（¥31,587），主要负责大量电子产品订单" },
        { title: "老客户留存良好", desc: "老客户贡献 66.9% 销售额，客户留存表现优秀" },
        { title: "月度趋势下滑", desc: "1月为销售高峰（¥23,019），之后呈持续下降趋势" },
        { title: "支付宝为主流支付", desc: "支付宝占 62.5%，与李四的销售额占比高度吻合" }
    ];

    findings.forEach((f, i) => {
        const col = i < 4 ? 0 : 1;
        const row = i < 4 ? i : i - 4;
        const x = 0.6 + col * 4.7;
        const y = 1.2 + row * 1.05;

        // 卡片
        slide7.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x: x, y: y, w: 4.4, h: 0.9,
            fill: { color: colors.cardBg },
            rectRadius: 0.08,
            shadow: { type: "outer", color: "000000", blur: 3, offset: 1, angle: 135, opacity: 0.06 }
        });

        // 序号圆
        slide7.addShape(pres.shapes.OVAL, {
            x: x + 0.15, y: y + 0.2, w: 0.5, h: 0.5,
            fill: { color: i === 0 ? colors.accent : colors.primary }
        });
        slide7.addText(String(i + 1), {
            x: x + 0.15, y: y + 0.2, w: 0.5, h: 0.5,
            fontSize: 14, bold: true, color: colors.white, fontFace: "Arial",
            align: "center", valign: "middle", margin: 0
        });

        // 标题
        slide7.addText(f.title, {
            x: x + 0.8, y: y + 0.08, w: 3.4, h: 0.35,
            fontSize: 12, bold: true, color: colors.primary, fontFace: "Arial", margin: 0
        });

        // 描述
        slide7.addText(f.desc, {
            x: x + 0.8, y: y + 0.42, w: 3.4, h: 0.4,
            fontSize: 10, color: colors.muted, fontFace: "Arial", margin: 0
        });
    });

    // ========== SLIDE 8: 结尾页 ==========
    let slide8 = pres.addSlide();
    slide8.background = { color: colors.primary };

    // 装饰
    slide8.addShape(pres.shapes.RECTANGLE, {
        x: 0, y: 0, w: 10, h: 0.08, fill: { color: colors.accent }
    });

    slide8.addShape(pres.shapes.OVAL, {
        x: -1, y: 3.5, w: 3, h: 3, fill: { color: colors.secondary, transparency: 85 }
    });
    slide8.addShape(pres.shapes.OVAL, {
        x: 8, y: -0.5, w: 2, h: 2, fill: { color: colors.accent, transparency: 85 }
    });

    slide8.addText("感谢阅读", {
        x: 0.8, y: 1.6, w: 8.4, h: 1.2,
        fontSize: 48, bold: true, color: colors.white, fontFace: "Arial Black",
        align: "center", margin: 0
    });

    slide8.addText("THANK YOU", {
        x: 0.8, y: 2.7, w: 8.4, h: 0.6,
        fontSize: 16, color: "CADCFC", fontFace: "Arial",
        align: "center", letterSpacing: 6, margin: 0
    });

    slide8.addShape(pres.shapes.RECTANGLE, {
        x: 4.2, y: 3.5, w: 1.6, h: 0.04, fill: { color: colors.accent }
    });

    slide8.addText("数据分析团队", {
        x: 0.8, y: 3.8, w: 8.4, h: 0.5,
        fontSize: 14, color: "8899BB", fontFace: "Arial",
        align: "center", margin: 0
    });

    return await pres.write({ outputType: 'base64' });
}


export default main