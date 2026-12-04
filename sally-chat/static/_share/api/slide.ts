import { createOnlyOfficeSlideService } from 'onlyoffice-add-on/api/create-slide-service';
import { getEnterpriseOnlyOfficeDocInfo } from './get-doc-info';

export default createOnlyOfficeSlideService({ getDocInfo: getEnterpriseOnlyOfficeDocInfo });
