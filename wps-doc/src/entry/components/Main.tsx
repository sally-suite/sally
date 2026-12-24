import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import React from 'react';
import docApi from '@api/doc';
import ribbon from './ribbon';
import prompts from '../writing';
import LicenseSetting from 'chat-list/components/license-setting';

// Mock document service for demonstration
const mockDocService = docApi;

export default function DocServiceTestPanel() {
  const [docService] = useState(mockDocService);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("insertText");

  // Run a function and handle result/error
  const runApi = async (apiFunction, ...args) => {
    console.log("Running API function:");
    setError("");
    try {
      const result = await apiFunction(...args);
      setResult(JSON.stringify(result || "Success", null, 2));
    } catch (err) {
      setError(err.message || "An error occurred");
    }
  };

  const excuteCommand = async () => {
    console.log("Running command:" + command);
    await ribbon.executeCommand(command)
  }


  const registSelectChangeEvent = (event) => {
    docApi.registSelectEvent((text)=>{
      setResult(text);
    })
  }


  // State for various API inputs
  const [tableData, setTableData] = useState("1,2,3\n4,5,6\n7,8,9");
  const [tableOptions, setTableOptions] = useState({
    headerRowColor: "#f0f0f0",
    headerFontColor: "#333333",
    firstRowColor: "#ffffff",
    secondRowColor: "#f9f9f9",
    footerRowColor: "#e0e0e0",
    borderColor: "#cccccc",
    rowFontColor: "#000000",
    theme: "default",
    active: true
  });

  const [textInput, setTextInput] = useState("Sample text to insert");
  const [textOptions, setTextOptions] = useState({
    type: "text",
    position: "End"
  });

  const [footnote, setFootnote] = useState({
    authors: [{ lastName: "Smith", initials: "J.D." }],
    year: 2025,
    title: "Sample footnote title",
    url: "https://example.com",
    journal: { name: "Journal Name", volume: "15", pages: "120-135" }
  });

  const [imageInfo, setImageInfo] = useState({
    base64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    width: 300,
    height: 200,
    altTitle: "Sample image",
    altDescription: "A description of the sample image",
    position: "After"
  });

  const [titleInfo, setTitleInfo] = useState({
    title: "Sample Title",
    headingLevel: 1
  });

  const [paragraphText, setParagraphText] = useState("Sample paragraph text");

  const [dialogInfo, setDialogInfo] = useState({
    url: "https://example.com/dialog",
    options: { width: 600, height: 400 }
  });

  const [scriptText, setScriptText] = useState("console.log('Hello, world!');");

  const [sidePanelInfo, setSidePanelInfo] = useState({
    name: "TestPanel",
    type: "info"
  });

  const [command, setCommand] = useState("");

  // Styling classes for consistent look
  const cardStyle = "border border-gray-200 rounded-lg shadow-sm mb-6";
  const cardHeaderStyle = "px-6 py-4 border-b border-gray-200";
  const cardTitleStyle = "text-xl font-semibold text-gray-800";
  const cardDescriptionStyle = "text-sm text-gray-600 mt-1";
  const cardContentStyle = "p-6";
  const cardFooterStyle = "px-6 py-4 bg-gray-50 border-t border-gray-200";
  const buttonStyle = "px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors";
  const inputStyle = "w-full p-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500";
  const selectStyle = "w-full p-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500";
  const textareaStyle = "w-full p-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelStyle = "block text-sm font-medium text-gray-700 mb-1";
  const tabsStyle = "flex border-b border-gray-200 mb-6";
  const tabStyle = "px-4 py-2 mr-2 cursor-pointer";
  const activeTabStyle = "px-4 py-2 mr-2 cursor-pointer border-b-2 border-blue-600 text-blue-600 font-medium";

  useEffect(() => {
    const loading = document.getElementById('loading');
    if (loading) {
      loading.remove();
    }
  }, []);

  return (
    <div className="w-full max-w-6xl mx-auto p-4">
      <LicenseSetting />
      <div className={cardHeaderStyle}>
        <h1 className={cardTitleStyle}>Document Service API Tester</h1>
        <p className={cardDescriptionStyle}>Test all DocService APIs with this interface</p>
      </div>

      <div>
        <div className={tabsStyle}>
          <button
            className={activeTab === "insertText" ? activeTabStyle : tabStyle}
            onClick={() => setActiveTab("insertText")}
          >
            Text Operations
          </button>
          <button
            className={activeTab === "tableImage" ? activeTabStyle : tabStyle}
            onClick={() => setActiveTab("tableImage")}
          >
            Tables & Images
          </button>
          <button
            className={activeTab === "documentInfo" ? activeTabStyle : tabStyle}
            onClick={() => setActiveTab("documentInfo")}
          >
            Document Info
          </button>
          <button
            className={activeTab === "advanced" ? activeTabStyle : tabStyle}
            onClick={() => setActiveTab("advanced")}
          >
            Advanced
          </button>
          <button
            className={activeTab === "commands" ? activeTabStyle : tabStyle}
            onClick={() => setActiveTab("commands")}
          >
            Commands
          </button>
        </div>

        {activeTab === "insertText" && (
          <div className="space-y-6">
            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Insert Text</h2>
              </div>
              <div className={cardContentStyle + " space-y-4"}>
                <div>
                  <label htmlFor="textInput" className={labelStyle}>Text Content</label>
                  <textarea
                    id="textInput"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    rows={3}
                    className={textareaStyle}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={labelStyle}>Type</label>
                    <select
                      value={textOptions.type}
                      className={selectStyle}
                      onChange={(e) => setTextOptions({ ...textOptions, type: e.target.value })}
                    >
                      <option value="text">Text</option>
                      <option value="html">HTML</option>
                      <option value="title">Title</option>
                      <option value="paragraph">Paragraph</option>
                      <option value="markdown">Markdown</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelStyle}>Position</label>
                    <select
                      value={textOptions.position}
                      className={selectStyle}
                      onChange={(e) => setTextOptions({ ...textOptions, position: e.target.value })}
                    >
                      <option value="End">End</option>
                      <option value="After">After</option>
                      <option value="Replace">Replace</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className={cardFooterStyle}>
                <button
                  className={buttonStyle}
                  onClick={() => runApi(docService.insertText, textInput, textOptions)}
                >
                  Insert Text
                </button>
              </div>
            </div>

            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Insert Title</h2>
              </div>
              <div className={cardContentStyle + " grid grid-cols-2 gap-4"}>
                <div>
                  <label htmlFor="titleText" className={labelStyle}>Title Text</label>
                  <input
                    id="titleText"
                    type="text"
                    value={titleInfo.title}
                    className={inputStyle}
                    onChange={(e) => setTitleInfo({ ...titleInfo, title: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="headingLevel" className={labelStyle}>Heading Level (1-6)</label>
                  <select
                    value={titleInfo.headingLevel.toString()}
                    className={selectStyle}
                    onChange={(e) => setTitleInfo({ ...titleInfo, headingLevel: parseInt(e.target.value) })}
                  >
                    {[1, 2, 3, 4, 5, 6].map(level => (
                      <option key={level} value={level.toString()}>H{level}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className={cardFooterStyle}>
                <button
                  className={buttonStyle}
                  onClick={() => runApi(docService.insertTitle, titleInfo.title, titleInfo.headingLevel)}
                >
                  Insert Title
                </button>
              </div>
            </div>

            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Insert Paragraph</h2>
              </div>
              <div className={cardContentStyle}>
                <label htmlFor="paragraphText" className={labelStyle}>Paragraph Text</label>
                <textarea
                  id="paragraphText"
                  value={paragraphText}
                  onChange={(e) => setParagraphText(e.target.value)}
                  rows={3}
                  className={textareaStyle}
                />
              </div>
              <div className={cardFooterStyle}>
                <button
                  className={buttonStyle}
                  onClick={() => runApi(docService.insertParagraph, paragraphText)}
                >
                  Insert Paragraph
                </button>
              </div>
            </div>

            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Text Utilities</h2>
              </div>
              <div className={cardContentStyle + " grid grid-cols-2 gap-4"}>
                <button
                  className={buttonStyle}
                  onClick={() => runApi(docService.removeLineBreaks)}
                >
                  Remove Line Breaks
                </button>
                <button
                  className={buttonStyle}
                  onClick={() => runApi(docService.deselect)}
                >
                  Deselect
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "tableImage" && (
          <div className="space-y-6">
            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Insert Table</h2>
              </div>
              <div className={cardContentStyle + " space-y-4"}>
                <div>
                  <label htmlFor="tableData" className={labelStyle}>Table Data (CSV format)</label>
                  <textarea
                    id="tableData"
                    value={tableData}
                    onChange={(e) => setTableData(e.target.value)}
                    rows={5}
                    className={textareaStyle + " font-mono"}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="headerRowColor" className={labelStyle}>Header Row Color</label>
                    <input
                      id="headerRowColor"
                      type="color"
                      value={tableOptions.headerRowColor}
                      className={inputStyle}
                      onChange={(e) => setTableOptions({ ...tableOptions, headerRowColor: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="headerFontColor" className={labelStyle}>Header Font Color</label>
                    <input
                      id="headerFontColor"
                      type="color"
                      value={tableOptions.headerFontColor}
                      className={inputStyle}
                      onChange={(e) => setTableOptions({ ...tableOptions, headerFontColor: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="firstRowColor" className={labelStyle}>First Row Color</label>
                    <input
                      id="firstRowColor"
                      type="color"
                      value={tableOptions.firstRowColor}
                      className={inputStyle}
                      onChange={(e) => setTableOptions({ ...tableOptions, firstRowColor: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="secondRowColor" className={labelStyle}>Second Row Color</label>
                    <input
                      id="secondRowColor"
                      type="color"
                      value={tableOptions.secondRowColor}
                      className={inputStyle}
                      onChange={(e) => setTableOptions({ ...tableOptions, secondRowColor: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="footerRowColor" className={labelStyle}>Footer Row Color</label>
                    <input
                      id="footerRowColor"
                      type="color"
                      value={tableOptions.footerRowColor}
                      className={inputStyle}
                      onChange={(e) => setTableOptions({ ...tableOptions, footerRowColor: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="borderColor" className={labelStyle}>Border Color</label>
                    <input
                      id="borderColor"
                      type="color"
                      value={tableOptions.borderColor}
                      className={inputStyle}
                      onChange={(e) => setTableOptions({ ...tableOptions, borderColor: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="rowFontColor" className={labelStyle}>Row Font Color</label>
                    <input
                      id="rowFontColor"
                      type="color"
                      value={tableOptions.rowFontColor}
                      className={inputStyle}
                      onChange={(e) => setTableOptions({ ...tableOptions, rowFontColor: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="tableTheme" className={labelStyle}>Theme</label>
                    <select
                      value={tableOptions.theme}
                      className={selectStyle}
                      onChange={(e) => setTableOptions({ ...tableOptions, theme: e.target.value })}
                    >
                      <option value="default">Default</option>
                      <option value="light">Light</option>
                      <option value="dark">Dark</option>
                      <option value="colorful">Colorful</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className={cardFooterStyle}>
                <button
                  className={buttonStyle}
                  onClick={() => {
                    const tableDataArray = tableData.split('\n').map(row => row.split(','));
                    runApi(docService.insertTable, tableDataArray, tableOptions);
                  }}
                >
                  Insert Table
                </button>
              </div>
            </div>

            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Insert Image</h2>
              </div>
              <div className={cardContentStyle + " space-y-4"}>
                <div>
                  <label htmlFor="imageBase64" className={labelStyle}>Image Base64</label>
                  <textarea
                    id="imageBase64"
                    value={imageInfo.base64}
                    onChange={(e) => setImageInfo({ ...imageInfo, base64: e.target.value })}
                    rows={2}
                    className={textareaStyle + " font-mono text-xs"}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="imageWidth" className={labelStyle}>Width</label>
                    <input
                      id="imageWidth"
                      type="number"
                      value={imageInfo.width}
                      className={inputStyle}
                      onChange={(e) => setImageInfo({ ...imageInfo, width: parseInt(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label htmlFor="imageHeight" className={labelStyle}>Height</label>
                    <input
                      id="imageHeight"
                      type="number"
                      value={imageInfo.height}
                      className={inputStyle}
                      onChange={(e) => setImageInfo({ ...imageInfo, height: parseInt(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label htmlFor="imageTitle" className={labelStyle}>Alt Title</label>
                    <input
                      id="imageTitle"
                      type="text"
                      value={imageInfo.altTitle}
                      className={inputStyle}
                      onChange={(e) => setImageInfo({ ...imageInfo, altTitle: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="imagePosition" className={labelStyle}>Position</label>
                    <select
                      value={imageInfo.position}
                      className={selectStyle}
                      onChange={(e) => setImageInfo({ ...imageInfo, position: e.target.value })}
                    >
                      <option value="End">End</option>
                      <option value="After">After</option>
                      <option value="Replace">Replace</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="imageDescription" className={labelStyle}>Alt Description</label>
                  <textarea
                    id="imageDescription"
                    value={imageInfo.altDescription}
                    onChange={(e) => setImageInfo({ ...imageInfo, altDescription: e.target.value })}
                    rows={2}
                    className={textareaStyle}
                  />
                </div>
              </div>
              <div className={cardFooterStyle}>
                <button
                  className={buttonStyle}
                  onClick={() => runApi(
                    docService.insertImage,
                    imageInfo.base64,
                    imageInfo.width,
                    imageInfo.height,
                    imageInfo.altTitle,
                    imageInfo.altDescription,
                    imageInfo.position
                  )}
                >
                  Insert Image
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "documentInfo" && (
          <div className="space-y-6">
            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Document Information</h2>
              </div>
              <div className={cardContentStyle + " space-y-4"}>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    className={buttonStyle}
                    onClick={() => runApi(docService.getSelectedText)}
                  >
                    Get Selected Text
                  </button>
                  <button
                    className={buttonStyle}
                    onClick={() => runApi(docService.getDocumentContent)}
                  >
                    Get Document Content
                  </button>
                  <button
                    className={buttonStyle}
                    onClick={() => runApi(docService.getSelectedImageInfo)}
                  >
                    Get Selected Image Info
                  </button>
                </div>
              </div>
            </div>

            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Insert Footnote</h2>
              </div>
              <div className={cardContentStyle + " space-y-4"}>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="footnoteName" className={labelStyle}>Author Last Name</label>
                    <input
                      id="footnoteName"
                      type="text"
                      value={footnote.authors[0].lastName}
                      className={inputStyle}
                      onChange={(e) => setFootnote({
                        ...footnote,
                        authors: [
                          { ...footnote.authors[0], lastName: e.target.value },
                          ...footnote.authors.slice(1)
                        ]
                      })}
                    />
                  </div>
                  <div>
                    <label htmlFor="footnoteInitials" className={labelStyle}>Author Initials</label>
                    <input
                      id="footnoteInitials"
                      type="text"
                      value={footnote.authors[0].initials}
                      className={inputStyle}
                      onChange={(e) => setFootnote({
                        ...footnote,
                        authors: [
                          { ...footnote.authors[0], initials: e.target.value },
                          ...footnote.authors.slice(1)
                        ]
                      })}
                    />
                  </div>
                  <div>
                    <label htmlFor="footnoteYear" className={labelStyle}>Year</label>
                    <input
                      id="footnoteYear"
                      type="number"
                      value={footnote.year}
                      className={inputStyle}
                      onChange={(e) => setFootnote({ ...footnote, year: parseInt(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label htmlFor="footnoteUrl" className={labelStyle}>URL</label>
                    <input
                      id="footnoteUrl"
                      type="text"
                      value={footnote.url}
                      className={inputStyle}
                      onChange={(e) => setFootnote({ ...footnote, url: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="footnoteTitle" className={labelStyle}>Title</label>
                  <input
                    id="footnoteTitle"
                    type="text"
                    value={footnote.title}
                    className={inputStyle}
                    onChange={(e) => setFootnote({ ...footnote, title: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="journalName" className={labelStyle}>Journal Name</label>
                    <input
                      id="journalName"
                      type="text"
                      value={footnote.journal?.name || ""}
                      className={inputStyle}
                      onChange={(e) => setFootnote({
                        ...footnote,
                        journal: { ...(footnote.journal || {}), name: e.target.value }
                      })}
                    />
                  </div>
                  <div>
                    <label htmlFor="journalVolume" className={labelStyle}>Volume</label>
                    <input
                      id="journalVolume"
                      type="text"
                      value={footnote.journal?.volume || ""}
                      className={inputStyle}
                      onChange={(e) => setFootnote({
                        ...footnote,
                        journal: { ...(footnote.journal || {}), volume: e.target.value }
                      })}
                    />
                  </div>
                  <div>
                    <label htmlFor="journalPages" className={labelStyle}>Pages</label>
                    <input
                      id="journalPages"
                      type="text"
                      value={footnote.journal?.pages || ""}
                      className={inputStyle}
                      onChange={(e) => setFootnote({
                        ...footnote,
                        journal: { ...(footnote.journal || {}), pages: e.target.value }
                      })}
                    />
                  </div>
                </div>
              </div>
              <div className={cardFooterStyle}>
                <button
                  className={buttonStyle}
                  onClick={() => runApi(docService.insertFootnote, footnote)}
                >
                  Insert Footnote
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "advanced" && (
          <div className="space-y-6">
            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Show Side Panel</h2>
              </div>
              <div className={cardContentStyle + " grid grid-cols-2 gap-4"}>
                <div>
                  <label htmlFor="sidePanelName" className={labelStyle}>Panel Name</label>
                  <input
                    id="sidePanelName"
                    type="text"
                    value={sidePanelInfo.name}
                    className={inputStyle}
                    onChange={(e) => setSidePanelInfo({ ...sidePanelInfo, name: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="sidePanelType" className={labelStyle}>Panel Type</label>
                  <input
                    id="sidePanelType"
                    type="text"
                    value={sidePanelInfo.type}
                    className={inputStyle}
                    onChange={(e) => setSidePanelInfo({ ...sidePanelInfo, type: e.target.value })}
                  />
                </div>
              </div>
              <div className={cardFooterStyle}>
                <button
                  className={buttonStyle}
                  onClick={() => runApi(docService.showSidePanel, sidePanelInfo.name, sidePanelInfo.type)}
                >
                  Show Side Panel
                </button>
              </div>
            </div>

            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Open Dialog</h2>
              </div>
              <div className={cardContentStyle + " grid grid-cols-2 gap-4"}>
                <div>
                  <label htmlFor="dialogUrl" className={labelStyle}>Dialog URL</label>
                  <input
                    id="dialogUrl"
                    type="text"
                    value={dialogInfo.url}
                    className={inputStyle}
                    onChange={(e) => setDialogInfo({ ...dialogInfo, url: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="dialogOptions" className={labelStyle}>Dialog Options (JSON)</label>
                  <textarea
                    id="dialogOptions"
                    value={JSON.stringify(dialogInfo.options, null, 2)}
                    className={textareaStyle + " font-mono text-sm"}
                    rows={3}
                    onChange={(e) => {
                      try {
                        setDialogInfo({ ...dialogInfo, options: JSON.parse(e.target.value) });
                      } catch (err) {
                        // Handle JSON parse error
                      }
                    }}
                  />
                </div>
              </div>
              <div className={cardFooterStyle}>
                <button
                  className={buttonStyle}
                  onClick={() => runApi(
                    docService.openDialog,
                    dialogInfo.url,
                    dialogInfo.options,
                    (result) => console.log("Dialog callback result:", result)
                  )}
                >
                  Open Dialog
                </button>
              </div>
            </div>

            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Run Script</h2>
              </div>
              <div className={cardContentStyle}>
                <label htmlFor="scriptText" className={labelStyle}>JavaScript Code</label>
                <textarea
                  id="scriptText"
                  value={scriptText}
                  onChange={(e) => setScriptText(e.target.value)}
                  rows={5}
                  className={textareaStyle + " font-mono"}
                />
              </div>
              <div className={cardFooterStyle}>
                <button
                  className={buttonStyle}
                  onClick={() => runApi(docService.runScript, scriptText)}
                >
                  Run Script
                </button>
              </div>
            </div>
            <div className={cardStyle}>
              <div className={cardHeaderStyle}>
                <h2 className={cardTitleStyle}>Selection Change</h2>
              </div>
              <div className={cardFooterStyle}>
                <button
                  className={buttonStyle}
                  onClick={registSelectChangeEvent}
                >
                   Regist Selection Change
                </button>
              </div>
            </div>
          </div>
        )}
        {
          activeTab === "commands" && (
            <div className="space-y-6">
              <div className={cardStyle}>
                <div className={cardHeaderStyle}>
                  <h2 className={cardTitleStyle}>Commands</h2>
                </div>
                <div className={cardContentStyle + " grid grid-cols-1 gap-4"}>
                  <div>
                    <label htmlFor="Command" className={labelStyle}>Command</label>
                    <select name="" id="" onChange={(e) => setCommand(e.target.value)} className={selectStyle}>
                      <option value="">Select</option>
                      {
                        Object.keys(prompts).map((key) => {
                          return <option value={key}>{key}</option>
                        })
                      }
                    </select>
                  </div>
                </div>
                <div className={cardFooterStyle}>
                  <button
                    className={buttonStyle}
                    onClick={excuteCommand}
                  >
                    Execute Command
                  </button>
                </div>
              </div>
            </div>
          )
        }
      </div>

      <div className="mt-8">
        <div className={cardHeaderStyle}>
          <h2 className={cardTitleStyle}>API Response</h2>
        </div>
        <div className={cardContentStyle}>
          {error && (
            <div className="bg-red-50 p-4 rounded-md mb-4 flex items-start">
              <AlertCircle className="text-red-500 mr-2 flex-shrink-0" />
              <div className="text-red-700">{error}</div>
            </div>
          )}
          {result && (
            <div className="bg-green-50 p-4 rounded-md mb-4 flex items-start">
              <CheckCircle2 className="text-green-500 mr-2 flex-shrink-0" />
              <pre className="font-mono text-sm whitespace-pre-wrap">{result}</pre>
            </div>
          )}
          <div className="bg-gray-50 p-4 rounded-md">
            <pre className="font-mono text-sm whitespace-pre-wrap">
              Console Output:
              (API calls will appear in browser console)
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}