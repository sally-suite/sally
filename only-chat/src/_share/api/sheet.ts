import { createOnlyOfficeSheetService } from 'onlyoffice-add-on/api/create-sheet-service';
import { getOnlyPluginDocInfo } from './get-doc-info';

export default createOnlyOfficeSheetService({ getDocInfo: getOnlyPluginDocInfo });
