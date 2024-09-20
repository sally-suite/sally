const pptStructure = {
  slides: [
    {
      id: 'slide1',
      layout: 'TITLE_AND_CONTENT', // 布局类型
      background: {
        color: '#FFFFFF', // 背景颜色
        image: 'url_to_image', // 背景图片URL（可选）
      },
      elements: [
        {
          type: 'title',
          content: '幻灯片标题',
          style: {
            fontSize: 40,
            fontColor: '#000000',
            fontFamily: 'Arial',
            bold: true,
            italic: false,
            underline: false,
          },
          position: {
            x: 1, // 英寸
            y: 0.5, // 英寸
          },
          size: {
            width: 8, // 英寸
            height: 1.5, // 英寸
          },
        },
        {
          type: 'text',
          content: '这是正文内容',
          style: {
            fontSize: 18,
            fontColor: '#333333',
            fontFamily: 'Calibri',
            bullet: true,
          },
          position: {
            x: 0.5,
            y: 2,
          },
          size: {
            width: 9,
            height: 5,
          },
        },
        {
          type: 'image',
          src: 'url_to_image',
          position: {
            x: 1,
            y: 3,
          },
          size: {
            width: 4,
            height: 3,
          },
        },
      ],
    },
    {
      id: 'slide1',
      layout: 'TITLE_AND_CONTENT', // 布局类型
      background: {
        color: '#FFFFFF', // 背景颜色
        image: 'url_to_image', // 背景图片URL（可选）
      },
      elements: [
        {
          type: 'title',
          content: '幻灯片标题',
          style: {
            fontSize: 40,
            fontColor: '#000000',
            fontFamily: 'Arial',
            bold: true,
            italic: false,
            underline: false,
          },
          position: {
            x: 1, // 英寸
            y: 0.5, // 英寸
          },
          size: {
            width: 8, // 英寸
            height: 1.5, // 英寸
          },
        },
        {
          type: 'text',
          content: '这是正文内容',
          style: {
            fontSize: 18,
            fontColor: '#333333',
            fontFamily: 'Calibri',
            bullet: true,
          },
          position: {
            x: 0.5,
            y: 2,
          },
          size: {
            width: 9,
            height: 5,
          },
        },
        {
          type: 'image',
          src: 'url_to_image',
          position: {
            x: 1,
            y: 3,
          },
          size: {
            width: 4,
            height: 3,
          },
        },
      ],
    },
    // 可以添加更多幻灯片...
  ],
  theme: {
    colors: {
      primary: '#4472C4',
      secondary: '#ED7D31',
    },
    fonts: {
      title: 'Arial',
      body: 'Calibri',
    },
  },
  metadata: {
    title: '演示文稿标题',
    subject: '演示文稿主题',
    author: '作者名称',
    company: '公司名称',
  },
};

export default pptStructure;
