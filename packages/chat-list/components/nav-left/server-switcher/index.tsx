/**
 * 企业端切换器的非移动端占位实现。
 *
 * nav-left/index.enter.tsx 是**共享**组件（enter / desk / mobile 都会构建它），
 * 所以这里必须存在一个默认导出；桌面与网页版有自己的登录入口，
 * 不需要（也不该）出现多企业端切换器，直接渲染 null。
 * 移动端实现见同目录 index.mobile.tsx。
 */
import React from 'react';

const ServerSwitcher = () => null;

export default ServerSwitcher;
