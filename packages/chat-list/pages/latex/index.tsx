import React, { useState } from 'react';
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import CardLatexToWord from 'chat-list/components/card-latex-to-word'

export default function SearchPaper(props: { hideBack?: boolean }) {
    const { hideBack } = props;
    const [displayBack, setDisplayBack] = useState(!hideBack);
    const navigate = useNavigate();

    const onBack = () => {
        // navigate to back
        navigate(-1);
    };

    return (
        <div className='flex flex-col w-full h-screen'>
            <Header title={"LaTeX to Word"} onBack={displayBack ? onBack : null} />
            <CardLatexToWord />
        </div>
    );
}
