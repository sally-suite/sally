import { render } from "chat-list/sheet";
import { func } from 'chat-list/tools/sheet/python/python-interpreter';
import XLSX from 'xlsx'
// import { loadPyodide } from 'pyodide'
render();



// const code = `
// def main(data):
//     import matplotlib.pyplot as plt
//     import numpy as np

//     # Extract Orders data
//     orders = [row[2] for row in data[1:]]
//     cities = [row[0] for row in data[1:]]

//     # Create bar chart
//     fig, ax = plt.subplots()
//     ax.bar(cities, orders)
//     ax.set_xlabel('City')
//     ax.set_ylabel('Orders')
//     ax.set_title('Orders by City')

//     # Save the plot as base64 image
//     from io import BytesIO
//     buffer = BytesIO()
//     plt.savefig(buffer, format='png')
//     buffer.seek(0)

//     import base64
//     image_base64 = base64.b64encode(buffer.getvalue()).decode('utf-8')

//     return image_base64

// `
// const result = await runPython(code, [
//     [
//         "City",
//         "Sales",
//         "Orders",
//         "Revenue"
//     ],
//     [
//         "Denver",
//         "$6,600",
//         33,
//         1800
//     ],
//     [
//         "Dallas",
//         "$5,500",
//         34,
//         1900
//     ],
//     [
//         "Houston",
//         "$4,200",
//         35,
//         1800
//     ],
//     [
//         "Phoenix",
//         "$3,000",
//         32,
//         1700
//     ],
//     [
//         "Huntsville",
//         "$2,800",
//         31,
//         1600
//     ]
// ])
// console.log(result.value)
// console.log(result.toString())
// console.log(Object.getPrototypeOf(result))
// async function main() {
//     // 要导出的数据
//     const data = [
//         ['Name', 'Age', 'Country'],
//         ['John Doe', 30, 'USA'],
//         ['Jane Smith', 25, 'Canada'],
//         ['Bob Johnson', 40, 'UK']
//     ];
//     const data2 = [
//         ['Name', 'Age', 'Country'],
//         ['John Doe', 1, 'USA'],
//         ['Jane Smith', 1, 'Canada'],
//         ['Bob Johnson', 1, 'UK']
//     ];
//     // 创建新的 Workbook 对象
//     const wb = XLSX.utils.book_new();
//     // 创建新的工作表对象
//     const ws = XLSX.utils.aoa_to_sheet(data);
//     const ws2 = XLSX.utils.aoa_to_sheet(data2);

//     // 将工作表添加到 Workbook
//     XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
//     XLSX.utils.book_append_sheet(wb, ws2, "Sheet2");

//     // 将 Workbook 导出为 Excel 文件

//     const pyodide = await loadPyodide();
//     // const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'binary' });

//     // fs.writeFile("/hello.xlsx", new TextEncoder().encode(wbout), { encoding: "binary" });
//     const wboutArrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
//     pyodide.FS.writeFile("/hello.xlsx", wboutArrayBuffer, { encoding: "binary" });

//     await pyodide.loadPackage("micropip");
//     const micropip = pyodide.pyimport("micropip");
//     await micropip.install(['pandas', 'matplotlib', 'numpy', 'openpyxl']);
//     // Python 修改文件并保存到文件系统
//     const pythonCode = `
//         import pandas as pd

//         # 读取 Excel 文件
//         df = pd.read_excel("/hello.xlsx",sheet_name="Sheet2")
//         print(df)
//         # 修改数据（这里只是简单示例，你可以根据需求进行修改）
//         df["Age"] = df["Age"] + 1
//         print(df)
//         # 将修改后的数据保存到 Excel 文件
//         df.to_excel("/hello_modified.xlsx", index=False)
//     `;
//     pyodide.runPython(pythonCode);

//     // JavaScript 从文件系统中读取修改后的文件
//     const modifiedFileData = pyodide.FS.readFile("/hello_modified.xlsx", { encoding: "binary" });
//     console.log(modifiedFileData)
//     const workbook = XLSX.read(modifiedFileData, { type: "array" });
//     const worksheet = workbook.Sheets[workbook.SheetNames[0]];
//     const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

//     // 打印数据（示例：将数据转换为字符串）
//     console.log(JSON.stringify(jsonData));
// }

// async function main() {
//     // 要导出的数据
//     const data = [
//         ['Name', 'Age', 'Country'],
//         ['John Doe', 30, 'USA'],
//         ['Jane Smith', 25, 'Canada'],
//         ['Bob Johnson', 40, 'UK']
//     ];
//     const data2 = [
//         ['Name', 'Age', 'Country'],
//         ['John Doe', 1, 'USA'],
//         ['Jane Smith', 1, 'Canada'],
//         ['Bob Johnson', 1, 'UK']
//     ];
//     // 创建新的 Workbook 对象
//     const wb = XLSX.utils.book_new();
//     // 创建新的工作表对象
//     const ws = XLSX.utils.aoa_to_sheet(data);
//     const ws2 = XLSX.utils.aoa_to_sheet(data2);

//     // 将工作表添加到 Workbook
//     XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
//     XLSX.utils.book_append_sheet(wb, ws2, "Sheet2");

//     // 将 Workbook 导出为 Excel 文件

//     const pyodide = await loadPyodide();
//     // const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'binary' });

//     // fs.writeFile("/hello.xlsx", new TextEncoder().encode(wbout), { encoding: "binary" });
//     const wboutArrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
//     pyodide.FS.mkdir('/input');
//     pyodide.FS.mkdir('/output');
//     pyodide.FS.writeFile("/input/hello.xlsx", wboutArrayBuffer, { encoding: "binary" });
//     console.log('===========')
//     await pyodide.loadPackage("micropip");
//     const micropip = pyodide.pyimport("micropip");
//     await micropip.install(['pandas', 'matplotlib', 'numpy', 'openpyxl']);
//     // Python 修改文件并保存到文件系统
//     const pythonCode = `
//     # import pacakages
//     import pandas as pd
//     import matplotlib.pyplot as plt

//     def main():
//         file_path = '/input/data.xlsx'
//         # read data from data.xlsx
//         df = pd.read_excel(file_path, sheet_name='Sheet1', header=1)

//         # Plotting the Sales data
//         plt.figure(figsize=(10, 6))
//         plt.bar(df['City'], df['Sales'].str.replace('$', '').str.replace(',', '').astype(float), color='skyblue')
//         plt.xlabel('City')
//         plt.ylabel('Sales')
//         plt.title('Sales Data')
//         plt.xticks(rotation=45)
//         plt.tight_layout()
//         plt.savefig('output/sales_bar_chart.png')

//     if __name__ == "__main__":
//         main()
//     `;
//     pyodide.runPython(pythonCode);

//     const fileNames = [];
//     const directoryPath = '/output';
//     // const directory = await pyodide.FS.open(directoryPath);
//     // console.log('=====')
//     // console.log(directory)
//     console.log(pyodide)
//     const dirs = await pyodide.FS.readdir(directoryPath);
//     console.log(dirs)
//     for (let i = 0; i < dirs.length; i++) {
//         const dir = dirs[i];
//         if (dir !== "." && dir !== "..") {
//             const filePath = pyodide.PATH.join(directoryPath, dir);
//             console.log(filePath)
//             const mode = pyodide.FS.lookupPath(filePath);
//             if (!pyodide.FS.isDir(mode)) {
//                 // 如果是文件，则将文件路径添加到列表中
//                 fileNames.push(filePath);
//             }
//         }
//     }
//     console.log(fileNames)
//     // JavaScript 从文件系统中读取修改后的文件
//     for (let i = 0; i < fileNames.length; i++) {
//         const path = fileNames[i];
//         const modifiedFileData = pyodide.FS.readFile(path, { encoding: "binary" });
//         // binary to text 
//         const text = new TextDecoder().decode(modifiedFileData);
//         console.log(text)

//     }
//     // const modifiedFileData = pyodide.FS.readFile("/hello_modified.xlsx", { encoding: "binary" });
//     // console.log(modifiedFileData)
//     // const workbook = XLSX.read(modifiedFileData, { type: "array" });
//     // const worksheet = workbook.Sheets[workbook.SheetNames[0]];
//     // const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

//     // // 打印数据（示例：将数据转换为字符串）
//     // console.log(JSON.stringify(jsonData));
//     // console.log(fileNames);
// }
// main()

// async function main() {
//     await func({
//         script: `
//         # import pacakages
//         import pandas as pd
    
//         def main():
//             file_path = '/input/data.xlsx'
//             # read data from data.xlsx
//             data = pd.read_excel(file_path, sheet_name='Sheet1', header=0)
    
//             # calculate sum of Orders
//             sum_orders = data['Orders'].sum()
    
//             output_file = '/output/sum_orders.txt'
//             with open(output_file, 'w') as f:
//                 f.write(f'Total sum of Orders: {sum_orders}')
    
//         `,
//         explain: '',
//         context: null
//     });



//     await func({
//         script: `
//         def main():
//             # import packages
//             import pandas as pd
        
//             # read data from data.xlsx
//             df = pd.read_excel('/input/data.xlsx', sheet_name='Sheet1', header=0)
//             print(df)
//             # calculate sum of Orders
//             sum_orders = df['Orders'].sum()
//             print('Sum of Orders:', sum_orders)
        
//             output_file = '/output/sum_orders.txt'
//             with open(output_file, 'w') as f:
//                 f.write('Sum of Orders: ' + str(sum_orders))
            
//                 `,
//         explain: '',
//         context: null
//     });
// }
// main();