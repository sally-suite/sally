import React from 'react';
import ModelSelect from 'chat-list/components/model-select/selector';
import Tooltip from 'chat-list/components/tooltip';
import LicenseSetting from 'chat-list/components/license-setting';
import LanguageSwitch from 'chat-list/components/language-switch';
import { useTranslation } from 'react-i18next';
import ModelConfig from 'chat-list/components/model-config';
import { useSiteConfig } from 'chat-list/store/siteConfig';

export default function index() {
    const { t } = useTranslation('base');
    const { siteConfig } = useSiteConfig();
    const modelSelectDisabled = siteConfig.allowModelSelect === false;
    const modelConfigDisabled = siteConfig.allowModelConfig === false;

    return (
        <div className='flex flex-row px-1 pb-1 justify-between items-center text-gray-500'>
            <div className='flex flex-row items-center space-x-1'>
                <div
                    className={modelSelectDisabled ? "opacity-60 cursor-not-allowed" : ""}
                    onClickCapture={(e) => {
                        if (modelSelectDisabled) {
                            e.preventDefault();
                            e.stopPropagation();
                        }
                    }}
                >
                    <ModelSelect />
                </div>
                <div
                    className={modelConfigDisabled ? "opacity-60 cursor-not-allowed" : ""}
                    onClickCapture={(e) => {
                        if (modelConfigDisabled) {
                            e.preventDefault();
                            e.stopPropagation();
                        }
                    }}
                >
                    <ModelConfig />
                </div>
            </div>
            <div className='flex flex-row items-center'>
                {
                    siteConfig.allowRegister&&(
                        <LicenseSetting />
                    )
                }
               
                <Tooltip tip={t('common.change_language', 'Change Language')}>
                    <LanguageSwitch />
                </Tooltip>
            </div>
        </div>
    );
}
