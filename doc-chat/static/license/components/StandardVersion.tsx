import { IUserOrderState } from 'chat-list/types/license';
import React from 'react';

export default function BasicVersion({ data }: { data: IUserOrderState }) {
  return (
    <div className="border-t border-gray-300 pt-4">
      <div className="flex flex-col mb-2">
        <span className="label">Version:</span>
        <span>{data.version}</span>
      </div>
      <div className="flex flex-col mb-2">
        <span className="label">GPT Service:</span>
        <span>{data.gpt == 0 ? 'not purchased' : 'purchased'}</span>
      </div>
      <div className="flex flex-col mb-2">
        <span className="label">Expiration Date:</span>
        <span>{new Date(data.exp).toLocaleDateString()}</span>
      </div>
      <p className="my-4">
        Thank you for using this product. If you have any questions, feel free
        to reach out to the following email for support:
        <br />
        <a className=" text-blue-500" href="mailto:sheet.chat.service@gmail.com">
          sheet.chat.service@gmail.com
        </a>
      </p>
    </div>
  );
}
