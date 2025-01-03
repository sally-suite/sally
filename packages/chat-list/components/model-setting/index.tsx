import React, { useEffect, useState } from 'react'
import Modal from 'chat-list/components/modal'
import { Loader2, Trash } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { USER_SET_MODEL_API_KEY } from 'chat-list/config/openai';
import { useTranslation } from 'react-i18next';
import { getApiConfig, setLocalStore } from 'chat-list/local/local';
import Button from '../button';
import IconButton from '../icon-button';

interface IModelSettingProps {
    isEdit: boolean;
    open: boolean;
    onOpen: (open: boolean) => void;
    value: { model: string, baseUrl?: string, apiKey?: string, custom?: boolean }
    onChange: (value: { model: string, baseUrl: string, apiKey: string }) => void
    onRemove?: (model: string) => void;
}

export default function ModelSetting(props: IModelSettingProps) {
    const { isEdit, open, value = { model: '', baseUrl: '', apiKey: '', custom: false }, onChange, onOpen, onRemove } = props;
    const { t } = useTranslation();
    // const [open, setOpen] = useState(visible);
    const [setting, setSetting] = useState<{ model: string, apiKey: string, baseUrl: string, custom?: boolean }>({
        model: value.model,
        baseUrl: value.baseUrl,
        apiKey: ''
    })

    const [loading, setLoading] = useState(false);
    const modelKey = `${USER_SET_MODEL_API_KEY}_${setting.model}`;

    const onConfirm = async () => {
        // setLocalStore(`${USER_SET_MODEL_API_KEY}_${setting.model}`, setting.apiKey || '');
        // setLocalStore(USER_SET_OPENAI_API_HOST, setting.apiHost || 'https://api.openai.com/v1');
        // await userApi.setUserProperty(modelKey, setting.apiKey || '');
        // setOpen(false);
        await onChange(setting);
    }

    const onClear = async () => {
        setLocalStore(modelKey, '');
        // await userApi.setUserProperty(modelKey, '');
        const { clear } = await getApiConfig()
        await clear();
        setSetting({ ...setting, apiKey: '', baseUrl: '' });
        // setOpen(false);
    }

    // const loadKey = async () => {
    //     setLoading(true);
    //     const apiKey = await userApi.getUserProperty(modelKey);
    //     setSetting({ ...setting, apiKey });
    //     setLoading(false);
    // }

    const onValueChange = (name: string, e: any) => {
        setSetting({ ...setting, [name]: e.target.value });
    }

    // useEffect(() => {
    //     loadKey();
    // }, [value.model]);

    useEffect(() => {
        const { model, baseUrl, apiKey, custom } = value;
        setSetting({
            model, baseUrl, apiKey, custom
        })
    }, [value])

    return (
        <>

            <Modal
                title="MODEL SETTING"
                open={open}
                showConfirm={false}
                showClose={false}
                onClose={() => onOpen(false)}
            >
                {
                    loading && (
                        <div className='flex flex-row justify-center'>
                            <Loader2 className="ml-1 rotate" width={16} height={16} />
                        </div>
                    )
                }
                {
                    !loading && (
                        <>
                            <div className="p-1 space-y-1">
                                <h3 className="input-label">MODEL</h3>
                                <Input placeholder={'MODEL NAME'} value={setting.model} onChange={onValueChange.bind(null, 'model')} />
                            </div>
                            <div className="p-1">
                                <h3 className="input-label">API KEY</h3>
                                <Input placeholder={'API KEY'} value={setting.apiKey} onChange={onValueChange.bind(null, 'apiKey')} />
                            </div>
                            <div className="p-1">
                                <h3 className="input-label">BASE URL</h3>
                                <Input placeholder={'https://api.openai.com/v1'} value={setting.baseUrl} onChange={onValueChange.bind(null, 'baseUrl')} />
                            </div>
                        </>

                    )
                }
                <p className=' text-sm'>
                    <b>Notes:  </b>
                    <ol>
                        <li>
                            1. We do not store your API KEY and BASE URL on our server; they are kept in your local storage.
                        </li>
                        <li>
                            2. The API KEY is added to request header, ensuring compatibility with OpenAI&apos;s authentication method.
                        </li>
                        <li>
                            3. Your server must support Cross-Origin Resource Sharing (CORS).
                        </li>
                    </ol>
                </p>
                <div className='p-1 flex flex-row space-x-1 items-center'>
                    <Button onClick={onConfirm}>
                        {t('common.confirm', 'Confirm')}
                    </Button>
                    <Button variant="secondary" onClick={onClear} >
                        {t('common.clear', 'Clear')}
                    </Button>
                    {
                        isEdit && (setting.custom) && (
                            <IconButton className='shrink-0 border-0 text-red-500 h-8 w-8' icon={Trash} onClick={() => onRemove(setting.model)} >

                            </IconButton>
                        )
                    }
                </div>
            </Modal>
        </>

    )
}
