
async function main(slideApi, log) {
    const slideId = "263#3613108866";

    // Slide: 13.33" x 7.5" (16:9), margin = 0.6"
    const M = 0.6;
    const SLIDE_W = 13.33;

    // ===== 1. Background =====
    await slideApi.set_slide_background(slideId, { type: "color", color: "F7FAFC" });

    // ===== 2. Top accent bar =====
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0, top: 0, width: SLIDE_W, height: 0.06,
        style: { fillColor: "028090", fillType: "solid" }
    });

    // ===== 3. Title =====
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: M, top: 0.25, width: SLIDE_W - 2 * M, height: 0.6,
        text: "关键要点总结",
        style: { font: { size: 34, bold: true, color: "1A202C", name: "Arial" }, fillType: "none" }
    });

    // ===== 4. Subtitle =====
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: M, top: 0.8, width: SLIDE_W - 2 * M, height: 0.32,
        text: "余弦相似度的四大核心优势",
        style: { font: { size: 14, color: "718096", name: "Arial" }, fillType: "none" }
    });

    // ===== 5. Accent dot =====
    await slideApi.add_shape(slideId, {
        type: "ellipse",
        left: M, top: 0.97, width: 0.08, height: 0.08,
        style: { fillColor: "028090", fillType: "solid" }
    });

    log("Header elements done.");

    // ===== 6. 2x2 Grid Cards =====
    const gridTop = 1.35;
    const cardW = 5.86;
    const cardH = 2.15;
    const gapX = 0.4;
    const gapY = 0.35;

    const cards = [
        { num: "01", title: "方向决定相似度", desc: "余弦相似度只关注向量的方向，不受向量长度影响", icon: "🎯", row: 0, col: 0, color: "028090" },
        { num: "02", title: "值域直观易懂", desc: "从 -1 到 1，正负号清晰指示相似或相反", icon: "📐", row: 0, col: 1, color: "00A896" },
        { num: "03", title: "高维空间表现优异", desc: "相比欧几里得距离，在高维数据中更加稳健", icon: "🚀", row: 1, col: 0, color: "02C39A" },
        { num: "04", title: "广泛应用于AI领域", desc: "NLP、推荐系统、图像检索等核心场景", icon: "🤖", row: 1, col: 1, color: "1B7A6E" }
    ];

    for (const c of cards) {
        const cx = M + c.col * (cardW + gapX);
        const cy = gridTop + c.row * (cardH + gapY);

        // Card bg
        await slideApi.add_shape(slideId, {
            type: "rectangle", left: cx, top: cy, width: cardW, height: cardH,
            style: {
                fillColor: "FFFFFF", fillType: "solid",
                shadow: { type: "outer", color: "000000", blur: 8, offset: 2, angle: 135, opacity: 0.08 }
            }
        });

        // Left accent bar
        await slideApi.add_shape(slideId, {
            type: "rectangle", left: cx, top: cy, width: 0.06, height: cardH,
            style: { fillColor: c.color, fillType: "solid" }
        });
        const circle = {
            top: cy + 0.35,
            height: 2,
            width: 2,
        }
        const fontSize = 32;
        const internalPadding = 3 / 72; // ~0.0417 inches
        const textHeight = (fontSize * 1.2) / 72;
        const circleCenter = circle.top + circle.height / 2;
        const textVisualCenter = textHeight / 2;
        const newTop = circleCenter - textVisualCenter - internalPadding;

        // Number badge
        await slideApi.add_shape(slideId, {
            type: "ellipse", left: cx + 0.4, top: circle.top, width: circle.width, height: circle.height,
            style: { fillColor: c.color, fillType: "solid", opacity: 0.12 }
        });

        // Number text
        await slideApi.add_shape(slideId, {
            type: "textbox", left: cx + 0.4, top: newTop, width: circle.width, height: textHeight,
            text: c.num,
            style: { font: { size: fontSize, bold: true, color: c.color, name: "Arial" }, fillType: "none", align: "center" }
        });

        // Title
        await slideApi.add_shape(slideId, {
            type: "textbox", left: cx + 1.2, top: cy + 0.35, width: cardW - 1.8, height: 0.45,
            text: c.title,
            style: { font: { size: 19, bold: true, color: "2D3748", name: "Arial" }, fillType: "none" }
        });

        // Description
        await slideApi.add_shape(slideId, {
            type: "textbox", left: cx + 1.2, top: cy + 0.85, width: cardW - 1.8, height: 0.7,
            text: c.desc,
            style: { font: { size: 13.5, color: "718096", name: "Arial" }, fillType: "none" }
        });

        // Icon
        await slideApi.add_shape(slideId, {
            type: "textbox", left: cx + cardW - 0.85, top: cy + cardH - 0.72, width: 0.65, height: 0.55,
            text: c.icon,
            style: { font: { size: 26 }, fillType: "none", align: "center" }
        });
    }

    log("4 cards done.");

    // ===== 7. Bottom tagline =====
    await slideApi.add_shape(slideId, {
        type: "textbox", left: M, top: 6.35, width: SLIDE_W - 2 * M, height: 0.32,
        text: "余弦相似度 — 机器学习中衡量向量方向相似性的首选度量",
        style: { font: { size: 11, italic: true, color: "A0AEC0", name: "Arial" }, fillType: "none" }
    });

    // ===== 8. Bottom decorative line =====
    await slideApi.add_shape(slideId, {
        type: "rectangle", left: M, top: 6.75, width: 3, height: 0.03,
        style: { fillColor: "02C39A", fillType: "solid" }
    });

    // ===== Verify =====
    const final = await slideApi.get_slide_detail(slideId);
    log("Total shapes created:", final.shapes.length);

    // Check rightmost element
    let maxRight = 0;
    for (const s of final.shapes) {
        const r = s.left + s.width;
        if (r > maxRight) maxRight = r;
    }
    log("Rightmost edge:", maxRight.toFixed(2), "in  /  Slide width:", SLIDE_W.toFixed(2), "in");
    log("Right margin:", (SLIDE_W - maxRight).toFixed(2), "in");

    return { shapeCount: final.shapes.length, rightmost: maxRight, slideWidth: SLIDE_W };
}

export { main };