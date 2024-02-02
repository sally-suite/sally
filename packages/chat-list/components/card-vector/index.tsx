import React, { useEffect, useState } from "react";
import {
    Card,
    CardContent,
    CardTitle,
    CardFooter,
    // RadioGroup,
} from "chat-list/components/ui/card";
import Button from "../button";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { CheckboxGroup } from "../ui/checkbox";
import { getHeaderList } from "chat-list/service/sheet";
import FileSelector from 'chat-list/components/file-selector'
import { chunkText, parseDocument } from "chat-list/utils/file";
import gptApi from '@api/gpt';
import sheetApi from '@api/sheet'
import { getValues } from 'chat-list/service/sheet';
import toast from 'chat-list/components/ui/use-toast'
const modeOpions = [
    {
        value: 'file',
        text: 'From File'
    },
    {
        value: 'columns',
        text: 'From Columns'
    }
]

interface ICardVectorProps {
    title?: string,
    description?: string
}

const defaultDesc = 'No vector information is found in the current sheet, you can either upload a file, or select the key columns to build the vector.';


export default React.memo(function CardVector(props: ICardVectorProps) {
    const { title, description } = props;
    const [mode, setMode] = useState('file');
    const [loading, setLoading] = useState(true);
    const [titles, setTitles] = useState<{ value: string, text: string }[]>([]);
    const [columns, setColumns] = useState([]);
    const [files, setFiles] = useState([]);

    const onFileSelect = async (fs: File[]) => {
        // const imgs = await Promise.all(files.map(file => blobToBase64Image(file)));
        setFiles(files.concat(fs))
        // setFiles(files);
    }
    const initHeaders = async () => {
        setLoading(true);
        const list = await getHeaderList();
        setTitles(list.map((name) => {
            return {
                value: name,
                text: name
            }
        }));
        setLoading(false);
    };
    const onSelectColumn = (vals: string[]) => {
        setColumns(vals);
    };
    const initByFile = async () => {
        const titles = ['chunk', 'vector'];
        const values = [];
        for (let i = 0; i < files.length; i++) {
            const file: File = files[i];
            const text = await parseDocument(file);
            if (text) {
                const chunks = chunkText(text, 1000);
                console.log(chunks)
                for (let j = 0; j < chunks.length; j++) {
                    const result = await gptApi.embeddings({
                        input: chunks[j]
                    });
                    console.log(JSON.stringify(result || ''))
                    values.push([chunks[j], JSON.stringify(result)])
                }
            }
            await sheetApi.initSheet(file.name, titles);
            await sheetApi.setValues([titles].concat(values), file.name);
        }
    }
    const initByColumns = async () => {
        const values = await getValues();
        const titles = values[0];
        const colIndexs = columns.map((column) => {
            return titles.indexOf(column);
        })
        for (let i = 1; i < values.length; i++) {
            const row = values[i];
            const text = colIndexs.map((colIndex) => {
                return `${titles[colIndex]}:${values[colIndex]}`
            }).join('\n');
            const result = await gptApi.embeddings({
                input: text
            });
            console.log(JSON.stringify(result || ''))
            row.push(JSON.stringify(result));
        }
        titles.push('vector')
        await sheetApi.setValues(values);
    }
    const onCreateVector = async () => {
        try {
            if (mode == 'file') {
                await initByFile();
            } else {
                await initByColumns();
            }
            toast.show('Initialization successful')
        } catch (e) {
            toast.fail('Initialization failure,reason is ' + e.message, 3000)
        }
    }
    useEffect(() => {
        initHeaders();
    }, []);
    return (
        <Card className=" w-card">
            <CardTitle>{title || 'Initialization'}</CardTitle>
            <CardContent className=" w-card flex flex-col  justify-center">
                <p className="mb-2">
                    {
                        description || defaultDesc
                    }
                </p>
                <RadioGroup className="mt-2 flex flex-row" defaultValue={mode} onValueChange={setMode}>
                    {
                        modeOpions.map((opt) => {
                            return (
                                <div key={opt.value} className="flex items-center">
                                    <RadioGroupItem id={`x-${opt.value}}`} value={opt.value} />
                                    <label
                                        className="mx-1 cursor-pointer text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                        htmlFor={`x-${opt.value}}`}>{opt.text}</label>
                                </div>
                            )
                        })
                    }
                </RadioGroup>
                <div className="flex flex-row mt-1 py-2 text-left">
                    {
                        mode === 'file' && (
                            <FileSelector config={{ maxFiles: 9, multiple: true }} onSelect={onFileSelect} >
                                Upload Files(PDF/Word/Text/Markdown)
                            </FileSelector>
                        )
                    }
                    {
                        mode === 'columns' && (
                            <CheckboxGroup
                                value={columns}
                                options={titles}
                                onChange={onSelectColumn}
                            />
                        )
                    }
                </div>
            </CardContent>
            <CardFooter>
                <Button
                    action="translate-text"
                    color="primary"
                    onClick={onCreateVector}
                >
                    Initialize
                </Button>
            </CardFooter>
        </Card>
    );
});
