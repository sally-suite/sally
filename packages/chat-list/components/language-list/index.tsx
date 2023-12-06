import React, { useEffect, useState } from 'react';
import { Input, List, ListItem, Modal } from '@chatui/core';

import { LANGUAGE_MAP } from 'chat-list/data/translate/languages';
import { ILangItem } from 'chat-list/types/translate';

interface LanguageListProps {
  languages?: ILangItem[];
  value: string;
  placeholder?: string;
  onChange: (value: string, text: string) => void;
}

export default function LanguageList(props: LanguageListProps) {
  const { value = '', languages = LANGUAGE_MAP, placeholder = 'Select language', onChange } = props;
  const [open, setOpen] = useState(false);

  const [current, setCurrent] = useState<ILangItem>(null);
  function handleClose() {
    setOpen(false);
  }
  const onLngSelect = (item: ILangItem) => {
    setCurrent(item);
    setOpen(false);
    if (onChange) {
      onChange(item.value, item.text);
    }
  };
  const showList = () => {
    setOpen(true);
  };
  useEffect(() => {
    if (value) {
      const item = languages.find((p) => p.value === value);
      setCurrent(item);
    }
  }, [value]);
  return (
    <div>
      <div className="h-8 cursor-pointer Input whitespace-nowrap" onClick={showList}>
        {!current && <span className=" text-gray-300">{placeholder}</span>}
        {current && current.text}
      </div>
      <Modal
        active={open}
        title="Select Languate"
        showClose={false}
        onClose={handleClose}
        actions={[
          {
            label: 'Close',
            onClick: handleClose,
          },
        ]}
      >
        <List className=" max-h-96 overflow-scroll">
          {languages.map((lng) => {
            return (
              <ListItem
                className={`cursor-pointer hover:bg-gray-100 ${current?.value === lng.value ? 'bg-gray-100' : ''
                  }`}
                key={lng.text}
                content={lng.text}
                onClick={onLngSelect.bind(this, lng)}
              />
            );
          })}
        </List>
      </Modal>
    </div>
  );
}
