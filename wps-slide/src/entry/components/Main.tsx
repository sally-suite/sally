import { useState, useEffect } from "react";
import slideService from '@api/slide'
const SlideServiceTester = () => {
  // Mock SlideService for testing
  // const mockSlideService = {
  //   insertTable: async (value, options) => Promise.resolve("Table inserted"),
  //   insertText: async (value) => Promise.resolve("Text inserted"),
  //   insertImage: async (base64, width, height, altTitle, altDescription) => 
  //     Promise.resolve("Image inserted"),
  //   getSelectedText: async () => Promise.resolve("Selected text"),
  //   getDocumentContent: async () => Promise.resolve("Document content"),
  //   showSidePanel: async (name, type) => Promise.resolve(`Panel ${name} of type ${type} shown`),
  //   getSelectedImageInfo: async () => Promise.resolve({ title: "Image Title", description: "Image Description" }),
  //   generateSlide: async (items) => Promise.resolve("Slide generated"),
  //   generatePresentation: async (presentation) => Promise.resolve("Presentation generated"),
  //   createPage: async (title, text, list, image, notes) => Promise.resolve("Page created"),
  //   createCover: async (title, subTitle) => Promise.resolve("Cover created"),
  //   createEnd: async (title, content) => Promise.resolve("End created"),
  //   deselect: () => console.log("Deselected"),
  //   getSlidesText: async (id) => Promise.resolve([{ id: "slide1", texts: ["Text 1", "Text 2"] }]),
  //   getSlides: async (isSelected) => Promise.resolve([{ id: "slide1" }, { id: "slide2" }]),
  //   setSpeakerNote: async (id, content) => Promise.resolve(`Speaker note set for ${id}`),
  //   getSelectedSlides: async () => Promise.resolve([{ id: "slide1", num: 1, texts: ["Text 1", "Text 2"] }]),
  //   runScript: async (script) => Promise.resolve(`Script executed: ${script}`),
  // };

   const mockSlideService = slideService;

  // Initialize params state with default values
  const [params, setParams] = useState({
    insertTable: { 
      value: [["Header 1", "Header 2"], ["Value 1", "Value 2"]], 
      options: { fontFace: "Arial", border: { type: "solid", color: "#000000", pt: 1 } }
    },
    insertText: { value: "Sample text" },
    insertImage: { 
      base64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", 
      width: 300, 
      height: 200, 
      altTitle: "Sample Image", 
      altDescription: "A sample image for testing" 
    },
    getSelectedText: {},
    getDocumentContent: {},
    showSidePanel: { name: "Test Panel", type: "info" },
    getSelectedImageInfo: {},
    generateSlide: { 
      items: [{ 
        id: "slide1", 
        layout: "TITLE_AND_CONTENT", 
        background: { color: "#FFFFFF" }, 
        elements: [{ 
          type: "title", 
          content: "Test Slide", 
          position: { x: 0, y: 0 }, 
          size: { width: 10, height: 1 } 
        }] 
      }] 
    },
    generatePresentation: { 
      presentation: { 
        slides: [{ 
          id: "slide1", 
          layout: "TITLE_AND_CONTENT", 
          background: { color: "#FFFFFF" }, 
          elements: [{ 
            type: "title", 
            content: "Test Presentation", 
            position: { x: 0, y: 0 }, 
            size: { width: 10, height: 1 } 
          }] 
        }] 
      } 
    },
    createPage: { 
      title: "Test Page", 
      text: "This is a test page", 
      list: ["Item 1", "Item 2"], 
      image: { src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", width: 300, height: 200 }, 
      notes: "Test notes" 
    },
    createCover: { title: "Test Cover", subTitle: "Test Subtitle" },
    createEnd: { title: "Test End", content: "Thank you for watching" },
    deselect: {},
    getSlidesText: { id: "slide1" },
    getSlides: { isSelected: true },
    setSpeakerNote: { id: "slide1", content: "Speaker notes" },
    getSelectedSlides: {},
    runScript: { script: "console.log('Hello World!');" },
  });

  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [activeMethod, setActiveMethod] = useState("insertTable");

  const methods = Object.keys(mockSlideService).sort();

  const executeMethod = async (methodName) => {
    setResult("");
    setError("");
    try {
      const methodParams = params[methodName];
      const result = await mockSlideService[methodName](...Object.values(methodParams || {}));
      setResult(typeof result === 'object' ? JSON.stringify(result, null, 2) : String(result));
    } catch (err) {
      setError(err.message || String(err));
    }
  };

  const updateParams = (methodName, paramKey, value) => {
    setParams(prev => ({
      ...prev,
      [methodName]: {
        ...prev[methodName],
        [paramKey]: value
      }
    }));
  };

  const renderParamInput = (methodName, paramKey, paramValue) => {
    if (typeof paramValue === 'object' && paramValue !== null) {
      return (
        <textarea 
          className="border p-2 w-full h-40 rounded font-mono text-sm"
          value={JSON.stringify(paramValue, null, 2)}
          onChange={(e) => {
            try {
              const newValue = JSON.parse(e.target.value);
              updateParams(methodName, paramKey, newValue);
            } catch (err) {
              // Allow editing without valid JSON temporarily
            }
          }}
        />
      );
    } else if (typeof paramValue === 'boolean') {
      return (
        <input
          type="checkbox"
          className="border p-2"
          checked={paramValue}
          onChange={(e) => updateParams(methodName, paramKey, e.target.checked)}
        />
      );
    } else if (typeof paramValue === 'number') {
      return (
        <input
          type="number"
          className="border p-2 w-full rounded"
          value={paramValue}
          onChange={(e) => updateParams(methodName, paramKey, Number(e.target.value))}
        />
      );
    } else {
      return (
        <input
          type="text"
          className="border p-2 w-full rounded"
          value={paramValue || ''}
          onChange={(e) => updateParams(methodName, paramKey, e.target.value)}
        />
      );
    }
  };

  return (
    <div className="bg-gray-50 min-h-screen p-6">
      <div className="max-w-6xl mx-auto bg-white shadow rounded-lg overflow-hidden">
        <div className="px-6 py-4 bg-blue-600 text-white">
          <h1 className="text-xl font-bold">SlideService API Testing</h1>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-0">
          {/* Methods sidebar */}
          <div className="border-r border-gray-200 p-4">
            <h2 className="font-bold mb-3 text-gray-700">API Methods</h2>
            <div className="space-y-1 grid grid-cols-3 gap-2 ">
              {methods.map(method => (
                  <button
                  key={method}
                    className={`w-full text-left px-3 py-2 rounded ${activeMethod === method ? 'bg-blue-100 text-blue-800' : 'hover:bg-gray-100'}`}
                    onClick={() => setActiveMethod(method)}
                  >
                    {method}
                  </button>
                
              ))}
            </div>
          </div>
          
          {/* Parameters and Result */}
          <div className="col-span-3 p-6">
            <h2 className="text-lg font-bold mb-4 text-gray-700">
              {activeMethod}
              <span className="ml-2 text-sm font-normal text-gray-500">({params[activeMethod] ? Object.keys(params[activeMethod]).length : 0} parameters)</span>
            </h2>
            
            <div className="mb-6">
              <h3 className="font-medium mb-2 text-gray-600">Parameters</h3>
              <div className="space-y-4">
                {params[activeMethod] && Object.entries(params[activeMethod]).map(([key, value]) => (
                  <div key={key} className="grid grid-cols-3 gap-4 items-start">
                    <label className="text-sm font-medium text-gray-700 pt-2">{key}:</label>
                    <div className="col-span-2">
                      {renderParamInput(activeMethod, key, value)}
                    </div>
                  </div>
                ))}
                {(!params[activeMethod] || Object.keys(params[activeMethod]).length === 0) && (
                  <p className="text-gray-500 italic">No parameters required</p>
                )}
              </div>
            </div>
            
            <div className="flex justify-end mb-6">
              <button
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                onClick={() => executeMethod(activeMethod)}
              >
                Execute {activeMethod}
              </button>
            </div>
            
            <div className="grid grid-cols-1 gap-6">
              <div className="border rounded p-4">
                <h3 className="font-medium mb-2 text-gray-600">Result</h3>
                <pre className="bg-gray-50 rounded p-3 overflow-x-auto whitespace-pre-wrap text-sm">
                  {result || <span className="text-gray-400 italic">No result yet</span>}
                </pre>
              </div>
              
              {error && (
                <div className="border border-red-300 rounded p-4 bg-red-50">
                  <h3 className="font-medium mb-2 text-red-600">Error</h3>
                  <pre className="bg-red-100 rounded p-3 overflow-x-auto text-red-800 text-sm">
                    {error}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SlideServiceTester;