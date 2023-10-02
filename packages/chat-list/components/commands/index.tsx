import React, { useContext, useEffect, useState } from "react";

// import { ACTIONS } from 'chat-list/config/commands';
import { ChatContext } from "chat-list/store/chatContext";
import { List, ListItem } from "@chatui/core";
import { matchTextWithWeight } from "chat-list/utils/search";

interface ICommandsProps {
  input: string;
  visible: boolean;
  onSelect: (command: string) => void;
  className: string;
  style: React.CSSProperties;
}

export default React.memo(function Commands(props: ICommandsProps) {
  const { input, visible, onSelect, className = "", style = {} } = props;
  const { plugins } = useContext(ChatContext);
  const [list, setList] = useState(plugins);
  const [home, setHome] = useState(plugins.find((p) => p.action === "/"));
  const onSelectCommand = (cmd: string) => {
    if (onSelect) {
      onSelect(cmd);
    }
  };
  useEffect(() => {
    const ls = plugins.filter((p) => {
      if (!input) {
        return false;
      }
      const { weight, match } = matchTextWithWeight(p.action, input);
      if (match) {
        return true;
      }
      return false;
    });
    setList(ls);
  }, [input]);

  if (!visible) {
    return null;
  }

  return (
    <div
      className={`markdown ml-3 mr-3 shadow shadow-gray-500 rounded overflow-hidden ${className}`}
      style={{
        width: "auto",
        margin: "0 12px 0 12px",
        ...style,
      }}
    >
      <List>
        {!home && (
          <ListItem
            className=" cursor-pointer hover:bg-gray-100 p-1"
            key={"/"}
            content={
              <>
                <code>/</code>
                <span className="ml-2">Chat with GPT3.5</span>
              </>
            }
            onClick={onSelectCommand.bind(this, "/")}
          />
        )}

        {list.map((item) => {
          return (
            <ListItem
              className={`flex flex-row cursor-pointer hover:bg-gray-100 p-1 ${
                list.length == 1 ? "bg-gray-200" : ""
              }`}
              key={item.action}
              content={
                <>
                  <code>{item.action}</code>
                  <span className="ml-2">{item.description}</span>
                </>
              }
              onClick={onSelectCommand.bind(this, item.action)}
            />
          );
        })}
      </List>
    </div>
  );
});
