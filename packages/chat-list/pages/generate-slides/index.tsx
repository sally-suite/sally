import React from 'react';
import CatalogConfirm from 'chat-list/components/catalog-confirm';
import LicenseSetting from 'chat-list/components/license-setting'
export default function RenderSlide() {

    return (
        <div className='flex flex-col w-full h-screen overflow-hidden'>
            <div className='flex flex-row items-center justify-start pt-2 px-2'>
                <LicenseSetting className="text-sm rounded-sm" />
            </div>
            <div className='flex-1 overflow-hidden'>
                <CatalogConfirm className='' />
            </div>
        </div>

    )
}
