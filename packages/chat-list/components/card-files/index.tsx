// FileList.js
import React from 'react';
interface IFileListProps {
    title?: string;
    text?: string;
    files: File[];
}


const FileList = ({ title = 'File List', files, text }: IFileListProps) => {

    return (
        <div className="flex flex-col p-2 shadow rounded-xl rounded-tr-none items-center bg-white dark:bg-card w-card">
            <h2 className="w-full text-left pl-2 text-base mb-1 dark:text-foreground">{title}</h2>
            <div className="flex flex-col w-full my-1">
                {
                    files.map((file: File & { content: string,path:string }, i) => {
                        return (
                            <div className="flex flex-col text-sm p-1  text-gray-600 dark:text-muted-foreground mb-1" key={file.name}>
                                {file.path}
                            </div>
                        );
                    })
                }
            </div>
            <p className='markdown mt-1  pl-4 pr-1 dark:text-foreground'>
                {text}
            </p>
        </div>
    );
};

export default FileList;

