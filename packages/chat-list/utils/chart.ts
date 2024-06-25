
export function renderEChart(config: any) {
    // 判断渲染节点是否存在，如果不存在则创建
    let chartContainer = document.getElementById('chart-container');
    if (!chartContainer) {
        chartContainer = document.createElement('div');
        chartContainer.id = 'chart-container';
        chartContainer.style.position == 'fixed';
        chartContainer.style.left = ' -2000px';
        chartContainer.style.width = config.width || '600px';
        chartContainer.style.height = config.height || '400px';

        document.body.appendChild(chartContainer);
    }

    // 使用 ECharts 渲染图表
    const chart = window.echarts.init(chartContainer);

    // 设置图表配置信息
    const option = {
        animation: false,  // 禁用动画
        backgroundColor: '#FFF',
        ...config,
    };

    chart.setOption(option);

    // 图表渲染完成后获取图表数据，这里使用 base64 编码
    const base64Data = chart.getDataURL({
        pixelRatio: window.devicePixelRatio || 1,  // 设置像素比例，可根据需求调整
    });

    // 销毁图表
    chart.dispose();

    // 销毁渲染节点
    if (chartContainer.parentNode) {
        chartContainer.parentNode.removeChild(chartContainer);
    }

    // 返回图表 base64 数据
    return base64Data;
}
