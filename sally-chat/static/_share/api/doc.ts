import { createOnlyOfficeDocService } from 'onlyoffice-add-on/api/create-doc-service';
import { getEnterpriseOnlyOfficeDocInfo } from './get-doc-info';

export default createOnlyOfficeDocService({ getDocInfo: getEnterpriseOnlyOfficeDocInfo });
