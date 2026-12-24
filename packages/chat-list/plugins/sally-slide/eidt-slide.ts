
async function slide1(slideApi, log) {
    const { slides } = await slideApi.get_slides_overview();
    const slideId = slides[0].slideId;

    // 清空默认幻灯片
    await slideApi.clear_slide(slideId);

    // 设置深色背景
    await slideApi.set_slide_background(slideId, {
        type: "color",
        color: "1E2761"
    });

    // 添加一个装饰性矩形条（左侧竖条）
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0, top: 0, width: 0.15, height: 7.5,
        style: { fillColor: "F96167", borderWidth: 0 }
    });

    // 底部装饰条
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0, top: 6.8, width: 13.33, height: 0.7,
        style: { fillColor: "F96167", borderWidth: 0 }
    });

    // 主标题
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 1.2, top: 2.0, width: 11, height: 1.5,
        text: "余弦相似度",
        style: {
            font: { name: "Arial Black", size: 54, color: "FFFFFF", bold: true },
            align: "left"
        }
    });

    // 副标题
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 1.2, top: 3.6, width: 11, height: 0.8,
        text: "Cosine Similarity — 向量相似度度量方法",
        style: {
            font: { name: "Arial", size: 22, color: "CADCFC" },
            align: "left"
        }
    });

    // 分隔线
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 1.2, top: 4.6, width: 3, height: 0.04,
        style: { fillColor: "F96167", borderWidth: 0 }
    });

    // 底部信息
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 1.2, top: 6.95, width: 8, height: 0.5,
        text: "数据科学 · 机器学习 · 文本分析",
        style: {
            font: { name: "Arial", size: 14, color: "FFFFFF" },
            align: "left"
        }
    });


}

async function slide2(slideApi, log) {
    const { slides } = await slideApi.get_slides_overview();

    // 在第1页之后添加新幻灯片
    const newSlide = await slideApi.add_slide({
        afterSlideId: slides[0].slideId,
        layoutName: "BLANK"
    });

    const slideId = newSlide.slideId;

    // 设置浅色背景
    await slideApi.set_slide_background(slideId, {
        type: "color",
        color: "F5F5F5"
    });

    // 顶部装饰条
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0, top: 0, width: 13.33, height: 0.08,
        style: { fillColor: "F96167", borderWidth: 0 }
    });

    // 左侧装饰竖条
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0, top: 0, width: 0.08, height: 7.5,
        style: { fillColor: "1E2761", borderWidth: 0 }
    });

    // 页码
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 12.3, top: 6.9, width: 0.8, height: 0.4,
        text: "2 / 3",
        style: {
            font: { name: "Arial", size: 12, color: "999999" },
            align: "right"
        }
    });

    // 页面标题
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 0.8, top: 0.5, width: 11, height: 0.7,
        text: "什么是余弦相似度？",
        style: {
            font: { name: "Arial Black", size: 32, color: "1E2761", bold: true },
            align: "left"
        }
    });

    // 标题下分隔线
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0.8, top: 1.2, width: 2, height: 0.04,
        style: { fillColor: "F96167", borderWidth: 0 }
    });

    // 左侧定义卡片背景
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0.8, top: 1.6, width: 5.8, height: 2.5,
        style: { fillColor: "FFFFFF", borderWidth: 0, shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.1 } }
    });

    // 定义标题
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 1.2, top: 1.75, width: 5, height: 0.5,
        text: "📖 定义",
        style: {
            font: { name: "Arial", size: 18, color: "1E2761", bold: true },
            align: "left"
        }
    });

    // 定义内容
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 1.2, top: 2.3, width: 5.2, height: 1.6,
        text: "余弦相似度通过测量两个向量之间夹角的余弦值来评估它们的相似程度。\n\n取值范围：[-1, 1]\n  •  1 → 方向完全相同\n  •  0 → 正交（不相关）\n  • -1 → 方向完全相反",
        style: {
            font: { name: "Arial", size: 14, color: "333333" },
            align: "left"
        }
    });

    // 右侧公式卡片
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 7, top: 1.6, width: 5.5, height: 2.5,
        style: { fillColor: "1E2761", borderWidth: 0, shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.1 } }
    });

    // 公式标题
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 7.4, top: 1.75, width: 4.8, height: 0.5,
        text: "数学公式",
        style: {
            font: { name: "Arial", size: 18, color: "CADCFC", bold: true },
            align: "left"
        }
    });

    // 公式内容
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 7.4, top: 2.3, width: 4.8, height: 1.6,
        text: "cos(θ) = (A · B) / (||A|| × ||B||)\n\n其中：\n  A · B = Σ(Ai × Bi)\n  ||A|| = √Σ(Ai²)",
        style: {
            font: { name: "Arial", size: 15, color: "FFFFFF" },
            align: "left"
        }
    });

    // 底部应用场景卡片
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0.8, top: 4.4, width: 11.7, height: 2.2,
        style: { fillColor: "FFFFFF", borderWidth: 0, shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.1 } }
    });

    // 应用场景标题
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 1.2, top: 4.55, width: 5, height: 0.5,
        text: "🔥 常见应用场景",
        style: {
            font: { name: "Arial", size: 18, color: "1E2761", bold: true },
            align: "left"
        }
    });

    // 场景列表
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 1.2, top: 5.1, width: 11, height: 1.3,
        text: "🔹 文本分析 — 衡量文档或句子的语义相似度（TF-IDF / Word2Vec）\n🔹 推荐系统 — 基于用户行为向量的相似度匹配\n🔹 图像检索 — 比较图像特征向量的相似性\n🔹 聚类分析 — 作为距离度量用于 K-Means / DBSCAN 等算法",
        style: {
            font: { name: "Arial", size: 14, color: "444444" },
            align: "left"
        }
    });

}

async function slide3(slideApi, log) {
    const { slides } = await slideApi.get_slides_overview();

    // 在第2页之后添加新幻灯片
    const newSlide = await slideApi.add_slide({
        afterSlideId: slides[1].slideId,
        layoutName: "BLANK"
    });

    const slideId = newSlide.slideId;

    // 设置浅色背景
    await slideApi.set_slide_background(slideId, {
        type: "color",
        color: "F5F5F5"
    });

    // 顶部装饰条
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0, top: 0, width: 13.33, height: 0.08,
        style: { fillColor: "F96167", borderWidth: 0 }
    });

    // 左侧装饰竖条
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0, top: 0, width: 0.08, height: 7.5,
        style: { fillColor: "1E2761", borderWidth: 0 }
    });

    // 页码
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 12.3, top: 6.9, width: 0.8, height: 0.4,
        text: "3 / 3",
        style: {
            font: { name: "Arial", size: 12, color: "999999" },
            align: "right"
        }
    });

    // 页面标题
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 0.8, top: 0.5, width: 11, height: 0.7,
        text: "计算示例 & 特点总结",
        style: {
            font: { name: "Arial Black", size: 32, color: "1E2761", bold: true },
            align: "left"
        }
    });

    // 标题下分隔线
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0.8, top: 1.2, width: 2, height: 0.04,
        style: { fillColor: "F96167", borderWidth: 0 }
    });

    // ===== 左列：计算示例 =====
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0.8, top: 1.6, width: 5.8, height: 3.8,
        style: { fillColor: "FFFFFF", borderWidth: 0, shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.1 } }
    });

    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 1.2, top: 1.75, width: 5, height: 0.5,
        text: "📐 计算示例",
        style: {
            font: { name: "Arial", size: 18, color: "1E2761", bold: true },
            align: "left"
        }
    });

    // 示例内容
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 1.2, top: 2.3, width: 5.2, height: 2.8,
        text: "向量 A = (1, 2, 3)\n向量 B = (4, 5, 6)\n\nStep 1: 点积\n  A · B = 1×4 + 2×5 + 3×6 = 32\n\nStep 2: 计算模长\n  ||A|| = √(1² + 2² + 3²) = √14 ≈ 3.74\n  ||B|| = √(4² + 5² + 6²) = √77 ≈ 8.77\n\nStep 3: 计算余弦值\n  cos(θ) = 32 / (3.74 × 8.77) ≈ 0.975\n\n结论：两个向量高度相似！",
        style: {
            font: { name: "Arial", size: 13, color: "333333" },
            align: "left"
        }
    });

    // ===== 右列：特点总结 =====
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 7, top: 1.6, width: 5.5, height: 3.8,
        style: { fillColor: "FFFFFF", borderWidth: 0, shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.1 } }
    });

    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 7.4, top: 1.75, width: 5, height: 0.5,
        text: "⚖️ 特点总结",
        style: {
            font: { name: "Arial", size: 18, color: "1E2761", bold: true },
            align: "left"
        }
    });

    // 优点
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 7.4, top: 2.3, width: 4.8, height: 1.4,
        text: "✅ 优点\n• 关注方向而非大小，不受向量长度影响\n• 适合高维稀疏向量（如文本数据）\n• 结果直观，易于解释",
        style: {
            font: { name: "Arial", size: 13, color: "2C5F2D" },
            align: "left"
        }
    });

    // 缺点
    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 7.4, top: 3.7, width: 4.8, height: 1.5,
        text: "❌ 局限性\n• 忽略向量的大小/幅值信息\n• 对零向量无法定义\n• 不满足三角不等式（非严格距离度量）",
        style: {
            font: { name: "Arial", size: 13, color: "990011" },
            align: "left"
        }
    });

    // ===== 底部：与欧氏距离对比 =====
    await slideApi.add_shape(slideId, {
        type: "rectangle",
        left: 0.8, top: 5.7, width: 11.7, height: 1.0,
        style: { fillColor: "1E2761", borderWidth: 0, shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.15 } }
    });

    await slideApi.add_shape(slideId, {
        type: "textbox",
        left: 1.2, top: 5.85, width: 11, height: 0.7,
        text: "💡 余弦相似度 vs 欧氏距离：余弦相似度关注方向一致性，欧氏距离关注空间绝对距离。\n    在文本分析中，余弦相似度通常更有效，因为它不受文档长度的影响。",
        style: {
            font: { name: "Arial", size: 14, color: "FFFFFF" },
            align: "left"
        }
    });

}
export const slides = [slide1, slide2, slide3];