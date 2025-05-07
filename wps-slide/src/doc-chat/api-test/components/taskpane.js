import React, { Component } from 'react';
import './dialog.css';
import axios from 'axios';


class Taskpane extends Component {

  componentDidMount() {
    axios.get('/.debugTemp/NotifyDemoUrl').then((res) => {
      const { setDemoSpan } = this.props;
      setDemoSpan(res.data);
    });
  }

  onDockLeft = () => {
    const { dockLeft } = this.props;
    dockLeft();
  }

  onDockRight = () => {
    const { dockRight } = this.props;
    dockRight();
  }
  onHideTaskPane = () => {
    const { hideTaskPane } = this.props;
    hideTaskPane();
  }
  onAddString = () => {
    const { addString } = this.props;
    addString();
  }
  onGetDocName = () => {
    const { getDocName } = this.props;
    getDocName();
  }
  onOpenWeb = () => {
    const { openWeb } = this.props;
    openWeb();
  }

  render() {
    const { docName, demoSpan } = this.props;

    return (
      <div >
          这是一个网页，按<span className="debug">"F12"</span>可以打开调试器。
      </div>
    )
  }
}


export default  Taskpane
