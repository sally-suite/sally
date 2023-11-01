import React, { useEffect, useState } from "react";
import Button from "chat-list/components/button";
import { Input } from "@chatui/core";
import openaiLogo from "chat-list/assets/img/openai.png";
import sheetApi from "@api/sheet";
import { toast } from "@chatui/core";
import Loading from "chat-list/components/loading-logo";
import { OPENAI_API_HOST, OPENAI_API_KEY } from "chat-list/config/openai";

export default function Setting() {
  const [openAIKey, setOpenAIKey] = useState("");
  const [openAIHost, setOpenAIHost] = useState("https://api.openai.com");
  const [loading, setLoading] = useState(true);
  const onSetOpenAI = async () => {
    try {
      await sheetApi.setUserProperty(OPENAI_API_KEY, openAIKey);
      await sheetApi.setUserProperty(OPENAI_API_HOST, openAIHost);
      toast.success("Save successfully!");
    } catch (err) {
      toast.fail("Save failed");
    }
  };
  const loadSetting = async () => {
    setLoading(true);
    const openAIKey = await sheetApi.getUserProperty(OPENAI_API_KEY);
    const openAIHost = await sheetApi.getUserProperty(OPENAI_API_HOST);
    setOpenAIKey(openAIKey);
    if (openAIHost) {
      setOpenAIHost(openAIHost);
    }
    setLoading(false);
  };
  useEffect(() => {
    loadSetting();
  }, []);

  if (loading) {
    return <Loading />;
  }
  return (
    <div className=" p-2">
      <div className=" flex justify-center items-center py-7">
        <img className="w-20 h-20" src={openaiLogo} alt="" />
      </div>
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
      <div className=" mt-5">
        <Button
          color="primary"
          block
          action={"setting-submit"}
          onClick={onSetOpenAI}
        >
          Ok
        </Button>
      </div>
    </div>
  );
}
