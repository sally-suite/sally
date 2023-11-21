# Introduce Sheet Chat

The Sheet Chat Add-on is an AI copilot that helps users to simplify the operation of Sheet, improve their work efficiency and gain deeper insight into the data.

The plugin mainly provides basic functions such as assisting in creating tables, formatting tables, creating charts, translating, etc. At the same time, with the help of ChatGPT, it can realize the dialogue with Sheet and help you analyze the data with the help of ChatGPT to get a deep insight into the data, so as to let the data create more value.

At the same time, you can also realize and connect to external systems, such as Jira, TestRail and other systems, to realize the automation of personal workflow.

## Create Sheet

You can type `@` and send `@create` command to enable this feature. Enter the name of the sheet you want to create, and the assistant will suggest the columns of the sheet according to the prompts to help you create the sheet quickly.

The system will build in some of the forms for you to choose, in the quick reply you can select the form you need, you can get the prompts to create the form, and at the same time, select the style of the form.

## Edit Sheet

You can type `@` and send `@edit` command to enable this feature. Enter your requirements about how to edit current Sheet data, we will upload all Sheet data or part Sheet data to GPT, then GPT will help you to edit data or generate the function that can handle data on local.

## Write Function

You can type `@` and send `@function` command to enable this feature. Enter your requirements about Function, then GPT will recommend the function expression , then add it to cell.

## Create Chart

You can type `@` and send `@chart` command to enable this function, input the chart you want to create, such as line chart, bar chart, pie chart, you can select chart from quick replies, then create it.

If you enable GPT3.5, you can enter your requirements about chart, then we will upload Sheet data to GPT, and GPT will help you create chart , then add it to current Sheet.

## Translate Sheet

You can type `@` and send `@translate` command to enable this feature, you can translate all Sheet, or translate selected range.

We supply two translate engin: Google and GPT3.5, if use GPT3.5, we will upload your sheet to GPT3.5, and translate it for you, you can chose the engine you like.

## Calculator
You can type `@` and send `@calculator` command to enable this feature, the calculator can help you perform data calculations based on the current Sheet data, you do not need to write functions.


## Filter Sheet

You can type `@` and send `@filter` command to enable this feature, you can filter all Sheet, or filter selected range, you just input your filter requirements, then we will filter the data for you, and hightlight the filtered data.

## Chat with Sheet

You can choose to enable this feature by typing `@` and send `@chatsheet` command. According to the prompts, you'd better make some introductions to the application scenarios of the sheet first, so that ChatGPT can understand the sheet better, then well will upload all Sheet data or part Sheet data to Open AI or Azure Open AI, then you can ask any questions to the sheet.

You can ask questions like the following:

1. what are 3 insights from this dataset?
2. When was the highest revenue increase? How high was it?
3. Can you summarize this dataset?
4. What trends do you see in this data?

## Leader

You can type `@` and send `@leader` command to enable this feature, you can inpu your requirements, then leader will make a task plan for you, then  coordinate ohter agents to complete tasks, here the leader just make plan but does not know the sheet data ,so if you want to do some tasks about the current sheet, you should tell leader the sheet data structure and background, then leader will make a plan for you.

## Data Analyst

You can type `@` and send `@analyst` command to enable this feature, the analyst can help you make data analysis, here the analyst can know the sheet data structure and you need to tell him the background, then the analyst will make a analysis plan for you, then he will coordinate other agents to complete tasks, in final, the analyst will send you an analysis report.

## Summary

Sheet Chat is an AI plugin designed to streamline spreadsheet tasks, enhance productivity, and provide data insights. It offers features like creating tables, formatting, chart creation, and translations. ChatGPT aids in data analysis and external system integration, enabling workflow automation.

Here is all fetrues of Sheet Chat:

- `@create` and select columns based on prompts.
- `@edit` allows data editing with GPT's assistance.
- `@function` helps generate function expressions.
- `@chart` creates various chart types.
- `@translate` supports sheet-wide or selected range translation with Google or GPT3.5 engines.
- `@filter` enables dialogues with Sheet for data insights.
- `@chatsheet` enables dialogues with Sheet for data insights.
- `@chatsheet` enables dialogues with Sheet for data insights.
- `@chatsheet` enables dialogues with Sheet for data insights.
