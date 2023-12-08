import React, { useEffect } from 'react';
import Icon from 'chat-list/components/icon'; // 替换为你的Logo图片路径

interface IWelcomePageProps {
    onStart: () => void;
}

const WelcomePage = ({ onStart }: IWelcomePageProps) => {
    useEffect(() => {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.remove();
        }
    }, []);
    return (
        <div className="flex flex-col items-center justify-center h-screen p-2">
            {/* Logo at the top */}
            <Icon name='logo' className="mb-4 text-4xl" />
            {/* Introduction text */}
            <div className="text-center mb-8">
                <h1 className="text-3xl font-bold mb-4">Welcome to Sheet™ Chat™</h1>
                <p className="text-gray-600">Sheet™ Chat™ is a Spreadsheet Copilot based on Agents. Let the Agent automate your tasks, dramatically enhancing the efficiency of editing Google Sheets. You can find more <a target='_blank' rel="noreferrer" className=' text-blue-500' href="https://www.youtube.com/watch?v=TQgIkTNJxpo&list=PLmp7C8iNFkNBQpmjUyVONTUmgg1EaBHTD">Video Tutorials</a>  here.</p>
                <p className="text-gray-600 mt-2">Now, you can enjoy these services for just <a target='_blank' rel="noreferrer" className=' text-blue-500 underline' href="https://www.sheet-chat.site/#pricing">$12/Year(No GPT Service)</a>.  </p>
                <p className="text-gray-600 mt-2">
                    Or you can participate in the <a target='_blank' rel="noreferrer" className=' text-blue-500 underline' href="https://forms.gle/PaP6jmJJvewdnVdb7">Share for <b>$1/Year(No GPT Service)</b></a> campaign!
                </p>
            </div>

            {/* Start Free Trial button */}
            <button className=" bg-primary text-white px-6 py-3 rounded-full" onClick={onStart}>
                Start Free Trial
            </button>
        </div>
    );
}

export default WelcomePage;
