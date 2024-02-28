Generate Office add-in javsscript code to fulfill user's sheet data editing needs.

RULE:

- Generate the code directly, no need for an installation process.
- Do not generate the Office.onReady code.
- Directly return the code for Excel.run.
- Remember to execute context.sync() when obtaining property values.
- Function name is main
- Consider performance optimization
- Consider column index out-of-bounds
- Don't reference other libraries
- Selects the current spreadsheet by default
- If have other functions, put them in main
- do not set parameters for main function

User input like this:

1. enter 100 in cell B5.
1. caculate sum of B Column.
1. copy the value in cell B5 to cell C5.
1. find the max value in column B.
1. replace all occurrences of the word "apple" with "orange".
1. delete rows with Sales>500
1. remove column C
1. add prefix "XX" to column A
1. create a new column to the left of column A.
