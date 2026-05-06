
async function main(slideApi, log) {
    const slideId = "264#4053429393";

    // // 设置背景色
    // await slideApi.set_slide_background(slideId, { type: "color", color: "#1E2761" });

    // // 装饰性半透明几何形状 - 右上角
    // await slideApi.add_shape(slideId, {
    //     type: "rectangle",
    //     left: 7.5, top: -0.5, width: 3.5, height: 3.5,
    //     style: { fillColor: "#CADCFC", fillType: "solid", opacity: 0.15, rotation: 15 }
    // });

    // // 装饰性半透明几何形状 - 左下角
    // await slideApi.add_shape(slideId, {
    //     type: "ellipse",
    //     left: -0.8, top: 3.8, width: 2.5, height: 2.5,
    //     style: { fillColor: "#CADCFC", fillType: "solid", opacity: 0.10 }
    // });

    // // 装饰性小圆点 - 模拟量子粒子
    // const dotPositions = [
    //     [1.2, 1.0], [2.8, 0.8], [4.5, 1.2], [6.0, 0.7], [7.8, 1.5],
    //     [0.9, 2.5], [3.5, 2.8], [5.5, 2.3], [8.0, 2.8],
    //     [1.5, 4.0], [3.0, 4.5], [6.5, 4.2], [8.5, 4.0]
    // ];
    // for (const pos of dotPositions) {
    //     await slideApi.add_shape(slideId, {
    //         type: "ellipse",
    //         left: pos[0], top: pos[1], width: 0.08, height: 0.08,
    //         style: { fillColor: "#CADCFC", fillType: "solid", opacity: 0.4 }
    //     });
    // }

    // // 底部装饰条
    // await slideApi.add_shape(slideId, {
    //     type: "rectangle",
    //     left: 0, top: 5.0, width: 10, height: 0.625,
    //     style: { fillColor: "#CADCFC", fillType: "solid", opacity: 0.2 }
    // });

    // // 主标题
    // await slideApi.add_shape(slideId, {
    //     type: "textbox",
    //     left: 0.8, top: 1.2, width: 8.4, height: 1.2,
    //     text: "量子力学导论",
    //     style: { font: { size: 48, bold: true, color: "#FFFFFF", name: "Arial Black" }, align: "left" }
    // });

    // // 副标题
    // await slideApi.add_shape(slideId, {
    //     type: "textbox",
    //     left: 0.8, top: 2.5, width: 8.4, height: 0.6,
    //     text: "揭开微观世界的神秘面纱",
    //     style: { font: { size: 22, color: "#CADCFC", name: "Arial" }, align: "left" }
    // });

    // // 分隔线
    // await slideApi.add_shape(slideId, {
    //     type: "rectangle",
    //     left: 0.8, top: 3.3, width: 1.2, height: 0.04,
    //     style: { fillColor: "#FFFFFF", fillType: "solid", opacity: 0.6 }
    // });

    // // ===== 图标转PNG辅助函数 =====
    // async function iconToPng(svg, color = "000000", size = 256) {
    //     return new Promise((resolve, reject) => {
    //         const styledSvg = svg
    //             .replace(/currentColor/g, `#${color}`)
    //             .replace(/width="\d+"/, `width="${size}"`)
    //             .replace(/height="\d+"/, `height="${size}"`);
    //         const blob = new Blob([styledSvg], { type: 'image/svg+xml' });
    //         const url = URL.createObjectURL(blob);
    //         const img = new Image();
    //         img.crossOrigin = "anonymous";
    //         img.onload = () => {
    //             const canvas = document.createElement('canvas');
    //             canvas.width = size; canvas.height = size;
    //             const ctx = canvas.getContext('2d');
    //             ctx.drawImage(img, 0, 0, size, size);
    //             const dataUrl = canvas.toDataURL('image/png');
    //             URL.revokeObjectURL(url);
    //             resolve(dataUrl);
    //         };
    //         img.onerror = () => reject(new Error("Failed to render icon"));
    //         img.src = url;
    //     });
    // }

    // // 生成三个图标
    // const icon1 = await iconToPng(lucide.Waves, "CADCFC");
    // const icon2 = await iconToPng(lucide.Crosshair, "CADCFC");
    // const icon3 = await iconToPng(lucide.GitBranch, "CADCFC");

    // // 三个概念卡片
    // const concepts = [
    //     { title: "波粒二象性", desc: "微观粒子同时具有\n波动性和粒子性", icon: icon1 },
    //     { title: "不确定性原理", desc: "无法同时精确测量\n位置与动量", icon: icon2 },
    //     { title: "量子纠缠", desc: "粒子之间超越距离\n的瞬时关联", icon: icon3 }
    // ];

    // const cardColors = ["#065A82", "#1C7293", "#028090"];
    // const startX = 0.8;

    // for (let i = 0; i < concepts.length; i++) {
    //     const c = concepts[i];
    //     const cx = startX + i * 3.0;
    //     const cy = 3.7;

    //     // 卡片背景
    //     await slideApi.add_shape(slideId, {
    //         type: "roundRectangle",
    //         left: cx, top: cy, width: 2.6, height: 1.6,
    //         text: "",
    //         style: {
    //             fillColor: cardColors[i], fillType: "solid", opacity: 0.6,
    //             borderColor: "#CADCFC", borderWidth: 0.5
    //         }
    //     });

    //     // 图标
    //     await slideApi.insert_image(slideId, {
    //         base64: c.icon,
    //         left: cx + 0.15, top: cy + 0.12, width: 0.32, height: 0.32
    //     });

    //     // 卡片标题
    //     await slideApi.add_shape(slideId, {
    //         type: "textbox",
    //         left: cx + 0.55, top: cy + 0.1, width: 1.9, height: 0.4,
    //         text: c.title,
    //         style: { font: { size: 14, bold: true, color: "#FFFFFF", name: "Arial" }, align: "left" }
    //     });

    //     // 卡片描述
    //     await slideApi.add_shape(slideId, {
    //         type: "textbox",
    //         left: cx + 0.15, top: cy + 0.55, width: 2.3, height: 0.9,
    //         text: c.desc,
    //         style: { font: { size: 11, color: "#CADCFC", name: "Arial" }, align: "left" }
    //     });
    // }

    // // //底部脚注
    // await slideApi.add_shape(slideId, {
    //     type: "textbox",
    //     left: 0.8, top: 5.1, width: 4, height: 0.4,
    //     text: "测试页面 · 量子力学主题",
    //     style: { font: { size: 10, color: "#CADCFC", name: "Arial", italic: true }, align: "left", opacity: 0.5 }
    // });
    // // await slideApi.add_shape(slideId, {
    // //     type: "rectangle",
    // //     left: 0.8, top: 5.1, width: 4, height: 0.4,
    // //     text: "测试页面 · 量子力学主题",
    // //     style: { font: { size: 10, color: "#CADCFC", name: "Arial", italic: true }, align: "left", opacity: 0.5 }
    // // });
    // await slideApi.add_shape(slideId, {
    //     type: "roundRectangle",
    //     left: 0.8, top: 5.1, width: 4, height: 0.4,
    //     text: "测试页面 · 量子力学主题",
    //     style: { font: { size: 10, color: "#CADCFC", name: "Arial", italic: true }, align: "left", opacity: 0.5 }
    // });

    // await slideApi.add_shape(slideId, {
    //     type: "ellipse",
    //     left: 0.8, top: 5.1, width: 4, height: 0.4,
    //     text: "测试页面 · 量子力学主题",
    //     style: { font: { size: 10, color: "#CADCFC", name: "Arial", italic: true }, align: "left", opacity: 0.5 }
    // });

    // await slideApi.add_shape(slideId, {
    //     type: "line",
    //     left: 0.8, top: 5.1, width: 4, height: 0.4,
    //     text: "1",
    //     style: { font: { size: 10, color: "#CADCFC", name: "Arial", italic: true }, align: "left", opacity: 0.5 }
    // });

    // // Add a horizontal line
    // await slideApi.add_shape(slideId, {
    //     type: "line",
    //     left: 1, top: 3, width: 2, height: 0,
    //     style: { borderColor: "#000000", borderWidth: 2, opacity: 0.5 }
    // });

    // // Add a vertical line
    // await slideApi.add_shape(slideId, {
    //     type: "line",
    //     left: 3.5, top: 1, width: 0, height: 2,
    //     style: { borderColor: "#000000", borderWidth: 2, opacity: 0.5 }
    // });

    const result = await slideApi.get_slide_detail(slideId);
    log(JSON.stringify(result, null, 2));
}

export { main };