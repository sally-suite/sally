const text = `
some text

Table Name: 
Project Plan

Columns: 
Name, Description, Start Date, End Date, Status

Options: 
Status: Planning, In Progress, Completed
Name: Eric, Pony

sometext
`;

const text2 = `
Table Name:
Project Plan

Columns:
- Project Name
- Start Date
- End Date
- Budget
- Manager

Options:
- None`;

const text3 = `Here is the list of columns for the table "Project Plan":

\`\`\`
{
  "TableName":"Project Plan",
  "columns": ["Task Name", "Assigned To", "Start Date", "End Date", "Status"],
  "options": {
    "Status":["To Do","In Progress","Done"],
    "Assigned To":["John","Sarah","Michael"]
  }
}
\`\`\`
`;

function extractTableInfo(inputText) {
  const tableInfo = {
    tableName: '',
    columns: [],
    options: {},
  };

  // Extract table name
  const tableNameMatch = inputText.match(/Table Name:\s*([\w\s,]+)\n/);
  if (tableNameMatch) {
    tableInfo.tableName = tableNameMatch[1];
  }

  // Extract columns
  const columnsMatch = inputText.match(/Columns:\s*([\w\s,]+)\n/);
  if (columnsMatch) {
    tableInfo.columns = columnsMatch[1]
      .split(',')
      .map((column) => column.trim());
  }

  // Extract options
  const optionsMatch = inputText.match(/Options:\s*([\s\S]+)\n/);
  if (optionsMatch) {
    const optionsText = optionsMatch[1];
    const optionsLines = optionsText.split('\n').map((line) => line.trim());

    for (const line of optionsLines) {
      const optionMatch = line.match(/(\w+):\s*([\w\s,]+)\s*/);
      if (optionMatch) {
        const optionName = optionMatch[1];
        const optionValues = optionMatch[2]
          .split(',')
          .map((value) => value.trim());
        tableInfo.options[optionName] = optionValues;
      }
    }
  }

  return tableInfo;
}

function transformToFieldFormat(columns = [], options) {
  const fields = [];

  for (const columnName of columns) {
    const field = {
      name: columnName,
      type: 'string', // Assuming all columns are of string type by default
      options: [],
    };

    if (options[columnName]) {
      field.options = options[columnName];
    }

    fields.push(field);
  }

  return fields;
}
// const extractedInfo = extractTableInfo(text2);
// console.log(JSON.stringify(extractedInfo, null, 2));

// {
//   TableName:'Task List',
//   columns: ['Name', 'Person in Charge', 'Start Time', 'End Time', 'Status'],
//   options: {
//     Status:['To Do','In Progress','Done'],
//     Name:['Eric','Pony']
//   }
// }

const inputText1 = `{
  "TableName": "Task List",
  "columns": ["Name", "Person in Charge", "Start Time", "End Time", "Status"],
  "options": {
    "Status": ["To Do", "In Progress", "Done"],
    "Name": ["Eric", "Pony"]
  }
}`;
const inputText2 = `
Great! Here's the JSON format for the "Project Plan" table along with its columns and options:


\`\`\`
{
  "TableName": "Project Plan",
  "columns": ["Task Name", "Assigned To", "Start Date", "Due Date", "Priority"],
  "options": {
    "Priority": ["High", "Medium", "Low"],
    "Assigned To": ["John", "Sarah", "Michael"]
  }
}
\`\`\`

Feel free to replace the column names and options with your specific requirements. Let me know if you need any further assistance!
`;

function parse(inputText) {
  try {
    const result = JSON.parse(inputText);
    return result;
  } catch (err) {
    // Regular expression to extract JSON data
    const regex = /```.*\n([\s\S]+?)```/;
    const match = regex.exec(inputText);

    if (match && match[1]) {
      const jsonData = match[1];
      try {
        const jsonObject = JSON.parse(jsonData);
        return jsonObject;
      } catch (error) {
        console.error('Error parsing JSON:', error);
      }
    }
  }
  return;
}

// console.log('==');
// const result1 = parse(inputText1);
// console.log('first');
// console.log('result1', result1);
// console.log('====');
// const result2 = parse(inputText2);
// console.log('result2', result2);

function extractJSONFromText(text) {
  // Regular expression to find JSON-like structures
  const regex = /{[\s\S]*?}/g;
  const matches = text.match(regex);
  console.log(matches);
  if (matches) {
    const jsonObjects = [];
    for (const match of matches) {
      try {
        const jsonObject = JSON.parse(match);
        jsonObjects.push(jsonObject);
      } catch (error) {
        console.error('Error parsing JSON:', error);
      }
    }
    return jsonObjects;
  } else {
    console.log('No JSON data found.');
    return [];
  }
}

const extractTableInfoFromMd = (inputText) => {
  try {
    const result = JSON.parse(inputText);
    return result;
  } catch (err) {
    // Regular expression to extract JSON data
    const regex = /```.*\n([\s\S]+?)```/;
    const match = regex.exec(inputText);

    if (match && match[1]) {
      const jsonData = match[1];
      try {
        const jsonObject = JSON.parse(jsonData);
        return jsonObject;
      } catch (error) {
        console.error('Error parsing JSON:', error);
      }
    }
  }
  return;
};

const result2 = extractTableInfoFromMd(text3);
console.log('result2', result2);
const result3 = extractTableInfoFromMd(inputText2);
console.log('result3', result3);
