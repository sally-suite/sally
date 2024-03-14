import React, {
    useState,
    useContext,
} from 'react';
import { ChatContext } from 'chat-list/store/chatContext';
import { UserContext } from 'chat-list/store/userContext'
// import { speechToText } from 'chat-list/service/message';
import { Twitter, Youtube, HelpCircle } from 'lucide-react';
import ModelSelect from 'chat-list/components/model-select';
import { GptModel } from 'chat-list/types/chat';
import Tooltip from 'chat-list/components/tooltip'
import Modal from 'chat-list/components/modal'
import OpenaiSetting from 'chat-list/components/openai-setting'
import GeminiSetting from 'chat-list/components/gemini-setting'

import LicenseSetting from 'chat-list/components/license-setting'
import LanguageSwitch from 'chat-list/components/language-switch'
import { useTranslation } from 'react-i18next';
import { formatNumber, formatNumberWithCommas } from 'chat-list/utils';
import { getLocalStore } from 'chat-list/local/local';
import { USER_SET_OPENAI_API_KEY } from 'chat-list/config/openai';
import { cn } from 'chat-list/lib/utils';
import useLocalStore from 'chat-list/hook/useLocalStore';

// import Icon from '../icon';
export default function index() {
    const { t } = useTranslation('base');

    // const [isAccessoryOpen, setIsAccessoryOpen] = useState(false);
    const { plugin, platform, model, setModel } = useContext(ChatContext);
    const { user, loading: userInfoLoading, points } = useContext(UserContext);
    const { value: haveSetOpenAIKey } = useLocalStore(USER_SET_OPENAI_API_KEY, '')
    const [alert, setAlert] = useState({
        open: false,
        title: '',
        content: null
    })
    // const haveSetOpenAIKey = getLocalStore(USER_SET_OPENAI_API_KEY);
    const onModelChange = (value: GptModel) => {

        if (!haveSetOpenAIKey) {
            //free user ,have key can use gpt-4
            if (user.state == 'free' && value === 'gpt-4') {
                setModel('gpt-3.5-turbo');
                setAlert({
                    open: true,
                    title: '',
                    content: 'Sorry~ The free trial only works with GPT3.5.'
                })
                return;
            }
            // else if (user.state == 'paid') {
            //     if (user.version === 'standard' && value === 'gpt-4') {
            //         setModel('gpt-3.5-turbo');
            //         setAlert({
            //             open: true,
            //             title: 'Alert',
            //             content: (
            //                 <>
            //                     <p>Sorry~ The Standard version only works with GPT3.5.</p>
            //                     <p>Upgrade to the Pro plan to use GPT4. <a target='_blank' rel="noreferrer" href='https://www.sheet-chat.site/#pricing' className='text-primary'>Upgrade</a></p>
            //                 </>
            //             )
            //         })
            //         return;
            //     }
            // }
        }

        // console.log(value)
        setModel(value)
    }
    const onAlertClose = () => {
        setAlert({ open: false, title: '', content: '' })
    }

    return (
        <div className='flex flex-row px-1 pb-1 justify-between items-center text-gray-500'>
            <div className='flex flex-row items-center'>
                <ModelSelect list={plugin?.models || []} value={model} onChange={onModelChange} />
                {
                    model.startsWith('gpt') && (
                        <OpenaiSetting />
                    )
                }
                {
                    model.startsWith('gemini') && (
                        <GeminiSetting />
                    )
                }
                {
                    platform == 'office' && (
                        <LicenseSetting />
                    )
                }
                {/* <LicenseSetting /> */}
            </div>
            <div className='flex flex-row items-center'>
                {
                    !userInfoLoading && (
                        <>
                            {
                                !haveSetOpenAIKey && (
                                    <Tooltip tip={
                                        <div className='flex flex-col justify-center items-center'>
                                            <p>
                                                {
                                                    t('common.remaining_calls', 'Remaining:{num} points', { 'num': formatNumberWithCommas(points) })
                                                }
                                            </p>
                                            {
                                                points < 1000 && (
                                                    <a className='link' target='_blank' rel="noreferrer" href="https://www.sheet-chat.site/#pricing" >
                                                        {
                                                            t('common.plans_pricing', 'Plans & Pricing')
                                                        }
                                                    </a>
                                                )
                                            }

                                        </div>}>
                                        <span className={cn('block text-xs mr-2 rounded-full border px-2', points <= 1000 ? 'border-red-500' : 'border-primary')}>
                                            {formatNumber(points)}
                                        </span>
                                    </Tooltip>
                                )
                            }
                            {
                                user.state == 'free' && (
                                    <Tooltip tip={t('common.sponsor', '')}>
                                        <a target='_blank' rel="noreferrer" href="https://buy.stripe.com/3cs3e32sC1SN2WceUY" >☕</a>
                                    </Tooltip>
                                )
                            }
                        </>
                    )
                }
                {/* {
            !userInfoLoading && user.state === 'paid' && user.gpt === 1 && model == 'gpt-4' && (
              <Tooltip tip={`Remaining: ${Number((GPT4_LIMIT_NUM - gpt4limit).toFixed(0))} GPT4 calls`}>
                <span className=' block text-xs mr-2 rounded-full border px-2'>
                  {Number((GPT4_LIMIT_NUM - gpt4limit).toFixed(0))}
                </span>
              </Tooltip>
            )
          }
          {
            user.state === 'paid' && user.gpt === 1 && model == 'gpt-3.5-turbo' && (
              <Tooltip tip={`Remaining: ${gpt3limit} GPT3.5 calls`}>
                <span className=' block text-xs mr-2 rounded-full border px-2'>
                  {Number((GPT3_LIMIT_NUM - gpt3limit).toFixed(0))}
                </span>
              </Tooltip>
            )
          } */}
                <Tooltip tip={t('common.technical_support', 'Technical Support')}>
                    <a target='_blank' rel="noreferrer" href="https://discord.gg/f9pkwjjH">
                        <HelpCircle width={16} height={16} className="ml-2" />
                    </a>
                </Tooltip>
                <Tooltip tip={t('common.video_tutorials', 'Video Tutorials')}>
                    <a target='_blank' rel="noreferrer" href="https://www.youtube.com/watch?v=TQgIkTNJxpo&list=PLmp7C8iNFkNBQpmjUyVONTUmgg1EaBHTD">
                        <Youtube width={16} height={16} className="ml-2" />
                    </a>
                </Tooltip>
                <Tooltip tip={t('common.follow_sheet_chat', 'Follow Sheet Chat')}>
                    <a target='_blank' rel="noreferrer" href="https://twitter.com/sheetchat_x">
                        <Twitter width={16} height={16} className="ml-2" />
                    </a>
                </Tooltip>
                <Tooltip tip={t('common.change_language', 'Change Language')}>
                    <LanguageSwitch />
                </Tooltip>
            </div>
            <Modal
                open={alert.open}
                title={alert.title}
                onClose={onAlertClose}
                showConfirm={false}
            >
                {alert.content}
            </Modal>
        </div>
    )
}
