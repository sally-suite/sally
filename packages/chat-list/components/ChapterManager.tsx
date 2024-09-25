import React, { useState } from 'react';
import DraggableList from './DraggableList';
import { Button } from "chat-list/components/ui/button";
import { PlusCircle, Check } from "lucide-react";

interface Chapter {
  id: string;
  content: string;
}

const ChapterManager: React.FC = () => {
  const [chapters, setChapters] = useState<Chapter[]>([
    { id: '1', content: '第一章' },
    { id: '2', content: '第二章' },
    { id: '3', content: '第三章' },
  ]);

  const handleChange = (newChapters: Chapter[]) => {
    setChapters(newChapters);
  };

  const addNewChapter = () => {
    const newChapter: Chapter = {
      id: Date.now().toString(),
      content: `第${chapters.length + 1}章`,
    };
    setChapters([...chapters, newChapter]);
  };

  const handleConfirm = () => {
    // 这里可以添加确认逻辑，比如保存到后端
    console.log('确认章节列表:', chapters);
    // 可以在这里调用API或执行其他操作
  };

  return (
    <div className="w-full max-w-2xl mx-auto p-4 bg-white rounded-lg shadow-md">
      <h2 className="text-2xl font-bold mb-4">章节管理</h2>
      <DraggableList items={chapters} onChange={handleChange} />
      <div className="mt-4 flex justify-between">
        <Button onClick={addNewChapter} className="flex items-center">
          <PlusCircle className="mr-2 h-4 w-4" />
          添加新章节
        </Button>
        <Button onClick={handleConfirm} className="flex items-center bg-green-500 hover:bg-green-600">
          <Check className="mr-2 h-4 w-4" />
          确认
        </Button>
      </div>
    </div>
  );
};

export default ChapterManager;