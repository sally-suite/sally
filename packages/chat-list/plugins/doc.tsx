
/**
 * doc（Word 文档）类型的 Agent 插件列表
 * 由 apps/doc 入口在渲染时注入聊天界面。
 */
import Home from './sally-doc';
import Infographic from './infographic';
import Vision from './vision';
import Image from './image';
import Eric from './eric';

export const plugins = [Home, Vision, Image, Infographic, Eric];
