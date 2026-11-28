import path from 'path';
import fs from 'fs';

// On macOS (case-insensitive filesystem), normalize path using real path for comparison.
// This ensures paths like /Users/... and /users/... are treated as the same location.
function isSubPath(parent: string, child: string): boolean {
    const normalizedParent = path.resolve(parent);
    const normalizedChild = path.resolve(child);

    if (process.platform === 'darwin' || process.platform === 'win32') {
        // On macOS and Windows, filesystem is case-insensitive by default.
        // Try to get the real path of the parent (which is known to exist) for case-normalized comparison.
        let realParent: string;
        try {
            realParent = fs.realpathSync(normalizedParent);
        } catch {
            realParent = normalizedParent;
        }
        // Compare case-insensitively
        return normalizedChild.toLowerCase().startsWith(realParent.toLowerCase() + path.sep)
            || normalizedChild.toLowerCase() === realParent.toLowerCase();
    }

    return normalizedChild.startsWith(normalizedParent + path.sep)
        || normalizedChild === normalizedParent;
}

/**
 * Get the project root path from a project object.
 * @param project - The project model instance
 * @returns The project root directory path
 */
export function getProjectRoot(project: any): string {
    return project.path || '';
}

/**
 * Resolve a file path against the project root, supporting both absolute and relative paths.
 *
 * - If filePath is already an absolute path and is within the project root, use it as-is.
 * - If filePath is an absolute path outside the project root, return it directly (e.g. CLI commands).
 * - If filePath is relative, join it with the project root.
 * - Path traversal for relative paths is still rejected.
 *
 * @param root - The project root directory path
 * @param filePath - The file path from the request (can be absolute or relative)
 * @returns The resolved absolute file path
 * @throws Error if path traversal is detected
 */
export function resolveProjectPath(root: string, filePath: string): string {
    // URL-decode the path to handle percent-encoded non-ASCII characters (e.g. Chinese filenames).
    // react-markdown and other Markdown parsers URL-encode non-ASCII characters in image src,
    // which can result in paths like "07_%E7%83%AD%E5%8A%9B%E5%9B%BE.png" instead of "07_热力图.png".
    // decodeURIComponent is idempotent — decoding an already-decoded path has no effect.
    // Wrapped in try-catch to gracefully handle invalid %XX sequences.
    let normalizedPath = filePath;
    try {
        normalizedPath = decodeURIComponent(filePath);
    } catch {
        // Invalid percent-encoding — use the original path as-is.
        normalizedPath = filePath;
    }

    const rootNormalized = path.resolve(root);

    // "/" means the project root itself in our project-relative convention
    if (normalizedPath === '/') {
        return rootNormalized;
    }

    // Distinguish between an absolute filesystem path and a project-relative path:
    //
    // - "/" and "/folder/file.txt" are project-relative conventions — strip leading "/"
    //   and join with project root (same as before).
    // - "/Users/hongyin/documents/file.txt" is an absolute filesystem path — use as-is
    //   if it is within the project root.
    //
    // Heuristic: if filePath is absolute AND starts with the project root (case-insensitive
    // on macOS), treat it as an absolute filesystem path. Otherwise, treat it as relative.
    if (path.isAbsolute(normalizedPath) && rootNormalized.length > 0) {
        const resolved = path.resolve(normalizedPath);
        // Check if this looks like a real absolute path (i.e., it starts with the project root).
        // Use case-insensitive comparison on macOS and Windows to handle different casing.
        const isLikelyAbsolutePath = (process.platform === 'darwin' || process.platform === 'win32')
            ? resolved.toLowerCase().startsWith(rootNormalized.toLowerCase())
            : resolved.startsWith(rootNormalized);

        if (isLikelyAbsolutePath) {
            // It is an absolute filesystem path. Verify path traversal safety and normalize case.
            if (!isSubPath(root, resolved)) {
                throw new Error('Path traversal detected');
            }
            // Normalize case against root so that downstream path.relative() works correctly.
            return path.join(rootNormalized, resolved.slice(rootNormalized.length));
        }
        // Absolute path outside project root — use it directly (e.g. CLI commands).
        // The user is already authenticated.
        return resolved;
    }

    // Relative path: join with project root
    const sanitized = normalizedPath.replace(/^\//, '');
    const resolved = path.resolve(root, sanitized);
    if (!isSubPath(root, resolved)) {
        throw new Error('Path traversal detected');
    }
    return resolved;
}

/**
 * Strict variant of `resolveProjectPath` for requests coming from a remote
 * client (the relay loopback). The result is ALWAYS inside the project root:
 * the "absolute path outside root → use it directly" fallback above exists for
 * local CLI semantics, and exposing it through the tunnel would let any device
 * of the same account read or write the whole disk.
 *
 * 远端约定：前导 `/` 表示「项目根相对」（`/` 即项目根本身），文件系统绝对路径只有在
 * 确实落在项目根内时才接受。
 */
export function resolveProjectPathStrict(root: string, filePath: string): string {
    const rootNormalized = path.resolve(root);
    let decoded = filePath;
    try {
        decoded = decodeURIComponent(filePath);
    } catch {
        decoded = filePath;
    }
    if (!decoded || decoded.indexOf('\0') !== -1) {
        throw new Error('Invalid path');
    }
    const realRoot = realpathRoot(rootNormalized);

    if (path.isAbsolute(decoded)) {
        const resolved = path.resolve(decoded);
        const anchor = realpathNearest(resolved);
        const realInside = anchor === realRoot || anchor.startsWith(realRoot + path.sep);
        const caseInsensitive = process.platform === 'darwin' || process.platform === 'win32';
        const self = caseInsensitive ? resolved.toLowerCase() : resolved;
        const base = caseInsensitive ? rootNormalized.toLowerCase() : rootNormalized;
        const textInside = self === base || self.startsWith(base + path.sep);
        if (textInside) {
            // 文本上在项目内但真实路径不在 → 项目内的软链指向外部，禁止跟随
            if (!realInside) throw new Error('Path escapes the project root');
            // 归一化大小写，保证下游 path.relative() 与项目根拼写一致
            return path.join(rootNormalized, resolved.slice(rootNormalized.length));
        }
        // 项目根的另一种拼写（如 /tmp → /private/tmp、软链别名目录）：等价于项目内路径
        if (realInside) return resolved;
    }

    // 其余一律按「前导 / = 项目根相对」的远端约定解析：远端客户端不得触达文件系统绝对路径，
    // 否则同一账号的任意设备都能借 /write 之类接口读写整块磁盘。
    const relative = decoded.replace(/^\/+/, '');
    const resolved = relative.length > 0 ? path.resolve(rootNormalized, relative) : rootNormalized;
    assertWithinProjectRoot(rootNormalized, resolved);
    return resolved;
}

/**
 * Guard for targets that may not exist yet (write / mkdir): verify the nearest
 * existing ancestor stays inside the project, so a symlinked directory cannot
 * redirect the write somewhere else.
 */
export function validateCreationWithinProject(root: string, targetPath: string): void {
    assertWithinProjectRoot(root, targetPath);
}

/** 目标路径（可以还不存在）是否落在项目内的真实路径范围内 */
function assertWithinProjectRoot(root: string, targetPath: string): void {
    const realRoot = realpathRoot(root);
    const anchor = realpathNearest(targetPath);
    // 统一以 realpath 比较：isSubPath 只解析父目录，项目根本身含软链时（macOS /tmp、
    // iCloud 同步目录、外置卷）会把未解析的子路径误判成逃逸
    if (anchor !== realRoot && !anchor.startsWith(realRoot + path.sep)) {
        throw new Error('Path escapes the project root');
    }
}

function realpathNearest(target: string): string {
    let probe = path.resolve(target);
    for (;;) {
        // 用 lstat 而不是 existsSync：悬空软链 existsSync 为 false，会被当成「不存在」
        // 跳到父目录，最终让写入跟随软链落到项目外。
        let exists = true;
        try {
            fs.lstatSync(probe);
        } catch {
            exists = false;
        }
        if (exists) {
            try {
                return fs.realpathSync(probe);
            } catch {
                // 典型场景：软链指向不存在的位置，无法判定落点，按逃逸处理
                throw new Error('Path escapes the project root');
            }
        }
        const parent = path.dirname(probe);
        if (parent === probe) return probe;
        probe = parent;
    }
}

function realpathRoot(root: string): string {
    try {
        return fs.realpathSync(path.resolve(root));
    } catch {
        return path.resolve(root);
    }
}

/**
 * Resolve the real path (following symlinks) and verify it stays within the project root.
 *
 * This is a defense-in-depth measure for destructive operations (delete, rmdir).
 * While `resolveProjectPath` guards against textual path traversal (e.g., `../../`),
 * it does not protect against symlink attacks where a symlink inside the project
 * points to a location outside the project root.
 *
 * @param root - The project root directory path
 * @param resolvedPath - A path already resolved by `resolveProjectPath`
 * @returns The real absolute path (with symlinks resolved)
 * @throws Error if the real path is outside the project root
 */
export function validateRealPathWithinProject(root: string, resolvedPath: string): string {
    const rootNormalized = path.resolve(root);
    let realPath: string;
    try {
        realPath = fs.realpathSync(resolvedPath);
    } catch {
        // File/directory doesn't exist (yet) — fall back to the resolved path.
        // This is safe because `resolveProjectPath` already validated the textual path.
        return resolvedPath;
    }

    if (!isSubPath(root, realPath)) {
        throw new Error(
            `Symlink attack detected: the real path "${realPath}" is outside the project root "${rootNormalized}". Operation blocked.`
        );
    }

    return realPath;
}

/**
 * Validate that a path is not the project root itself (prevent accidental deletion of the entire project).
 *
 * @param root - The project root directory path
 * @param resolvedPath - A path already resolved by `resolveProjectPath` and `validateRealPathWithinProject`
 * @throws Error if the path is the project root
 */
export function assertNotProjectRoot(root: string, resolvedPath: string): void {
    const rootNormalized = path.resolve(root);
    const realPath = path.resolve(resolvedPath);
    if (process.platform === 'darwin' || process.platform === 'win32') {
        if (realPath.toLowerCase() === rootNormalized.toLowerCase()) {
            throw new Error('Cannot delete the project root directory itself.');
        }
    } else {
        if (realPath === rootNormalized) {
            throw new Error('Cannot delete the project root directory itself.');
        }
    }
}
