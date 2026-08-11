import { FriendlyTableOptions, FriendlyTableUpdateOptions, IChatWithPromptOptions, ISlideService, Presentation, ShapeInfo, Slide, SlideInfo } from 'chat-list/types/api/slide'

class SheetServiceMock implements ISlideService {
  insertTable = async (_value: string[][], _options: any) => {
    return;
  };
  insertText = async (_value: string, _options?: { type: 'svg' | "html" | "text" }) => {
    return;
  };
  insertImage = async (_base64: string, _width?: number, _height?: number, _altTitle?: string, _altDescription?: string) => {
    return;
  };
  getSelectedText = async (): Promise<string> => {
    return '';
  };
  getDocumentContent = async (): Promise<string> => {
    return '';
  };
  registSelectEvent?: (_callback: (text: string) => void) => (() => void) = () => {
    return () => { };
  };
  showSidePanel = async (_name: string, _type: string): Promise<void> => {
    return;
  };
  getSelectedImageInfo = async (): Promise<{ title: string; description: string; src: string }> => {
    return { title: '', description: '', src: '' };
  };
  generateSlide = async (_items: Slide[]): Promise<void> => {
    return;
  };
  generatePresentation = async (_presentation: Presentation): Promise<void> => {
    return;
  };
  createPage = async (_title: string, _text: string, _list?: string[], _image?: { src: string; width?: number; height?: number }, _notes?: string): Promise<void> => {
    return;
  };
  createCover = async (_title: string, _subTitle: string): Promise<void> => {
    return;
  };
  createEnd = async (_title: string, _content: string): Promise<void> => {
    return;
  };
  deselect = () => { };
  getSlidesText = async (_id?: string): Promise<{ id: string; texts: string[] }[]> => {
    return [];
  };
  getSlides = async (_isSelected: boolean): Promise<{ id: string }[]> => {
    return [];
  };
  setSpeakerNote = async (_id: string, _content: string): Promise<void> => {
    return;
  };
  getSelectedSlides = async (): Promise<{ id: string; num: number; texts: string[] }[]> => {
    return [];
  };
  insertSlidesFromBase64 = async (_base64: string): Promise<void> => {
    return;
  };
  runScript = async (_script: string): Promise<void> => {
    return;
  };
  translateDocByGoogle = async (_sourceLanguage: string, _targetLanguage: string, _mode?: 'overwrite' | 'new-sheet'): Promise<string> => {
    return '';
  };
  translateDocByGpt = async (_sourceLanguage: string, _targetLanguage: string, _mode?: 'overwrite' | 'new-sheet', _style?: string): Promise<string> => {
    return '';
  };
  chatWithPrompt = async (_messages: any[], _options: IChatWithPromptOptions): Promise<string> => {
    return '';
  };
  get_slides_overview = async (): Promise<{ slides: SlideInfo[] }> => {
    return { slides: [] };
  };
  get_slide_detail = async (_slideId: string): Promise<SlideInfo> => {
    return { slideId: '', num: 0 };
  };
  get_selection = async (): Promise<{ slides: string[]; shapes: string[]; width?: string; height?: string }> => {
    return { slides: [], shapes: [] };
  };
  add_slide = async (_params: { afterSlideId?: string; layoutName?: string; duplicateFromId?: string }): Promise<{ slideId: string; num: number }> => {
    return { slideId: '', num: 0 };
  };
  delete_slide = async (_slideId: string): Promise<{ success: boolean }> => {
    return { success: true };
  };
  reorder_slides = async (_slideIds: string[]): Promise<{ order: string[] }> => {
    return { order: [] };
  };
  add_shape = async (_slideId: string, _params: {
    type: "textbox" | "rectangle" | "ellipse" | "line" | "image";
    left: number; top: number; width: number; height: number;
    text?: string; style?: any;
  }): Promise<ShapeInfo> => {
    return { shapeId: '', type: '', left: 0, top: 0, width: 0, height: 0 };
  };
  update_shape = async (_slideId: string, _shapeId: string, _params: any): Promise<ShapeInfo> => {
    return { shapeId: '', type: '', left: 0, top: 0, width: 0, height: 0 };
  };
  delete_shape = async (_slideId: string, _shapeId: string): Promise<{ success: boolean }> => {
    return { success: true };
  };
  set_text = async (_slideId: string, _shapeId: string, _text: string, _style?: any): Promise<ShapeInfo> => {
    return { shapeId: '', type: '', left: 0, top: 0, width: 0, height: 0 };
  };
  set_text_style = async (_slideId: string, _shapeId: string, _params: any): Promise<ShapeInfo> => {
    return { shapeId: '', type: '', left: 0, top: 0, width: 0, height: 0 };
  };
  find_replace_text = async (_params: { find: string; replace: string; slideIds?: string[]; matchCase?: boolean }): Promise<{ replacedCount: number }> => {
    return { replacedCount: 0 };
  };
  set_shape_style = async (_slideId: string, _shapeId: string, _params: any): Promise<ShapeInfo> => {
    return { shapeId: '', type: '', left: 0, top: 0, width: 0, height: 0 };
  };
  set_shape_geometry = async (_slideId: string, _shapeId: string, _params: { left?: number; top?: number; width?: number; height?: number; rotation?: number }): Promise<ShapeInfo> => {
    return { shapeId: '', type: '', left: 0, top: 0, width: 0, height: 0 };
  };
  set_slide_background = async (_slideId: string, _params: { type: "color" | "image" | "none"; color?: string; imageBase64?: string }): Promise<{ slideId: string }> => {
    return { slideId: '' };
  };
  insert_image = async (_slideId: string, _params: { base64?: string; url?: string; left: number; top: number; width: number; height: number; altText?: string }): Promise<ShapeInfo> => {
    return { shapeId: '', type: '', left: 0, top: 0, width: 0, height: 0 };
  };
  add_table = async (_slideId: string, _params: FriendlyTableOptions): Promise<ShapeInfo> => {
    return { shapeId: '', type: '', left: 0, top: 0, width: 0, height: 0 };
  };
  update_table = async (_slideId: string, _shapeId: string, _options: FriendlyTableUpdateOptions): Promise<ShapeInfo> => {
    return { shapeId: '', type: '', left: 0, top: 0, width: 0, height: 0 };
  };
  get_table_style = async (_slideId: string, _shapeId: string): Promise<{ tableBackground?: string; rowCount: number; colCount: number; cells: Record<string, any> }> => {
    return { rowCount: 0, colCount: 0, cells: {} };
  };
  apply_theme = async (_params: { slideIds?: string[]; primaryColor?: string; fontFamily?: string }): Promise<{ affected: number }> => {
    return { affected: 0 };
  };
  clear_slide = async (_slideId: string): Promise<{ success: boolean }> => {
    return { success: true };
  };
}
export default new SheetServiceMock();