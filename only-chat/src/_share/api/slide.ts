import { createOnlyOfficeSlideService } from 'onlyoffice-add-on/api/create-slide-service';
import { getOnlyPluginDocInfo } from './get-doc-info';

export default createOnlyOfficeSlideService({ getDocInfo: getOnlyPluginDocInfo });
