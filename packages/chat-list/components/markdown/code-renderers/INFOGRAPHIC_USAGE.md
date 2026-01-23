# @antv/infographic 渲染器使用指南

## 概述

这个渲染器允许在 Markdown 中使用 `@antv/infographic` 来创建信息图表。

## 基本用法

在 Markdown 中使用以下语法：

````markdown
```infographic
{
  "title": "销售数据统计",
  "data": {
    "categories": ["一月", "二月", "三月", "四月", "五月", "六月"],
    "values": [120, 200, 150, 80, 70, 110]
  },
  "type": "bar"
}
```
````

````

## 配置选项

### 基本配置

- `title`: 图表标题
- `data`: 图表数据
- `type`: 图表类型（如：bar、line、pie等）
- `theme`: 主题（可选，默认为'light'）

### 示例配置

#### 1. 柱状图示例

```markdown
```infographic
{
  "title": "季度销售额",
  "data": {
    "categories": ["Q1", "Q2", "Q3", "Q4"],
    "values": [100, 150, 130, 180]
  },
  "type": "bar"
}
````

````

#### 2. 折线图示例

```markdown
```infographic
{
  "title": "用户增长趋势",
  "data": {
    "categories": ["1月", "2月", "3月", "4月", "5月", "6月"],
    "values": [1000, 1500, 1800, 2200, 2800, 3200]
  },
  "type": "line"
}
````

````

#### 3. 饼图示例

```markdown
```infographic
{
  "title": "市场份额分布",
  "data": {
    "categories": ["产品A", "产品B", "产品C", "其他"],
    "values": [35, 25, 20, 20]
  },
  "type": "pie"
}
````

```

## 功能特性

### 显示更多模板

渲染结果下方有"显示更多模板"按钮，点击可以查看更多预设模板：

- 数据统计卡片
- 进度仪表盘
- 趋势对比图
- 排名榜单

## 注意事项

1. 确保 `@antv/infographic` 包已正确安装
2. 数据格式需要符合 `@antv/infographic` 的要求
3. 如果没有提供数据或配置，将显示占位符提示

## 技术实现

渲染器会自动：
1. 解析Markdown代码块中的配置
2. 创建容器并初始化 `Infographic` 实例
3. 渲染图表到指定容器
4. 在组件卸载时自动清理资源

## 示例效果

渲染后的效果包括：
- 主图表渲染区域（最小高度300px）
- 配置数据的可视化展示
- "显示更多模板"按钮
- 模板画廊（展开时显示）
```
