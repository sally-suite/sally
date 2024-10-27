import { getLocalStore } from 'chat-list/local/local'
import React from 'react'
import CardPapers from 'chat-list/components/card-papers'
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';

export default function SearchPaper() {
    const papers = getLocalStore('paper-list') || [];
    const navigate = useNavigate();

    const onBack = () => {
        // navigate to back
        navigate(-1);
    }
    return (
        <div className='flex flex-col w-full h-screen'>
            <Header title='Python' onBack={onBack} />

            <CardPapers papers={papers} />
        </div>
    )
}
