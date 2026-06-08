import { DataValidationColConfig, IAddChartOption, IRangeValue, ISheetInfo, ITableOption } from "chat-list/types/api/sheet";
// import { columnNum2letter } from './utils';

/**
 * Get the Excel host object from webview
 * The host object is injected into the webview by the VSTO add-in
 */
export const getSheetHost = () => {
    if (!(window as any)?.chrome?.webview) {
        throw new Error('No webview2 found, please install webview2 runtime')
    }
    if (!(window as any).chrome.webview?.hostObjects?.sync?.excel) {
        throw new Error('Excel host not found')
    }

    return (window as any).chrome.webview.hostObjects.sync.excel;
}

/**
 * Initialize a new sheet with optional titles and formatting
 * @param name Sheet name
 * @param titles Column titles
 * @param options Table formatting options
 * @returns Promise<string> The created sheet name
 */
export const initSheet = async (name?: string, titles?: string[], options?: ITableOption): Promise<string> => {
    const excel = getSheetHost();
    const result = await excel.initSheet(
        name || '',
        JSON.stringify(titles || []),
        JSON.stringify(options || {})
    );
    return result;
}

/**
 * Format a table with specified options
 * @param options Table formatting options
 * @param sheetName Target sheet name
 * @param address Target range address
 */
export const formatTable = async (options?: ITableOption, sheetName?: string, address?: string): Promise<void> => {
    const excel = getSheetHost();
    await excel.formatTable(
        JSON.stringify(options || {}),
        sheetName || '',
        address || ''
    );
}

/**
 * Add a chart to the sheet
 * @param option Chart options
 * @returns Promise<string> Base64 encoded chart image
 */
export const AddChart = async (option: IAddChartOption): Promise<string> => {
    const excel = getSheetHost();
    const result = await excel.addChart(JSON.stringify(option));
    return result;
}

/**
 * Set data validation for cells after a specified row
 * @param row Starting row index
 * @param colConfigs Column validation configurations
 * @param urls List of URLs
 * @param sheetName Target sheet name
 * @param address Target range address
 */
export const setDataValidationAfterRow = async (
    row: number,
    colConfigs: DataValidationColConfig[],
    urls: string[],
    sheetName?: string,
    address?: string
): Promise<void> => {
    const excel = getSheetHost();
    await excel.setDataValidationAfterRow(
        row,
        JSON.stringify(colConfigs),
        JSON.stringify(urls),
        sheetName || '',
        address || ''
    );
}

/**
 * Set formula for the selected cell
 * @param formula Formula string
 */
export const setFormula = async (formula: string): Promise<void> => {
    const excel = getSheetHost();
    await excel.setFormula(formula);
}

/**
 * Transpose the current table data
 */
export const transposeTable = async (): Promise<void> => {
    const excel = getSheetHost();
    await excel.transposeTable();
}

/**
 * Get values from the sheet
 * @param limit Maximum number of rows to return
 * @param sheetName Target sheet name
 * @param options Options for range selection
 * @returns Promise<string> JSON string of values
 */
export const getValues = async (limit?: number, sheetName?: string, options?: { range: 'all' | 'default' }): Promise<string> => {
    const excel = getSheetHost();
    const result = await excel.getValues(
        limit || 0,
        sheetName || '',
        JSON.stringify(options || { range: 'default' })
    );
    return result;
}

/**
 * Set values in the sheet
 * @param values 2D array of values
 * @param sheetName Target sheet name
 * @param address Target range address
 */
export const setValues = async (values: string[][], sheetName?: string, address?: string): Promise<void> => {
    const excel = getSheetHost();
    await excel.setValues(
        JSON.stringify(values),
        sheetName || '',
        address || ''
    );
}

/**
 * Insert an image into the sheet
 * @param dataUrl Base64 encoded image data
 * @param width Image width in pixels
 * @param height Image height in pixels
 */
export const insertImage = async (dataUrl: string, width?: number, height?: number): Promise<void> => {
    const excel = getSheetHost();
    await excel.insertImage(
        dataUrl,
        width || 600,
        height || 400
    );
}

/**
 * Get row and column information for a range
 * @param sheetName Target sheet name
 * @param rangeAddress Target range address
 * @returns Promise with row, col, rowNum, colNum information
 */
export const getRowColNum = async (sheetName?: string, rangeAddress?: string): Promise<{ row: number; col: number; rowNum: number; colNum: number }> => {
    const excel = getSheetHost();
    const result = await excel.getRowColNum(
        sheetName || '',
        rangeAddress || ''
    );
    return JSON.parse(result);
}

/**
 * Get the A1 notation of the current range
 * @param sheetName Target sheet name
 * @returns Promise<string> A1 notation string
 */
export const getRangeA1Notation = async (sheetName?: string): Promise<string> => {
    const excel = getSheetHost();
    const result = await excel.getRangeA1Notation(sheetName || '');
    return result;
}

/**
 * Show a modal dialog
 * @param file File path
 * @param title Dialog title
 * @param width Dialog width
 * @param height Dialog height
 * @param callback Callback function
 */
export const showModalDialog = async (file: string, title: string, width?: number, height?: number, callback?: (args: any) => void): Promise<void> => {
    const excel = getSheetHost();
    // Note: callback handling would need special implementation via host events
    await excel.showModalDialog(
        file,
        title,
        width || 800,
        height || 600
    );
}

/**
 * Insert a table into the sheet
 * @param values 2D array of values
 * @param options Table formatting options
 */
export const insertTable = async (values: string[][], options: ITableOption): Promise<void> => {
    const excel = getSheetHost();
    await excel.insertTable(
        JSON.stringify(values),
        JSON.stringify(options)
    );
}

/**
 * Append rows to the sheet
 * @param values 2D array of values to append
 */
export const appendRows = async (values: string[][]): Promise<void> => {
    const excel = getSheetHost();
    await excel.appendRows(JSON.stringify(values));
}

/**
 * Insert text at the current selection
 * @param value Text to insert
 */
export const insertText = async (value: string): Promise<void> => {
    const excel = getSheetHost();
    await excel.insertText(value);
}

/**
 * Highlight specified rows with a color
 * @param rows Row indices to highlight
 * @param color Highlight color
 */
export const highlightRowsWithColor = async (rows: number[], color: string): Promise<void> => {
    const excel = getSheetHost();
    await excel.highlightRowsWithColor(
        JSON.stringify(rows),
        color
    );
}

/**
 * Clear all highlighted rows
 */
export const clearHighlightRows = async (): Promise<void> => {
    const excel = getSheetHost();
    await excel.clearHighlightRows();
}

/**
 * Register a selection change event handler
 * @param callback Callback function for selection changes
 * @returns Promise<void>
 */
export const registSelectEvent = async (callback: (args: { address: string, values: string[][] }) => void): Promise<() => void> => {
    // Note: Event registration requires special handling with webview host
    // The host would need to support calling back into the webview
    const excel = getSheetHost();
    const eventName = 'onCellSelect';

    // // For VSTO, we might need to poll or use a different event mechanism
    // // This is a placeholder implementation
    // let timer: any;
    // const pollSelection = async () => {
    //     try {
    //         const result = await excel.getSelectionInfo();
    //         if (result) {
    //             const parsed = JSON.parse(result);
    //             callback(parsed);
    //         }
    //     } catch (e) {
    //         console.error('Error getting selection info:', e);
    //     }
    // };

    // // Start polling
    // timer = setInterval(pollSelection, 1000);

    // // Return cleanup function
    // return () => {
    //     if (timer) {
    //         clearInterval(timer);
    //     }
    // };
    (window as any).chrome.webview.addEventListener('message', (event: any) => {
        console.log(event)
        const message = event.data;
        if (message.type === 'excelSelectionChanged') {
            callback(message.data);
        }
    });
    excel.registSelectEvent(eventName);
    return () => {
        excel.unregistSelectEvent(eventName);
    }
}

/**
 * Run a script in the Excel context
 * @param code Script code to execute
 * @param language Script language (e.g., 'csharp', 'vba')
 * @returns Promise<any> Script result
 */
export const runScript = async (code: string, language?: string): Promise<any> => {
    const excel = getSheetHost();
    const result = await excel.runScript(code, language || 'csharp');
    try {
        return JSON.parse(result);
    } catch (e) {
        return result;
    }
}

/**
 * Get sheet information including current sheet and all sheets
 * @returns Promise<ISheetInfo> Sheet information
 */
export const getSheetInfo = async (): Promise<ISheetInfo> => {
    const excel = getSheetHost();
    const result = await excel.getSheetInfo();
    const sheetInfo = JSON.parse(result);

    return {
        filePath: `/input/${sheetInfo.fileName}`,
        ...sheetInfo
    }
}

/**
 * Get values by range
 * @param rowOrA1Notation Row number or A1 notation
 * @param column Column number (if rowOrA1Notation is a number)
 * @param numRows Number of rows
 * @param numColumns Number of columns
 * @param sheetName Target sheet name
 * @returns Promise<string> JSON string of values
 */
export const getValuesByRange = async (
    rowOrA1Notation: number | string,
    column = 0,
    numRows = 0,
    numColumns = 0,
    sheetName = '',
    includeFormulas = false
): Promise<string> => {
    console.log('getValuesByRange')
    console.log(rowOrA1Notation, column, numRows, numColumns, sheetName, includeFormulas)
    const excel = getSheetHost();
    const result = await excel.getValuesByRange(
        typeof rowOrA1Notation === 'string' ? rowOrA1Notation : String(rowOrA1Notation),
        column || 0,
        numRows || 0,
        numColumns || 0,
        sheetName || '',
        includeFormulas
    );
    console.log(result)
    return result;
}

/**
 * Set values by range
 * @param values 2D array of values
 * @param rowOrA1Notation Row number or A1 notation
 * @param column Column number (if rowOrA1Notation is a number)
 * @param numRows Number of rows
 * @param numColumns Number of columns
 * @param sheetName Target sheet name
 */
export const setValuesByRange = async (
    values: string[][],
    rowOrA1Notation: number | string,
    column?: number,
    numRows?: number,
    numColumns?: number,
    sheetName?: string
): Promise<void> => {
    console.log('setValuesByRange')
    console.log(values, rowOrA1Notation, column, numRows, numColumns, sheetName)
    const excel = getSheetHost();
    await excel.setValuesByRange(
        JSON.stringify(values),
        typeof rowOrA1Notation === 'string' ? rowOrA1Notation : String(rowOrA1Notation),
        column || 0,
        numRows || 0,
        numColumns || 0,
        sheetName || ''
    );
}

/**
 * Show a side panel
 * @param name Panel name
 * @param type Panel type
 */
export const showSidePanel = async (name: string, type: string): Promise<void> => {
    const excel = getSheetHost();
    await excel.showSidePanel(name, type);
}

/**
 * Get the active range information
 * @returns Promise<IRangeValue> Active range information
 */
export const getActiveRange = async (): Promise<IRangeValue> => {
    const excel = getSheetHost();
    const result = await excel.getActiveRange();
    return JSON.parse(result);
}

/**
 * Create a pivot table
 * @param param Pivot table parameters
 * @returns Promise with pivot table name, values, and address
 */
export const createPivotTable = async (param: {
    pivot_table_name?: string,
    source_range: string,
    rows?: number[],
    columns?: number[],
    values?: { title: string, column: number, summarize_by: string, show_as?: string }[],
    filters?: number[],
    target_sheet?: string,
    target_address?: string
}): Promise<{ pivotTableName: string, values?: string[][], address?: string }> => {
    const excel = getSheetHost();
    const result = await excel.createPivotTable(JSON.stringify(param));
    return JSON.parse(result);
}

/**
 * Create a pivot chart
 * @param param Pivot chart parameters
 * @returns Promise with chart title and image
 */
export const createPivotChart = async (param: {
    pivot_table_name?: string,
    pivot_sheet_name?: string,
    target_sheet?: string,
    target_address?: string,
    chart_name?: string,
    chart_type?: string,
    width?: number,
    height?: number
}): Promise<{ title: string, image?: string }> => {
    const excel = getSheetHost();
    const result = await excel.createPivotChart(JSON.stringify(param));
    return JSON.parse(result);
}

/**
 * Get all pivot tables in a sheet
 * @param param Parameters with sheet name
 * @returns Promise with array of pivot table information
 */
export const getPivotTables = async (param: {
    sheetName?: string
}): Promise<{ pivotTableName: string, values?: string[][], address?: string }[]> => {
    const excel = getSheetHost();
    const result = await excel.getPivotTables(JSON.stringify(param));
    return JSON.parse(result);
}

/**
 * Create a slicer for a pivot table
 * @param param Slicer parameters
 * @returns Promise with slicer name and position
 */
export const createSlicer = async (param: {
    pivotTableName: string,
    pivotSheetName: string,
    fieldName: string,
    slicerName?: string,
    position?: {
        left?: number,
        top?: number
    },
    targetSheetName?: string
}): Promise<{ slicerName: string, position?: { left: number, top: number } }> => {
    const excel = getSheetHost();
    const result = await excel.createSlicer(JSON.stringify(param));
    return JSON.parse(result);
}

/**
 * Copy a sheet
 * @param sourceSheet Source sheet name
 * @param targetSheet Target sheet name
 * @returns string The new sheet name
 */
export const copySheet = (sourceSheet: string, targetSheet: string): string => {
    const excel = getSheetHost();
    const result = excel.copySheet(sourceSheet, targetSheet);
    return result;
}

/**
 * Activate a sheet
 * @param sheetName Sheet name to activate
 * @param dataRange Optional data range to select
 */
export const activeSheet = (sheetName: string, dataRange?: string): void => {
    const excel = getSheetHost();
    excel.activeSheet(sheetName, dataRange || '');
}

/**
 * Open a dialog
 * @param fullUrl Full URL for the dialog
 * @param options Dialog options
 * @param callback Callback function
 */
export const openDialog = async (fullUrl: string, options: any = {}, callback?: (result: any) => void): Promise<void> => {
    window.addEventListener('message', (event: any) => {
        if (event.data && event.data.type === 'dialogResult') {
            callback && callback(event.data.result);
        }
    });
    window.open(fullUrl, '_blank', `width=${options.width || 800},height=${options.height || 600}`);
}