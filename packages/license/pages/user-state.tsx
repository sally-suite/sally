import React, { useEffect, useState } from "react";
import licensePng from "chat-list/assets/img/license-key.png";
import sheetApi from "@api/sheet";
import { IUserOrderState } from "chat-list/types/license";
import BasicVersion from "../components/BasicVersion";
import StandardVersion from "../components/StandardVersion";
import Loading from "chat-list/components/loading-logo";
export default function Setting() {
  const [userState, setUserState] = useState<IUserOrderState>(null);
  const [loading, setLoading] = useState(true);
  const loadUserState = async () => {
    setLoading(true);
    const user = await sheetApi.checkUser();
    setUserState(user);
    setLoading(false);
  };
  useEffect(() => {
    loadUserState();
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
      <div className="flex justify-center pt-10 pb-10">
        <img className="w-20" src={licensePng} alt="" />
      </div>
      <h3 className="form-title">Profile</h3>
      {userState.state === "free" && <BasicVersion data={userState} />}
      {userState.state === "paid" && <StandardVersion data={userState} />}
    </div>
  );
}
