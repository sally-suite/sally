import React from 'react';
import { createRoot } from 'react-dom/client';
import SlideApiTester from 'chat-list/components/slide-api-tester';
import { attachSlideApiTestGlobals } from 'chat-list/components/slide-api-tester/slide-api-test-runner';
import slideApi from '@api/slide';
import 'chat-list/components/icon/svg-icons-register';
import 'chat-list/assets/css/global.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/chatui-theme.less';
import 'chat-list/assets/css/markdown.less';

attachSlideApiTestGlobals(slideApi);

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <SlideApiTester />
    </React.StrictMode>
  );
}
