
import { PyodideInterface } from 'pyodide';
import { initEnv, listFiles, checkDirectoryExists, readFileToBase64Image, readXlsxFileToJson, readCsvFileToJson, readFileToText } from './util';

export interface IFileContent {
    name: string;
    type: string;
    path?: string;
    content?: string;
    data?: any; // JSON data for sheets
    base64?: string; // For images
}

export interface IVirtualEnv {
    /**
     * Initialize the environment with necessary packages
     */
    init(packages?: string[]): Promise<void>;

    /**
     * Run a python script
     * @param script Python script content
     */
    run(script: string): Promise<{ stdout: string; result: any }>;

    /**
     * Write content to a file in the virtual file system
     * @param path File path
     * @param content Content to write (string or binary)
     */
    writeFile(path: string, content: string | Uint8Array | ArrayBuffer): Promise<void>;

    /**
     * Read a file from the virtual file system
     * Returns structured content based on file type (e.g. JSON for Excel, String for text)
     * @param path File path
     */
    readFile(path: string): Promise<IFileContent>;

    /**
     * Check if a file or directory exists
     * @param path Path to check
     */
    exists(path: string): Promise<boolean>;

    /**
     * Create a directory
     * @param path Directory path
     */
    mkdir(path: string): Promise<void>;

    /**
     * List files in a directory
     * @param path Directory path
     */
    listFiles(path: string): Promise<string[]>;

    /**
     * Delete a file or directory
     * @param path Path to delete
     */
    remove(path: string): Promise<void>;
}

export class PyodideEnv implements IVirtualEnv {
    private pyodide: PyodideInterface | null = null;

    async init(packages: string[] = []): Promise<void> {
        this.pyodide = await initEnv(packages);
    }

    private async getEnv(): Promise<PyodideInterface> {
        if (!this.pyodide) {
            await this.init();
        }
        return this.pyodide!;
    }

    async run(script: string): Promise<{ stdout: string; result: any }> {
        const pyodide = await this.getEnv();

        let stdout = '';
        const captureStdout = (s: string) => {
            stdout += s + '\n';
        };

        // Reset stdout capture
        pyodide.setStdout({
            batched: (lines) => {
                if (typeof lines === 'string') {
                    captureStdout(lines);
                } else if (Array.isArray(lines)) {
                    (lines as string[]).forEach(captureStdout);
                }
            }
        });

        // We can also capture stderr if needed
        pyodide.setStderr({
            batched: (lines) => {
                if (typeof lines === 'string') {
                    captureStdout(lines);
                } else if (Array.isArray(lines)) {
                    (lines as string[]).forEach(captureStdout);
                }
            }
        });

        const result = await pyodide.runPythonAsync(script);
        return { stdout, result };
    }

    async writeFile(path: string, content: string | Uint8Array | ArrayBuffer): Promise<void> {
        const pyodide = await this.getEnv();
        const data = typeof content === 'string' ? content : new Uint8Array(content);
        const options = typeof content === 'string' ? { encoding: 'utf8' } : { encoding: 'binary' };

        // Ensure directory exists
        const dir = path.substring(0, path.lastIndexOf('/'));
        if (dir && !(await this.exists(dir))) {
            await this.mkdir(dir);
        }

        pyodide.FS.writeFile(path, data, options as any);
    }

    async readFile(path: string): Promise<IFileContent> {
        const pyodide = await this.getEnv();
        const ext = path.split('.').pop()?.toLowerCase();
        const name = path.split('/').pop() || path;

        if (!await this.exists(path)) {
            throw new Error(`File not found: ${path}`);
        }

        if (ext === 'xlsx' || ext === 'xls') {
            const data = await readXlsxFileToJson(path);
            return { name, type: 'sheet', data, path: path };
        } else if (ext === 'csv') {
            const data = await readCsvFileToJson(path);
            return { name, type: 'sheet', data, path: path };
        } else if (['png', 'jpg', 'jpeg'].includes(ext || '')) {
            const base64 = await readFileToBase64Image(path);
            return { name, type: 'image', base64, path: path };
        } else {
            // Default to text
            const content = await readFileToText(path);
            return { name, type: 'text', content, path: path };
        }
    }

    async exists(path: string): Promise<boolean> {
        const pyodide = await this.getEnv();
        try {
            const stats = pyodide.FS.stat(path);
            return !!stats;
        } catch (e) {
            return false;
        }
    }

    async mkdir(path: string): Promise<void> {
        const pyodide = await this.getEnv();
        if (await this.exists(path)) return;

        // Recursively create parent directories
        const parent = path.substring(0, path.lastIndexOf('/'));
        if (parent && !(await this.exists(parent))) {
            await this.mkdir(parent);
        }

        pyodide.FS.mkdir(path);
    }

    async listFiles(path: string): Promise<string[]> {
        return await listFiles(path);
    }

    async remove(path: string): Promise<void> {
        const pyodide = await this.getEnv();
        if (await this.exists(path)) {
            try {
                if (pyodide.FS.isDir(pyodide.FS.stat(path).mode)) {
                    pyodide.FS.rmdir(path);
                } else {
                    pyodide.FS.unlink(path);
                }
            } catch (e) {
                console.error(`Failed to remove ${path}:`, e);
            }
        }
    }
}
