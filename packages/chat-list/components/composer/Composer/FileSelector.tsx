import React, { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Paperclip } from 'lucide-react';
interface IFileSelectorProps {
    accept?: { [x: string]: string[] },
    onSelect?: (files: File[]) => void;
}

const FileSelector = (props: IFileSelectorProps) => {
    const { accept, onSelect } = props;
    // const onDrop = (acceptedFiles: File[]) => {
    //     // 处理文件上传逻辑，可以使用 fetch 或其他方式发送文件到服务器
    //     // console.log('上传的文件:', acceptedFiles);
    //     onSelect?.(acceptedFiles)
    // };
    const { getRootProps, getInputProps } = useDropzone({
        accept: accept || {
            // 'image/png': ['.png'],
            // 'image/jpeg': ['.jpg', '.jpeg'],
            'text/pdf': ['.pdf'],
            'text/plain': ['.txt'],
            'application/msword': ['.doc', '.docx'],
        },
        onDrop: (acceptedFiles: File[]) => {

            onSelect?.(acceptedFiles)
        },
        maxFiles: 10,
        multiple: true,
        noDrag: true,
        onDragEnter: null,
        onDragOver: null,
        onDragLeave: null,
    });

    return (
        <div className='flex justify-center items-center w-7 h-7 cursor-pointer' {...getRootProps()} >
            <input {...getInputProps()} />
            <Paperclip height={16} width={16} />
        </div>
    );
};

export default FileSelector;
