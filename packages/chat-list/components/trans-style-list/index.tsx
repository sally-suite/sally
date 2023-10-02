import React, { useEffect, useState } from "react";
import { List, ListItem, Modal } from "@chatui/core";

import { TRANSLATE_STYLE } from "chat-list/data/translate/languages";
import { ITransStyle } from "chat-list/types/translate";

interface ITransStyleProps {
  value: string;
  placeholder?: string;
  onChange: (value: string, text: string) => void;
}

export default function TranslateStyle(props: ITransStyleProps) {
  const { value = "Formal", placeholder = "Select Style", onChange } = props;
  const [open, setOpen] = useState(false);

  const [current, setCurrent] = useState<ITransStyle>(null);
  function handleClose() {
    setOpen(false);
  }
  const onLngSelect = (item: ITransStyle) => {
    setCurrent(item);
    setOpen(false);
    if (onChange) {
      onChange(item.value, item.label);
    }
  };
  const showList = () => {
    setOpen(true);
  };
  useEffect(() => {
    if (value) {
      const item = TRANSLATE_STYLE.find((p) => p.value === value);
      setCurrent(item);
    }
  }, [value]);
  return (
    <div>
      <div className="h-8 cursor-pointer Input" onClick={showList}>
        {!current && <span className=" text-gray-300">{placeholder}</span>}
        {current && current.label}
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
          {TRANSLATE_STYLE.map((item) => {
            return (
              <ListItem
                className={`cursor-pointer hover:bg-gray-100 ${
                  current?.value === item.value ? "bg-gray-100" : ""
                }`}
                key={item.value}
                content={item.label}
                onClick={onLngSelect.bind(this, item)}
              />
            );
          })}
        </List>
      </Modal>
    </div>
  );
}
