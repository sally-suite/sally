import React, { useCallback, useState } from 'react';
import { FileRejection, useDropzone } from 'react-dropzone';
import { LucideIcon, Paperclip } from 'lucide-react';
import { Modal, toast } from '@chatui/core';
interface IFileSelectorProps {
    icon?: LucideIcon;
    accept?: { [x: string]: string[] };
    onSelect?: (files: File[]) => void;
}

const FileSelector = (props: IFileSelectorProps) => {
    const { accept, icon = Paperclip, onSelect } = props;
    const [open, setOpen] = useState(false)
    const [rejectedFiles, setRejectedFiles] = useState([] as FileRejection[])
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
        onDropRejected: (rejectedFiles: FileRejection[]) => {
            // console.log('Rejected files: ', rejectedFiles, event);
            // rejectedFiles.map(p => p.errors[0].message)
            // toast.show('')
            setRejectedFiles(rejectedFiles);
            setOpen(true)
        },
        maxSize: 5 * 1014 * 1024,
        maxFiles: 10,
        multiple: true,
        noDrag: true,
        onDragEnter: null,
        onDragOver: null,
        onDragLeave: null,
    });

    function handleClose() {
        setOpen(false);
    }
    function handleConfirm() {
        setOpen(false);
        setRejectedFiles([]);
    }
    const Icon = icon;
    return (
        <div className='flex justify-center items-center cursor-pointer' {...getRootProps()} >
            <input {...getInputProps()} />
            <Icon height={18} width={18} />
            <Modal
                active={open}
                title="File Upload Error"
                showClose={false}
                onClose={handleClose}
                actions={[
                    {
                        label: 'Ok',
                        color: 'primary',
                        onClick: handleConfirm,
                    }
                ]}
            >
                <div className='markdown' onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                }}>
                    <p className='mb-2'>
                        These files failed to upload, please check the reason for the failure.
                    </p>
                    {
                        rejectedFiles.map((fi, i) => {
                            return (
                                <div className='text-sm mb-1' key={fi.file.name}>
                                    <div className='mb-1 overflow-hidden text-ellipsis whitespace-nowrap'>
                                        {i + 1}. {fi.file.name}
                                    </div>
                                    <div className=' text-red-500 pl-4'>{fi.errors[0].message}</div>
                                </div>
                            )
                        })
                    }
                </div>
            </Modal>
        </div>
    );
};

export default FileSelector;
