import Util from "../js/util.js";
import SystemDemo from "../js/systemdemo.js";
import { SITE } from "../config/constants";
import images from "./images.js";
import commands from "../writing";
import util from "../js/util.js";
import { SHEET_CHAT_SITE } from 'chat-list/config/site';

/* global wps:false */
var WebNotifycount = 0;

var ribbon = {
  //这个函数在整个wps加载项中是第一个执行的
  OnAddinLoad: function (ribbonUI) {
    if (typeof window.Application.ribbonUI != "object") {
      window.Application.ribbonUI = ribbonUI;
    }

    if (typeof window.Application.Enum != "object") {
      // 如果没有内置枚举值
      window.Application.Enum = Util.WPS_Enum;
    }

    //这几个导出函数是给外部业务系统调用的
    window.openOfficeFileFromSystemDemo = SystemDemo.openOfficeFileFromSystemDemo;
    window.InvokeFromSystemDemo = SystemDemo.InvokeFromSystemDemo;

    window.Application.PluginStorage.setItem("EnableFlag", false); //往PluginStorage中设置一个标记，用于控制两个按钮的置灰
    window.Application.PluginStorage.setItem("ApiEventFlag", false); //往PluginStorage中设置一个标记，用于控制ApiEvent的按钮label
    return true;
  },
  openSidePanel: function (id, url) {
    let taskPaneId = "taskpane_" + id;
    let tsId = window.Application.PluginStorage.getItem(taskPaneId);

    if (!tsId) {
      let tskpane = window.Application.CreateTaskPane(url);
      let id = tskpane.ID;
      window.Application.PluginStorage.setItem(taskPaneId, id);
      tskpane.Visible = true;
    } else {
      let tskpane = window.Application.GetTaskPane(tsId);
      tskpane.Visible = !tskpane.Visible;
      tskpane.Navigate(url); // 确保每次打开时都加载最新的URL
    }
  },
  executeCommand: async function (name) {
    const command = commands[name];
    if (command) {
      await command();
    } else {
      console.error(`Command ${name} not found`);
    }
  },
  OnAction: function (control) {
    const eleId = control.Id;
    const [btn, type, name] = eleId.split("_");
    switch (type) {
      case "agent":
        this.openSidePanel(name, `${SITE}/slide-chat/index.html?agent=${name}`);
        break;
      case "page":
        this.openSidePanel(name, `${SITE}/${name}/index.html`);
        break;
      case "command":
        this.executeCommand(name);
        break;
      case "dev":
        this.openSidePanel(name, `http://localhost:3001/slide-chat/index.html`);
        break;
      default:
        this.openSidePanel(name, `${util.GetUrlPath()}`);
        break;
    }
    return true;
  },

  GetImage: function (control) {
    const eleId = control.Id;
    // const url=`${SITE}/public/${images[eleId]}`;
    // debugger;
    // console.log(util.GetUrlPath()+'/'+images[eleId]);
    const path = images[eleId];
    if(path.startsWith('/')){
      return `${SHEET_CHAT_SITE}${path}`;
    }
    return "public/" + images[eleId];
  },

  OnNewDocumentApiEvent: function (doc) {
    alert("新建文件事件响应，取文件名: " + doc.Name);
  },
};

export default ribbon;
