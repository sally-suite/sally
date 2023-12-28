import React, { useEffect, useState } from "react";
import Button from "chat-list/components/button";
import { Input, RadioGroup } from "@chatui/core";
import openaiLogo from "chat-list/assets/img/openai.png";
import userApi from "@api/user";

import { toast } from "@chatui/core";
// import Loading from "chat-list/components/loading-logo";
import { USER_SET_OPENAI_API_KEY, USER_SET_AI_MODEL } from "chat-list/config/openai";
import { setLocalStore } from 'chat-list/local/local'
export default function Setting() {
  const [openAIKey, setOpenAIKey] = useState("");
  const [model, setModel] = useState('gpt-3.5-turbo');
  const [openAIHost, setOpenAIHost] = useState("https://api.openai.com");
  const [loading, setLoading] = useState(true);
  const onSetOpenAI = async () => {
    try {
      await userApi.setUserProperty(USER_SET_OPENAI_API_KEY, openAIKey || '');
      // await sheetApi.setUserProperty(OPENAI_API_HOST, openAIHost);
      await userApi.setUserProperty(USER_SET_AI_MODEL, model || 'gpt-3.5-turbo');
      setLocalStore(USER_SET_AI_MODEL, model);
      toast.success("Save successfully!");
    } catch (err) {
      toast.fail("Save failed");
    }
  };
  const onClear = async () => {
    try {
      await userApi.setUserProperty(USER_SET_OPENAI_API_KEY, '');
      // await sheetApi.setUserProperty(OPENAI_API_HOST, '');
      await userApi.setUserProperty(USER_SET_AI_MODEL, '');
      setLocalStore(USER_SET_AI_MODEL, '');
      setOpenAIKey('')
      toast.success("Clear successfully!");
    } catch (err) {
      toast.fail("Clear failed");
    }
  }
  const onModelChange = (value: string) => {
    setModel(value);
  }
  const loadSetting = async () => {
    setLoading(true);
    const openAIKey = await userApi.getUserProperty(USER_SET_OPENAI_API_KEY);
    const model = await userApi.getUserProperty(USER_SET_AI_MODEL);
    setOpenAIKey(openAIKey || '');
    setModel(model || 'gpt-3.5-turbo');
    setLoading(false);
  };

  useEffect(() => {
    loadSetting();
  }, []);

  useEffect(() => {
    if (!loading) {
      const loading = document.getElementById('loading');
      if (loading) {
        loading.remove();
      }
    }
  }, [loading]);


  if (loading) {
    return null;
  }


  return (
    <div className=" p-2">
      <div className=" flex justify-center items-center py-7">
        <img className="w-20 h-20" src={openaiLogo} alt="" />
      </div>
      <h3 className="label">Model</h3>
      <RadioGroup
        value={model}
        options={[
          { label: 'gpt-3.5-turbo', value: 'gpt-3.5-turbo' },
          { label: 'gpt-4', value: 'gpt-4' },
        ]}
        onChange={onModelChange}
      />
      <h3 className="label">OpenAI Key</h3>
      <Input
        rows={3}
        autoSize
        value={openAIKey}
        onChange={(val) => setOpenAIKey(val)}
        placeholder="Please input OpenAI Key"
      />
      {/* <h3 className="label">OpenAI Host</h3>
      <Input
        value={openAIHost}
        onChange={(val) => setOpenAIHost(val)}
        placeholder="Please input OpenAI Host"
      /> */}
      <p className="p-1 mt-4 ">
        If you already have an OpenAI Key, you can set it up here, or go to <a
          className=" text-blue-700"
          target="_blank"
          href="https://platform.openai.com/account/api-keys"
        >
          Open AI
        </a> to get your key.
      </p>
      <p>
        If you don't have one, you can <a target="_blank" className=" text-blue-700" href="https://www.sheet-chat.site/#pricing">Purchase</a> our GPT services.
      </p>
      <div className="flex flex-row mt-5 justify-start">
        <Button
          color="primary"
          action={"setting-submit"}
          onClick={onSetOpenAI}
        >
          Ok
        </Button>
        <Button
          className=" ml-2"
          action={"setting-clear"}
          onClick={onClear}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
