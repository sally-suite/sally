
async function main(slideApi, log) {
    const { slides } = await slideApi.get_slides_overview();
    const slideId = slides[1].slideId; // 第2页

    // 更新表格样式 - 匹配当前页蓝色系风格
    await slideApi.update_table(slideId, "4", {
        cellStyle: {
            fontSize: 12,
            color: "#333333",
            background: "none",
            border: "1px solid #4A90D9",
            padding: 4
        },
        cells: {
            // 表头行
            "0,0": {
                text: "符号",
                bold: true,
                fontSize: 13,
                color: "#FFFFFF",
                background: "none",
                align: "center",
                valign: "middle"
            },
            "0,1": {
                text: "含义",
                bold: true,
                fontSize: 13,
                color: "#FFFFFF",
                // background: "#2B5EA7",
                align: "center",
                valign: "middle"
            },
            // 数据行 - 交替斑马纹
            "1,0": {
                // background: "#E8F0FE",
                color: "#2B5EA7", bold: true, align: "center", valign: "middle"
            },
            "1,1": {
                // background: "#E8F0FE",
                color: "#333333", valign: "middle"
            },
            "2,0": {
                // background: "#FFFFFF",
                color: "#2B5EA7", bold: true, align: "center", valign: "middle"
            },
            "2,1": {
                // background: "#FFFFFF",
                color: "#333333", valign: "middle"
            },
            "3,0": {
                // background: "#E8F0FE",
                color: "#2B5EA7", bold: true, align: "center", valign: "middle"
            },
            "3,1": {
                // background: "#E8F0FE",
                color: "#333333", valign: "middle"
            },
            "4,0": {
                // background: "#FFFFFF",
                color: "#2B5EA7", bold: true, align: "center", valign: "middle"
            },
            "4,1": {
                // background: "#FFFFFF",
                color: "#333333", valign: "middle"
            }
        }
    });

}

export { main };