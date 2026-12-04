import { createOnlyOfficeSheetService } from 'onlyoffice-add-on/api/create-sheet-service';
import { getEnterpriseOnlyOfficeDocInfo } from './get-doc-info';

export default createOnlyOfficeSheetService({ getDocInfo: getEnterpriseOnlyOfficeDocInfo });
