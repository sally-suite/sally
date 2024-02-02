import React, { useEffect, useState } from "react";
import Modal from 'chat-list/components/modal'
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
      <div className="input" onClick={showList}>
        {!current && <span className=" text-gray-300">{placeholder}</span>}
        {current && current.label}
      </div>
      <Modal
        open={open}
        title="Select Tone"
        showClose={true}
        onClose={handleClose}
        showConfirm={false}
      >
        <div className=" max-h-96 overflow-scroll">
          {TRANSLATE_STYLE.map((item) => {
            return (
              <div
                className={`list-item ${current?.value === item.value ? "selected" : ""
                  }`}
                key={item.value}
                onClick={onLngSelect.bind(this, item)}
              >
                {item.label}
              </div>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}
