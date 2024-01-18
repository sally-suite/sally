// MyForm.tsx

import React, { useState, ChangeEvent, FormEvent, useEffect } from 'react';
import { Input } from 'chat-list/components/ui/input'
import { MousePointerSquare } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import Button from '../button'
import Icondbutton from '../icon-button'
import sheetApi from '@api/sheet'
import { getHeaderList, getValuesByRange } from 'chat-list/service/sheet';
export interface FormulaInfo {
    header: {
        names: string[],
        range: string
    },
    // spreadsheetPlatform: string;
    // formula: string;
    dataRangeCells: string;
    // dataRangeSheetName: string;
    headerInDataRange: string;
    // columnRowReferences: string;
    // formulaType: string;
}

interface InputProps {
    label: string;
    value: string;
    onSetValue: () => void;
    placeholder?: string;
}

const InputField: React.FC<InputProps> = ({ label, value, onSetValue }) => {
    // const [waiting, setaiting] = useState(second)
    return (
        <>
            <h3 className="label">{label}</h3>
            <div className='flex flex-row items-center'>
                <span className='flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background '>
                    {value}
                </span>
                <Icondbutton title='Select data range and click' className=' bg-transparent border-0 ml-2 ' icon={MousePointerSquare} onClick={onSetValue}></Icondbutton>
            </div>

        </>
    )
};


export interface IFormProps {
    value: FormulaInfo;
    onSubmit: (data: FormulaInfo) => void;
}

const MyForm: React.FC<IFormProps> = (props: IFormProps) => {
    const { value, onSubmit } = props;
    const [formData, setFormData] = useState<FormulaInfo>({
        headers: '',
        header: {
            name: [],
            range: ''
        },
        // spreadsheetPlatform: '',
        // formula: '',
        dataRangeCells: '',
        // dataRangeSheetName: '',
        headerInDataRange: 'Yes',
        // columnRowReferences: '',
        // formulaType: '',
        ...value
    });
    const [sample, setSample] = useState([])

    const handleChange = (field: keyof FormulaInfo, value: string) => {

        setFormData((prevData) => ({
            ...prevData,
            [field]: value,
        }));

    };

    const onSetDataRange = async () => {
        const range = await sheetApi.getRangeA1Notation();
        const heads = await getValuesByRange(range);
        setFormData({
            dataRangeCells: range,
            header: {
                names: heads[0],
                range
            },
            headerInDataRange: 'Yes'
        })
    }

    const onSetHeaders = async () => {
        const range = await sheetApi.getRangeA1Notation();
        const heads = await getValuesByRange(range);
        setFormData({
            ...formData,
            header: {
                names: heads[0],
                range
            },
        })
    }

    const onHeaderInDataRange = async (value: string) => {
        if (value == 'Yes') {
            const heads = await getValuesByRange(formData.dataRangeCells);
            setFormData({
                ...formData,
                headerInDataRange: value,
                header: {
                    names: heads[0],
                    range: formData.dataRangeCells
                },
            })
        } else {
            setFormData({
                ...formData,
                headerInDataRange: 'No'
            })
        }
    }

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        // 在这里可以处理表单提交的逻辑
        // formData 对象包含了所有的表单数据
        console.log('Form Data:', formData);
        await onSubmit?.(formData);
    };

    useEffect(() => {
        setFormData(value);
    }, [value])

    return (
        <form className="w-full max-w-md mx-auto">
            <InputField label="Data Range"
                value={formData.dataRangeCells}
                placeholder="Select data range"
                onSetValue={onSetDataRange}
            />
            <h3 className="label">Is header in data range</h3>
            <div className='flex flex-row items-center'>
                <Select className=" h-8"
                    value={formData.headerInDataRange}
                    onValueChange={onHeaderInDataRange}

                >
                    <SelectTrigger className="h-8 w-[110px]">
                        <SelectValue placeholder="Yes or No" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="Yes">Yes</SelectItem>
                        <SelectItem value="No">No</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <InputField label="Headers"
                value={formData.header?.names.join(', ')}
                placeholder="Select header range"
                onSetValue={onSetHeaders}
            />


            {/* <InputField label="Data range sheet name" value={formData.dataRangeSheetName} onChange={(value) => handleChange('dataRangeSheetName', value)} /> */}
            {/* <InputField label="Header in data range" value={formData.headerInDataRange} onChange={(value) => handleChange('headerInDataRange', value)} /> */}
            {/* < InputField label="Column and/or row references" value={formData.columnRowReferences} onChange={(value) => handleChange('columnRowReferences', value)} /> */}

            <div className='flex flex-row items-center justify-between'>
                <Button
                    action="translate-text"
                    color="primary"
                    className='mt-2 w-20'
                    onClick={handleSubmit}
                >
                    Update
                </Button>
                {/* <Button
                    action="translate-text"
                    color="primary"
                    className='mt-2 mx-1 max-w-md'
                    onClick={handleSubmit}
                >
                    Cancel
                </Button> */}
            </div>
        </form >
    );
};

export default MyForm;
