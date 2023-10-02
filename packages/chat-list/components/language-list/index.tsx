import React, { useEffect, useState } from "react";
import { Input, List, ListItem, Modal } from "@chatui/core";

import { LANGUAGE_MAP } from "chat-list/data/translate/languages";
import { ILanguage } from "chat-list/types/translate";

interface LanguageListProps {
  value: string;
  placeholder?: string;
  onChange: (value: string, text: string) => void;
}

export default function LanguageList(props: LanguageListProps) {
  const { value = "", placeholder = "Select language", onChange } = props;
  const [open, setOpen] = useState(false);

  const [current, setCurrent] = useState<ILanguage>(null);
  function handleClose() {
    setOpen(false);
  }
  const onLngSelect = (item: ILanguage) => {
    setCurrent(item);
    setOpen(false);
    if (onChange) {
      onChange(item.val, item.text);
    }
  };
  const showList = () => {
    setOpen(true);
  };
  useEffect(() => {
    if (value) {
      const item = LANGUAGE_MAP.find((p) => p.val === value);
      setCurrent(item);
    }
  }, [value]);
  return (
    <div>
      <div className="h-8 cursor-pointer Input" onClick={showList}>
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
            label: "Close",
            onClick: handleClose,
          },
        ]}
      >
        <List className=" max-h-96 overflow-scroll">
          {LANGUAGE_MAP.map((lng) => {
            return (
              <ListItem
                className={`cursor-pointer hover:bg-gray-100 ${
                  current?.val === lng.val ? "bg-gray-100" : ""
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
