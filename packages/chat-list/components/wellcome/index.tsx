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
            <Icon name='logo' className="mb-8 text-4xl" />
            {/* Introduction text */}
            <div className="text-center mb-8">
                <h1 className="text-4xl font-bold mb-4">Welcome to Sheet™ Chat™</h1>
                <p className="text-gray-600">Sheet™ Chat™ is an Spreadsheet Copilot based on Agents. Let the Agent automate your tasks, dramatically enhancing the efficiency of editing Google Sheets. </p>
                <p className="text-gray-600 mt-2">Now, you can enjoy these services for just <b>$12/year(No GPT service)</b>. </p>
                <p className="text-gray-600 mt-2">Check out more <a target='_blank' rel="noreferrer" className=' text-blue-500' href="https://www.sheet-chat.site/#pricing">Plans & Pricing</a>.</p>
                <p className="text-gray-600 mt-2">You can find more <a target='_blank' rel="noreferrer" className=' text-blue-500' href="https://www.youtube.com/watch?v=TQgIkTNJxpo&list=PLmp7C8iNFkNBQpmjUyVONTUmgg1EaBHTD">Video Tutorials</a>  here.</p>

            </div>

            {/* Start Free Trial button */}
            <button className=" bg-primary text-white px-6 py-3 rounded-full" onClick={onStart}>
                Start Free Trial
            </button>
        </div>
    );
}

export default WelcomePage;
