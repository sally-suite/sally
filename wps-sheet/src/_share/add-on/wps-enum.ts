// WPS 图表类型枚举值定义
// 替代 wpsApp.Enum 的功能

// 创建一个全局的 Enum 对象
const WpsEnum = {
    // 图表类型枚举 (XlChartType)
    xl3DArea: -4098,           // 三维面积图
    xl3DAreaStacked: 78,       // 三维堆积面积图
    xl3DAreaStacked100: 79,    // 百分比堆积面积图
    xl3DBarClustered: 60,      // 三维簇状条形图
    xl3DBarStacked: 61,        // 三维堆积条形图
    xl3DBarStacked100: 62,     // 三维百分比堆积条形图
    xl3DColumn: -4100,         // 三维柱形图
    xl3DColumnClustered: 54,   // 三维簇状柱形图
    xl3DColumnStacked: 55,     // 三维堆积柱形图
    xl3DColumnStacked100: 56,  // 三维百分比堆积柱形图
    xl3DLine: -4101,           // 三维折线图
    xl3DPie: -4102,            // 三维饼图
    xl3DPieExploded: 70,       // 分离型三维饼图
    xlArea: 1,                 // 面积图
    xlAreaStacked: 76,         // 堆积面积图
    xlAreaStacked100: 77,      // 百分比堆积面积图
    xlBarClustered: 57,        // 簇状条形图
    xlBarOfPie: 71,            // 复合条饼图
    xlBarStacked: 58,          // 堆积条形图
    xlBarStacked100: 59,       // 百分比堆积条形图
    xlBubble: 15,              // 气泡图
    xlBubble3DEffect: 87,      // 三维气泡图
    xlColumnClustered: 51,     // 簇状柱形图
    xlColumnStacked: 52,       // 堆积柱形图
    xlColumnStacked100: 53,    // 百分比堆积柱形图
    xlConeBarClustered: 102,   // 簇状条形圆锥图
    xlConeBarStacked: 103,     // 堆积条形圆锥图
    xlConeBarStacked100: 104,  // 百分比堆积条形圆锥图
    xlConeCol: 105,            // 三维柱形圆锥图
    xlConeColClustered: 99,    // 簇状柱形圆锥图
    xlConeColStacked: 100,     // 堆积柱形圆锥图
    xlConeColStacked100: 101,  // 百分比堆积柱形圆锥图
    xlCylinderBarClustered: 95, // 簇状条形圆柱图
    xlCylinderBarStacked: 96,   // 堆积条形圆柱图
    xlCylinderBarStacked100: 97, // 百分比堆积条形圆柱图
    xlCylinderCol: 98,          // 三维柱形圆柱图
    xlCylinderColClustered: 92, // 簇状柱形圆锥图
    xlCylinderColStacked: 93,   // 堆积柱形圆锥图
    xlCylinderColStacked100: 94, // 百分比堆积柱形圆柱图
    xlDoughnut: -4120,          // 圆环图
    xlDoughnutExploded: 80,     // 分离型圆环图
    xlLine: 4,                  // 折线图
    xlLineMarkers: 65,          // 数据点折线图
    xlLineMarkersStacked: 66,   // 堆积数据点折线图
    xlLineMarkersStacked100: 67, // 百分比堆积数据点折线图
    xlLineStacked: 63,          // 堆积折线图
    xlLineStacked100: 64,       // 百分比堆积折线图
    xlPie: 5,                   // 饼图
    xlPieExploded: 69,          // 分离型饼图
    xlPieOfPie: 68,             // 复合饼图
    xlPyramidBarClustered: 109, // 簇状条形棱锥图
    xlPyramidBarStacked: 110,   // 堆积条形棱锥图
    xlPyramidBarStacked100: 111, // 百分比堆积条形棱锥图
    xlPyramidCol: 112,          // 三维柱形棱锥图
    xlPyramidColClustered: 106, // 簇状柱形棱锥图
    xlPyramidColStacked: 107,   // 堆积柱形棱锥图
    xlPyramidColStacked100: 108, // 百分比堆积柱形棱锥图
    xlRadar: -4151,             // 雷达图
    xlRadarFilled: 82,          // 填充雷达图
    xlRadarMarkers: 81,         // 数据点雷达图
    xlStockHLC: 88,             // 盘高-盘低-收盘图
    xlStockOHLC: 89,            // 开盘-盘高-盘低-收盘图
    xlStockVHLC: 90,            // 成交量-盘高-盘低-收盘图
    xlStockVOHLC: 91,           // 成交量-开盘-盘高-盘低-收盘图
    xlSurface: 83,              // 三维曲面图
    xlSurfaceTopView: 85,       // 曲面图（俯视图）
    xlSurfaceTopViewWireframe: 86, // 曲面图（俯视线框图）
    xlSurfaceWireframe: 84,     // 三维曲面图（线框）
    xlXYScatter: -4169,         // 散点图
    xlXYScatterLines: 74,       // 折线散点图
    xlXYScatterLinesNoMarkers: 75, // 无数据点折线散点图
    xlXYScatterSmooth: 72,      // 平滑线散点图
    xlXYScatterSmoothNoMarkers: 73, // 无数据点平滑线散点图
    
    // 透视表字段方向枚举 (XlPivotFieldOrientation)
    xlHidden: 0,                // 隐藏
    xlRowField: 1,              // 行字段
    xlColumnField: 2,           // 列字段
    xlPageField: 3,             // 页字段（筛选器）
    xlDataField: 4,             // 数据字段
    
    // 数据透视表函数枚举 (XlConsolidationFunction)
    xlSum: -4157,               // 求和
    xlCount: -4112,             // 计数
    xlAverage: -4106,           // 平均值
    xlMin: -4139,               // 最小值
    xlMax: -4136,               // 最大值
    xlProduct: -4149,           // 乘积
    xlCountNums: -4113,         // 数值计数
    xlStDev: -4155,             // 标准差
    xlStDevP: -4156,            // 总体标准差
    xlVar: -4166,               // 方差
    xlVarP: -4167,              // 总体方差
    
    // 轴类型枚举 (XlAxisType)
    xlCategory: 1,              // 分类轴（X轴）
    xlValue: 2,                 // 值轴（Y轴）
    xlSeriesAxis: 3             // 系列轴
  };
  
  // 导出枚举对象
  export default WpsEnum;