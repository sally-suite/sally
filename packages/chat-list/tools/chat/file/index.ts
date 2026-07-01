import fileRead from './file_read';
import fileWrite from './file_write';
import fileInsert from './file_insert';
import fileReplace from './file_replace';
import fileDelete from './file_delete';
import fileMkdir from './file_mkdir';
import fileGrep from './file_grep';
import fileMap from './file_map';

export const fileTools = [
    fileRead,
    fileWrite,
    fileInsert,
    fileReplace,
    fileDelete,
    fileMkdir,
    fileGrep,
    fileMap,
];

export { fileRead, fileWrite, fileInsert, fileReplace, fileDelete, fileMkdir, fileGrep, fileMap };
