import React, { useEffect, useState } from 'react';
import { List, ListItem, Modal } from '@chatui/core';

interface IOption {
  label: string;
  value: string;
}

interface ISelectListProps {
  value: string;
  placeholder?: string;
  options: IOption[];
  onChange: (value: string, label: string) => void;
}

export default function SelectList(props: ISelectListProps) {
  const { value = '', placeholder = 'Select', options = [], onChange } = props;
  const [open, setOpen] = useState(false);

  const [current, setCurrent] = useState<IOption>(null);
  function handleClose() {
    setOpen(false);
  }
  const onLngSelect = (item: IOption) => {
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
      const item = options.find((p) => p.value === value);
      setCurrent(item);
    }
  }, [value]);
  return (
    <div className=" w-full">
      <div className="h-8 cursor-pointer Input w-full" onClick={showList}>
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
            label: 'Close',
            onClick: handleClose,
          },
        ]}
      >
        <List className=" max-h-96 overflow-scroll">
          {options.map(({ label, value }) => {
            return (
              <ListItem
                className={`cursor-pointer hover:bg-gray-100 ${
                  current?.value === value ? 'bg-gray-100' : ''
                }`}
                key={value}
                content={label}
                onClick={onLngSelect.bind(this, { label, value })}
              />
            );
          })}
        </List>
      </Modal>
    </div>
  );
}
