import Button from 'chat-list/components/button';
import { GPT_LIMIT_NUM } from 'chat-list/config/constant';
import { IUserOrderState } from 'chat-list/types/license';
import { absolute } from 'chat-list/utils';
import React from 'react';

export default function BasicVersion({ data }: { data: IUserOrderState }) {
  const gotToBuy = () => {
    window.open(absolute('/#pricing'));
  };
  const gptLeft = GPT_LIMIT_NUM - data.gptLimit;
  return (
    <div className="border-t border-gray-300 pt-4">
      <div className="flex flex-col mb-2">
        <span className="label">Version:</span>
        <span>{data.version}</span>
      </div>
      <div className="flex flex-col mmb-2">
        <span className="label">Free Open AI API Remaining:</span>
        <span>{gptLeft > 0 ? gptLeft : 0}</span>
      </div>
      <p className="my-4">
        {` You are currently using the basic version. If you'd like to upgrade to
        the standard version, please make a purchase.`}
      </p>
      <div className=" mt-5">
        <Button
          color="primary"
          className="btn"
          onClick={gotToBuy}
          action={'purchase'}
        >
          Go To Purchase
        </Button>
      </div>
    </div>
  );
}
