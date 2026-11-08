import { createOnlyOfficeDocService } from 'onlyoffice-add-on/api/create-doc-service';
import { getOnlyPluginDocInfo } from './get-doc-info';

export default createOnlyOfficeDocService({ getDocInfo: getOnlyPluginDocInfo });
