import pptxgen from 'pptxgenjs'


export async function main(pres: pptxgen) {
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
    await (async function () {
        pres.layout = 'LAYOUT_16x9';
        pres.author = 'Sally AI';
        pres.title = '综合数学公式测试';

        let slide = pres.addSlide();
        slide.background = { color: "0F172A" };

        // 顶部装饰线
        slide.addShape(pres.shapes.RECTANGLE, {
            x: 0, y: 0, w: 10, h: 0.06, fill: { color: "38BDF8" }
        });

        // 标题
        slide.addText("综合数学公式测试", {
            x: 0.5, y: 0.15, w: 9, h: 0.55,
            fontSize: 30, bold: true, color: "F8FAFC", fontFace: "Arial Black", margin: 0
        });

        slide.addText("涵盖多种符号组合的复杂公式渲染验证", {
            x: 0.5, y: 0.65, w: 9, h: 0.3,
            fontSize: 13, color: "64748B", fontFace: "Arial", margin: 0
        });

        // ==================== 第1个公式：微积分综合 ====================
        slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x: 0.3, y: 1.05, w: 4.55, h: 1.35,
            fill: { color: "1E293B" }, rectRadius: 0.08,
            shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.2 }
        });

        slide.addText("微积分综合", {
            x: 0.45, y: 1.08, w: 4.25, h: 0.28,
            fontSize: 12, bold: true, color: "38BDF8", fontFace: "Arial", margin: 0
        });

        slide.addText("$$\\int_{0}^{\\infty} e^{-x^2} \\, dx = \\frac{\\sqrt{\\pi}}{2}$$", {
            x: 0.45, y: 1.38, w: 4.25, h: 0.42,
            fontSize: 13, color: "F8FAFC", fontFace: "Arial", align: "center", margin: 0
        });

        slide.addText("$$\\frac{\\partial^2 u}{\\partial t^2} = c^2 \\nabla^2 u$$", {
            x: 0.45, y: 1.78, w: 4.25, h: 0.42,
            fontSize: 13, color: "F8FAFC", fontFace: "Arial", align: "center", margin: 0
        });

        // ==================== 第2个公式：线性代数 ====================
        slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x: 5.15, y: 1.05, w: 4.55, h: 1.35,
            fill: { color: "1E293B" }, rectRadius: 0.08,
            shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.2 }
        });

        slide.addText("线性代数与矩阵", {
            x: 5.3, y: 1.08, w: 4.25, h: 0.28,
            fontSize: 12, bold: true, color: "38BDF8", fontFace: "Arial", margin: 0
        });

        slide.addText("$$\\det\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} = ad - bc$$", {
            x: 5.3, y: 1.36, w: 4.25, h: 0.45,
            fontSize: 13, color: "F8FAFC", fontFace: "Arial", align: "center", margin: 0
        });

        slide.addText("$$\\mathbf{A}\\mathbf{x} = \\lambda \\mathbf{x}, \\; \\lambda \\in \\mathbb{C}$$", {
            x: 5.3, y: 1.78, w: 4.25, h: 0.42,
            fontSize: 13, color: "F8FAFC", fontFace: "Arial", align: "center", margin: 0
        });

        // ==================== 第3个公式：概率与统计 ====================
        slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x: 0.3, y: 2.55, w: 4.55, h: 1.35,
            fill: { color: "1E293B" }, rectRadius: 0.08,
            shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.2 }
        });

        slide.addText("概率与统计", {
            x: 0.45, y: 2.58, w: 4.25, h: 0.28,
            fontSize: 12, bold: true, color: "38BDF8", fontFace: "Arial", margin: 0
        });

        slide.addText("$$P(X \\leq x) = \\Phi\\!\\left(\\frac{x - \\mu}{\\sigma}\\right)$$", {
            x: 0.45, y: 2.88, w: 4.25, h: 0.42,
            fontSize: 13, color: "F8FAFC", fontFace: "Arial", align: "center", margin: 0
        });

        slide.addText("$$\\mathbb{E}[X] = \\sum_{i=1}^{\\infty} x_i \\, p_i, \\; \\mathrm{Var}(X) = \\sigma^2$$", {
            x: 0.45, y: 3.28, w: 4.25, h: 0.42,
            fontSize: 13, color: "F8FAFC", fontFace: "Arial", align: "center", margin: 0
        });

        // ==================== 第4个公式：数论与组合 ====================
        slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x: 5.15, y: 2.55, w: 4.55, h: 1.35,
            fill: { color: "1E293B" }, rectRadius: 0.08,
            shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.2 }
        });

        slide.addText("数论与组合数学", {
            x: 5.3, y: 2.58, w: 4.25, h: 0.28,
            fontSize: 12, bold: true, color: "38BDF8", fontFace: "Arial", margin: 0
        });

        slide.addText("$$\\sum_{k=0}^{n} \\binom{n}{k} = 2^n, \\; n \\in \\mathbb{N}^+$$", {
            x: 5.3, y: 2.88, w: 4.25, h: 0.42,
            fontSize: 13, color: "F8FAFC", fontFace: "Arial", align: "center", margin: 0
        });

        slide.addText("$$\\Gamma(z) = \\int_{0}^{\\infty} t^{z-1} e^{-t} \\, dt$$", {
            x: 5.3, y: 3.28, w: 4.25, h: 0.42,
            fontSize: 13, color: "F8FAFC", fontFace: "Arial", align: "center", margin: 0
        });

        // ==================== 第5个公式：超大综合公式 ====================
        slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
            x: 0.3, y: 4.05, w: 9.4, h: 1.35,
            fill: { color: "1E293B" }, rectRadius: 0.08,
            shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.2 }
        });

        slide.addText("超大综合公式", {
            x: 0.45, y: 4.08, w: 9.1, h: 0.28,
            fontSize: 12, bold: true, color: "38BDF8", fontFace: "Arial", margin: 0
        });

        slide.addText("$$\\hat{\\beta} = \\arg\\min_{\\beta \\in \\mathbb{R}^p} \\left\\{ \\sum_{i=1}^{n} \\left( y_i - \\beta^\\top \\mathbf{x}_i \\right)^2 + \\lambda \\sum_{j=1}^{p} |\\beta_j| \\right\\}$$", {
            x: 0.45, y: 4.36, w: 9.1, h: 0.42,
            fontSize: 12, color: "F8FAFC", fontFace: "Arial", align: "center", margin: 0
        });

        slide.addText("$$\\iint_{\\partial V} \\mathbf{E} \\cdot d\\mathbf{S} = \\frac{1}{\\varepsilon_0} \\iiint_V \\rho \\, dV \\quad \\Longleftrightarrow \\quad \\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}$$", {
            x: 0.45, y: 4.76, w: 9.1, h: 0.42,
            fontSize: 12, color: "F8FAFC", fontFace: "Arial", align: "center", margin: 0
        });

        // 底部脚注
        slide.addText("覆盖符号：积分 求和 极限 偏导 矩阵 希腊字母 箭头 集合 微分算子 装饰符号 等 | 2026-05-23", {
            x: 0.5, y: 5.35, w: 9, h: 0.2,
            fontSize: 9, color: "475569", fontFace: "Arial", margin: 0
        });

    })();



    return await pres.writeFile(`slide.pptx`)
}


export default main