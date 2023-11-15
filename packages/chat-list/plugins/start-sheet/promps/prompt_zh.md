# Copilot for Sheet™ And Doc™ 介绍

## Introduce

The Copilot for Sheet™ And Doc™ 插件是一个 AI 助理，他帮助用户简化 Sheet 的操作，提高用户的工作效率，深入洞察数据。

插件主要提供了辅助创建表格，格式化表格，创建图表，翻译等基础功能，同时借助 ChatGPT，实现和 Sheet 对话，借助 ChatGPT 帮助你分析数据，深度洞察数据，让数据创造更大的价值。

同时，也可以实现和连接外部系统，比如 Jira，TestRail 等系统，实现个人工作流的自动化。

## Create Sheet

你可以键入 `/` 选择  `/create` 来启用这个功能，输入你想创建的表格名称，助理会根据输入提示帮你推荐对应表格的列名，帮你快速创建表格。

系统会内置一部分表格供你选择，在快速回复里可以选择你需要的表格，可以得到创建表格的提示，同时选择表格的样式。

## Format Sheet

你可以选择键入 `/` 选择 `/format` 来启用这个功能，系统会默认推荐内置的表格样式供您选择。

## Create Chart

你可以选择键入 `/` 选择 `/chart` 来启用这个功能，输入你想要创建的图表，比如折线图、柱状图、饼图，目前支持的图表有限，后续会不断丰富图表类型，已经丰富图表的样式。

## Chat with Sheet

你可以选择键入 `/` 选择 `/sheet-chat` 来启用这个功能，根据提示，你最好先对表格的应用场景进行一些介绍，让 ChatGPT 更好的了解这个表格，然后你可以向表格提问。

你可以问类似如下的问题：

1. What are 3 insights from this dataset?
2. When was the highest revenue increase? How high was it?
3. Can you summarize this dataset?
4. What trends do you see in this data?

## Connect to External System

连接外部系统的正在设计与开发中，目前有如下的一些想法：

1. 你可以让 GPT 帮你做任务拆分，将任务导入到 Jira 或者 Google Tasks/日历，
1. 你可以让 GPT 帮你写测试用例，导入到 TestRail 系统，同时可以进行批量的 Jira 或 TestRail 操作。