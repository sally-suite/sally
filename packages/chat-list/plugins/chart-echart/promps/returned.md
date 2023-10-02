Here is the function "createEchartOption" that generates the option for creating a bar chart about order count:

```javascript
function createEchartOption(data) {
  // Parse the data from the JSON string
  const parsedData = JSON.parse(data);

  // Extract the cities and order counts from the parsed data
  const cities = parsedData.map((item) => item["城市"]);
  const orderCounts = parsedData.map((item) => item["订单数量"]);

  // Create the option object for the bar chart
  const option = {
    title: {
      text: "Order Count by City",
    },
    tooltip: {},
    xAxis: {
      data: cities,
    },
    yAxis: {},
    series: [
      {
        name: "Order Count",
        type: "bar",
        data: orderCounts,
      },
    ],
  };

  return option;
}
```

You can use this function to generate the option for creating a bar chart about order count. Just pass the dataset in JSON format as the argument to the function.