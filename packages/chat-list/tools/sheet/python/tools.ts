import { ITool } from "chat-list/types/plugin";
import { PyodideEnv } from "./env";
import { prepareFolder, runScript } from "./util";
import i18n from 'chat-list/locales/i18n';

const pyodideEnv = new PyodideEnv();

const initPythonEnv: ITool = {
    name: 'init_python_env',
    description: 'Initialize the Python environment. Run this first before other python tools.',
    parameters: {
        type: 'object',
        properties: {
            packages: {
                type: 'array',
                items: { type: 'string' },
                description: 'List of python packages to install (e.g. pandas, matplotlib, numpy, openpyxl, seaborn)'
            }
        }
    },
    func: async ({ packages, context }) => {
        const pkgs = (packages || []) as string[];
        const { showMessage } = context;
        const msg = showMessage(i18n.t('python:initializing', 'Initializing Python environment...'));
        try {
            await pyodideEnv.init(pkgs);
            // Ensure standard directories exist
            await prepareFolder(['/input', '/output', '/work'], false);
            msg.succeeded(i18n.t('python:init_success', 'Python environment initialized.'));
            return "Python environment is ready.";
        } catch (e) {
            msg.failed(e.message);
            return `Initialization failed: ${e.message}`;
        }
    }
};

const inspectData: ITool = {
    name: 'inspect_data',
    description: 'Inspect a data file (Excel/CSV) to understand its structure without reading the entire content. Returns columns, data types, and sample rows.',
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'Path to the data file (e.g., /input/data.xlsx). Use list_files to find available files.'
            }
        },
        required: ['path']
    },
    func: async ({ path }) => {
        const filePath = path as string;
        // Script to safely inspect data using pandas
        const script = `
import pandas as pd
import json

try:
    file_path = '${filePath}'
    if file_path.endswith('.csv'):
        df = pd.read_csv(file_path)
    else:
        # Default to reading the first sheet for inspection
        df = pd.read_excel(file_path)
    
    info = {
        "columns": df.columns.tolist(),
        "dtypes": {k: str(v) for k, v in df.dtypes.items()},
        "shape": df.shape,
        "sample": df.head(3).to_dict(orient='records')
    }
    print(json.dumps(info, default=str))
except Exception as e:
    print(f"Error inspecting data: {str(e)}")
`;
        const { stdout } = await pyodideEnv.run(script);
        return stdout || "No output returned from inspection.";
    }
};

const runPythonCode: ITool = {
    name: 'run_python_code',
    description: 'Run Python code. The environment is persistent. Files created in /output are automatically returned (images, excel). Use this for data analysis, plotting, etc.',
    parameters: {
        type: 'object',
        properties: {
            script: {
                type: 'string',
                description: 'The Python script to execute.'
            }
        },
        required: ['script']
    },
    func: async ({ script }) => {
        return await runScript(script as string);
    }
};

const listFiles: ITool = {
    name: 'list_files',
    description: 'List files in a directory to check available data.',
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'Directory path (default: /)'
            }
        }
    },
    func: async ({ path = '/' }) => {
        const files = await pyodideEnv.listFiles(path as string);
        return JSON.stringify(files);
    }
};

const readFile: ITool = {
    name: 'read_file',
    description: 'Read a text file (e.g. script, log, config) from the virtual filesystem. Do NOT use this for large data files; use inspect_data instead.',
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'File path'
            }
        },
        required: ['path']
    },
    func: async ({ path }) => {
        const result = await pyodideEnv.readFile(path as string);
        if (result.type === 'sheet') {
            return "This is a spreadsheet file. Please use 'inspect_data' to check its structure, or 'run_python_code' to analyze it with pandas.";
        }
        if (result.type === 'image') {
            return `Image file: ${path} (Base64 content hidden)`;
        }
        return result.content || '';
    }
};

const removeFile: ITool = {
    name: 'remove_file',
    description: 'Remove a file or directory from the virtual filesystem.',
    parameters: {
        type: 'object',
        properties: {
            path: {
                type: 'string',
                description: 'Path to remove'
            }
        },
        required: ['path']
    },
    func: async ({ path }) => {
        await pyodideEnv.remove(path as string);
        return `Removed ${path}`;
    }
}

export const pythonTools = [initPythonEnv, listFiles, inspectData, runPythonCode, readFile, removeFile];
