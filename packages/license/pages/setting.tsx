import React, { useState } from "react";
import Button from "chat-list/components/button";
import { Input } from "@chatui/core";
import licensePng from "chat-list/assets/img/license-key.png";

export default function Setting() {
  const [value1, setValue1] = useState("");
  const [value2, setValue2] = useState("");
  const [value3, setValue3] = useState("");
  const [value4, setValue4] = useState("");

  return (
    <div className=" p-2">
      <div className="flex justify-center pt-10 pb-10">
        <img className="w-20" src={licensePng} alt="" srcset="" />
      </div>
      <h3 className="label">Licnese Key</h3>
      <p className=" pt-1 pb-1">
        Enter the license activation key from purchase email. Please check spam
        folder. If you run into any activation issues, please contact our
        support team email:{" "}
        <a
          href="mailto:sheet.chat.service@gmail.com"
          className=" text-blue-600 underline"
        >
          sheet.chat.service@gmail.com
        </a>{" "}
        .
      </p>
      <div className="mt-3">
        <Input
          rows={3}
          value={value2}
          onChange={(val) => setValue2(val)}
          placeholder="Please input License Key"
        />
      </div>
      <div className=" mt-5">
        <Button color="primary" block action={"setting-submit"}>
          Activate
        </Button>
      </div>
    </div>
  );
}
