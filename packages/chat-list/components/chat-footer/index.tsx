import React, {
    useState,
    useContext,
} from 'react';
import { ChatContext } from 'chat-list/store/chatContext';
import { UserContext } from 'chat-list/store/userContext'
// import { speechToText } from 'chat-list/service/message';
import ModelSelect from 'chat-list/components/model-select';
import { GptModel } from 'chat-list/types/chat';
import Tooltip from 'chat-list/components/tooltip'
import Modal from 'chat-list/components/modal'
import GeminiSetting from 'chat-list/components/gemini-setting'

import LicenseSetting from 'chat-list/components/license-setting'
import LanguageSwitch from 'chat-list/components/language-switch'
import { useTranslation } from 'react-i18next';
import PriceCard from 'chat-list/components/price-card'
import Loading from '../loading';
import { Headphones } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
// import Icon from '../icon';
export default function index() {
    const { t, i18n } = useTranslation('base');
    const navigate = useNavigate();
    // const [isAccessoryOpen, setIsAccessoryOpen] = useState(false);
    const { plugin, platform, model, setModel, setPlugin, provider, setProvider } = useContext(ChatContext);
    const { user, loading: userInfoLoading, points } = useContext(UserContext);
    const [alert, setAlert] = useState({
        open: false,
        title: '',
        content: null
    })
    // const haveSetOpenAIKey = getLocalStore(USER_SET_OPENAI_API_KEY);
    const onModelChange = (value: GptModel, provider: string) => {

        // if (!haveSetOpenAIKey) {
        //free user ,have key can use gpt-4
        // if (user.state == 'free' && value === 'gpt-4') {
        //     setModel('gpt-3.5-turbo');
        //     setAlert({
        //         open: true,
        //         title: '',
        //         content: 'Sorry~ The free trial only works with GPT3.5.'
        //     })
        //     return;
        // }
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
        // }

        // console.log(value)
        setModel(value)
        setProvider(provider)
    }
    const onAlertClose = () => {
        setAlert({ open: false, title: '', content: '' })
    }
    const onFeedback = () => {
        navigate(`/eric`)
    }
    return (
        <div className='flex flex-row px-1 pb-1 justify-between items-center text-gray-500'>
            <div className='flex flex-row items-center'>
                <ModelSelect value={model} provider={provider} onChange={onModelChange} />
                {/* {
                    model.startsWith('gpt') && (
                        <OpenaiSetting />
                    )
                } */}
                {
                    model.startsWith('gemini') && (
                        <GeminiSetting />
                    )
                }
                {/* {
                    (platform === 'office' || platform == 'chrome' || process.env.NODE_ENV === "development") && (
                        <LicenseSetting />
                    )
                } */}

            </div>
            <div className='flex flex-row items-center'>
                {
                    userInfoLoading && (
                        <Loading className='h-6 w-6' />
                    )
                }
                {
                    (!userInfoLoading && user.isAuthenticated) ? (
                        <PriceCard />
                    ) : null
                }
                {
                    !userInfoLoading && !user.isAuthenticated && (platform === 'office' || platform == 'chrome' || process.env.NODE_ENV === "development") && (
                        <LicenseSetting />
                    )
                }
                {/* {
                    !userInfoLoading && (
                        <>

                            {
                                user.state == 'free' && t('common.sponsor', '') && (
                                    <Tooltip tip={t('common.sponsor', '')}>
                                        <a target='_blank' rel="noreferrer" className=' cursor-pointer ml-2' href="https://buy.stripe.com/5kA3e3aZ88hbgN2006" >🍔</a>
                                    </Tooltip>
                                )
                            }
                        </>
                    )
                } */}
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
                {/* {
                    i18n.resolvedLanguage !== 'zh' && (
                        <>
                            <Tooltip tip={t('common.technical_support', 'Technical Support')}>
                                <a target='_blank' rel="noreferrer" href="https://forms.gle/nFkrc4wQ7wWPWCup9">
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
                        </>
                    )
                } */}
                <Tooltip tip={t('common.technical_support', 'Technical Support')}>
                    <div onClick={onFeedback}>
                        <Headphones width={16} height={16} className="ml-2" />
                    </div>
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
