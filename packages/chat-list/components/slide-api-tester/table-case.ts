import { FriendlyTableOptions, FriendlyTableUpdateOptions } from "chat-list/types/api/slide";

export const TABLE_CASES = [
    {
        name: "TC-A1: 最简表格",
        method: "add_table",
        args: {
            slideId: "10",
            params: {
                cellStyle: {
                    valign: "bottom",
                    align: "center",
                    fontSize: 20,
                    color: "#DC2626",
                    bold: true,
                    fontName: "宋体",
                    border: "1 solid #CCCCCC",
                    background: "#CCCCCC",
                },
                data: [
                    ["姓名", "部门", "绩效"],
                    ["Alice", "工程", "A"],
                    ["Bob", "产品", "B+"],
                ],
            }
        }
    },
    {
        name: "TC-A2: 指定位置、尺寸、主题",
        method: "add_table",
        args: {
            slideId: "10",
            params: {
                data: [
                    ["季度", "收入(万)", "增长率"],
                    ["Q1", "1200", "+12%"],
                    ["Q2", "1580", "+31%"],
                    ["Q3", "1340", "-15%"],
                ],
                theme: "accent2",
                layout: { left: 0.5, top: 1.5, width: 6, height: 2 },
            }
        }
    },
    {
        name: "TC-A3: 自定义列宽与列对齐",
        method: "add_table",
        args: {
            slideId: "10",
            params: {
                data: [
                    ["编号", "描述", "金额"],
                    ["001", "服务器采购", "¥12,000"],
                    ["002", "软件授权", "¥3,500"],
                    ["003", "运维费用", "¥800"],
                ],
                columns: [
                    { width: 2, align: "center" },
                    { width: 2, align: "left" },
                    { width: 2, align: "right" },
                ],
                layout: { width: 8 },
            }
        }
    },
    {
        name: "TC-A4: 合并单元格",
        method: "add_table",
        args: {
            slideId: "10",
            params: {
                data: [
                    ["2024 年度项目汇总", "", ""],
                    ["模块", "负责人", "状态"],
                    ["前端", "Alice", "完成"],
                    ["后端", "Bob", "进行中"],
                    ["测试", "Carol", "待启动"],
                ],
                hasHeader: false,
                merges: [
                    { row: 0, col: 0, rowSpan: 1, colSpan: 3 },
                ],
                cells: {
                    "0,0": { bold: true, background: "#1E3A5F", color: "#FFFFFF", align: "center", fontSize: 14 },
                    "1,0": { bold: true, background: "#D0E4F7" },
                    "1,1": { bold: true, background: "#D0E4F7" },
                    "1,2": { bold: true, background: "#D0E4F7" },
                    "3,2": { color: "#D97706" },
                    "4,2": { color: "#6B7280" },
                },
            }
        }
    },
    {
        name: "TC-A5: 全局 cellStyle + 局部覆盖",
        method: "add_table",
        args: {
            slideId: "10",
            params: {
                data: [
                    ["指标", "目标值", "实际值", "达成率"],
                    ["销售额", "500万", "620万", "124%"],
                    ["客户数", "200", "185", "92%"],
                    ["NPS", "60", "71", "118%"],
                ],
                theme: "medium",
                cellStyle: { fontSize: 11, valign: "middle", align: "center" },
                cells: {
                    "2,3": { color: "#DC2626", bold: true },
                },
            }
        }
    },
    {
        name: "TC-A6: 无表头 + dark 主题",
        method: "add_table",
        args: {
            slideId: "10",
            params: {
                data: [
                    ["北京", "上海", "广州"],
                    ["12°C", "18°C", "25°C"],
                    ["多云", "晴", "阵雨"],
                ],
                hasHeader: false,
                theme: "dark",
            }
        }
    },
    {
        name: "TC-A7: 边框样式",
        method: "add_table",
        args: {
            slideId: "10",
            params: {
                data: [
                    ["A", "B", "C"],
                    ["1", "2", "3"],
                    ["4", "5", "6"],
                ],
                theme: "noStyle",
                cellStyle: { border: "1 solid #94A3B8" },
                cells: {
                    "0,0": { border: "2 solid #1E40AF", bold: true, background: "#DBEAFE" },
                    "0,1": { border: "2 solid #1E40AF", bold: true, background: "#DBEAFE" },
                    "0,2": { border: "2 solid #1E40AF", bold: true, background: "#DBEAFE" },
                },
            }
        }
    },
    {
        name: "TC-A8: 单行表格",
        method: "add_table",
        args: {
            slideId: "10",
            params: {
                data: [["仅此一行"]],
            }
        }
    },
    {
        name: "TC-A9: 单列表格",
        method: "add_table",
        args: {
            slideId: "10",
            params: {
                data: [["标题"], ["行1"], ["行2"], ["行3"]],
            }
        }
    },
    {
        name: "TC-A10: 含空单元格",
        method: "add_table",
        args: {
            slideId: "10",
            params: {
                data: [
                    ["姓名", "手机", "邮箱"],
                    ["Alice", "", "a@x.com"],
                    ["", "13800", ""],
                ],
            }
        }
    },
    {
        name: "TC-U1: 更新部分单元格文本",
        method: "update_table",
        args: {
            slideId: "10",
            shapeId: "216",
            options: {
                cells: {
                    "1,1": { text: "已完成" },
                    "2,1": { text: "进行中" },
                },
            }
        }
    },
    {
        name: "TC-U2: 整体替换数据",
        method: "update_table",
        args: {
            slideId: "10",
            shapeId: "216",
            options: {
                data: [
                    ["新标题A", "新标题B"],
                    ["新数据1", "新数据2"],
                ],
            }
        }
    },
    {
        name: "TC-U3: 纯样式更新",
        method: "update_table",
        args: {
            slideId: "10",
            shapeId: "216",
            options: {
                cells: {
                    "2,1": { color: "#DC2626", bold: true },
                },
            }
        }
    },
    {
        name: "TC-U4: 全局样式刷新",
        method: "update_table",
        args: {
            slideId: "10",
            shapeId: "216",
            options: {
                cellStyle: { fontSize: 16, align: "center", valign: "middle" },
            }
        }
    },
    {
        name: "TC-U5: 文本+样式同时更新",
        method: "update_table",
        args: {
            slideId: "10",
            shapeId: "216",
            options: {
                data: [
                    ["指标", "值"],
                    ["完成率", "95%"],
                    ["满意度", "4.8"],
                ],
                cells: {
                    "1,1": { color: "#16A34A", bold: true },
                    "2,1": { color: "#16A34A", bold: true },
                },
            }
        }
    },
    {
        name: "TC-U6: 更新位置+尺寸",
        method: "update_table",
        args: {
            slideId: "10",
            shapeId: "216",
            options: {
                layout: { left: 2, top: 3, width: 5, height: 2 },
            }
        }
    },
    {
        name: "TC-U7: 只更新 top",
        method: "update_table",
        args: {
            slideId: "10",
            shapeId: "216",
            options: {
                layout: { top: 4 },
            }
        }
    },
    {
        name: "TC-U8: 含合并区域更新",
        method: "update_table",
        args: {
            slideId: "10",
            shapeId: "216",
            options: {
                cells: {
                    "0,0": { text: "更新后的标题" },
                    "0,1": { text: "应被跳过" },
                    "1,0": { text: "A2" },
                },
            }
        }
    },
    {
        name: "TC-U9: 修改列宽（layout + columns）",
        method: "update_table",
        args: {
            slideId: "10",
            shapeId: "0",
            options: {
                layout: { left: 0.6, top: 1.5, width: 12.13, height: 5.3 },
                columns: [
                    { width: 0.7, align: "center" },
                    { width: 2.0, align: "center" },
                    { width: 9.43, align: "left" },
                ],
            },
        }
    },
    {
        name: "TC-U10: Data 超出范围",
        method: "update_table",
        args: {
            slideId: "10",
            shapeId: "216",
            options: {
                data: [
                    ["A新", "B新", "C新（忽略）"],
                    ["1新", "2新", "3新（忽略）"],
                    ["X（忽略）", "Y（忽略）", ""],
                ],
            }
        }
    }
];