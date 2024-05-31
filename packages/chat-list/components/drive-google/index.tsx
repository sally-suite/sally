import gapi from 'gapi';
import { FileSearch2, LucideIcon } from 'lucide-react'
import React, { useEffect, useRef } from 'react'
import Icon from 'chat-list/components/icon'

const SCOPES = 'https://www.googleapis.com/auth/drive.metadata.readonly https://www.googleapis.com/auth/drive';

// TODO(developer): Set to client ID and API key from the Developer Console
const CLIENT_ID = '454410839385-47q6uv1q9ln4vbgrtcj7s0qb280g2n3d.apps.googleusercontent.com';
const API_KEY = 'AIzaSyCndhQrCa58XmcKFMrEMfU2HhkEPizd9As';
const APP_ID = "454410839385";
let tokenClient: any;
let accessToken: any = null;
let pickerInited = false;
let gisInited = false;


interface IGoogleDrive {
    icon?: LucideIcon;
    config?: {
        maxSize?: number;
        maxFiles?: number;
        multiple?: boolean;
        accept?: {
            image: boolean;
            text: boolean;
            xlsx: boolean;
        };
    };
    onSelect?: (files: File[]) => void;
}


export default function index(props: IGoogleDrive) {
    const { onSelect } = props;
    function gapiLoaded() {
        gapi.load('client:picker', initializePicker);
    }

    /**
     * Callback after the API client is loaded. Loads the
     * discovery doc to initialize the API.
     */
    async function initializePicker() {
        await gapi.client.load('https://www.googleapis.com/discovery/v1/apis/drive/v3/rest');
    }

    /**
 * Callback after Google Identity Services are loaded.
 */
    function gisLoaded() {
        tokenClient = google.accounts.oauth2.initTokenClient({
            client_id: CLIENT_ID,
            scope: SCOPES,
            callback: '', // defined later
        });
        gisInited = true;
    }

    /**
 *  Create and render a Picker object for searching images.
 */
    function createPicker() {
        const view = new google.picker.View(google.picker.ViewId.DOCS);
        // view.setMimeTypes('image/png,image/jpeg,image/jpg');
        const picker = new google.picker.PickerBuilder()
            .enableFeature(google.picker.Feature.NAV_HIDDEN)
            .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
            .setDeveloperKey(API_KEY)
            .setAppId(APP_ID)
            .setOAuthToken(accessToken)
            .addView(view)
            .addView(new google.picker.DocsUploadView())
            .setCallback(pickerCallback)
            .build();
        picker.setVisible(true);
    }
    /**
 *  Sign in the user upon button click.
 */
    function handleAuthClick() {
        tokenClient.callback = async (response: any) => {
            if (response.error !== undefined) {
                throw (response);
            }
            accessToken = response.access_token;
            await createPicker();
        };

        if (accessToken === null) {
            // Prompt the user to select a Google Account and ask for consent to share their data
            // when establishing a new session.
            tokenClient.requestAccessToken({ prompt: 'consent' });
        } else {
            // Skip display of account chooser and consent dialog for an existing session.
            tokenClient.requestAccessToken({ prompt: '' });
        }
    }
    /**
  * Displays the file details of the user's selection.
  * @param {object} data - Containers the user selection from the picker
  */
    async function pickerCallback(data: any) {
        if (data.action === google.picker.Action.PICKED) {
            let text = `Picker response: \n${JSON.stringify(data, null, 2)}\n`;
            const document = data[google.picker.Response.DOCUMENTS][0];
            const fileId = document[google.picker.Document.ID];
            console.log(fileId);
            const response = await gapi.client.drive.files.get({
                'fileId': fileId,
                fields: 'id, name, mimeType'
            });
            const file = response.result;
            if (file.mimeType.includes('application/vnd.google-apps')) {
                exportFile(fileId, file.name, file.mimeType);
            } else {
                getFileContent(fileId);
            }
            // console.log(response.body)
            text += `Drive API response for first document: \n${JSON.stringify(response.result, null, 2)}\n`;
            console.log(text)
        }
    }
    function exportFile(fileId: string, name: string, mimeType: string) {
        let exportMimeType: string;
        if (mimeType === 'application/vnd.google-apps.document') {
            exportMimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' // 'application/pdf';
        } else if (mimeType === 'application/vnd.google-apps.spreadsheet') {
            exportMimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        } else if (mimeType === 'application/vnd.google-apps.presentation') {
            exportMimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
        }

        gapi.client.drive.files.export({
            fileId: fileId,
            mimeType: exportMimeType
        }).then(function (response: any) {

            const blob = new Blob([response.body], { type: exportMimeType });

            const file = new File([blob], name, { type: exportMimeType });
            console.log(file)
            onSelect?.([file])
        }, function (error: Error) {
            console.error('Error exporting file', error);
        });
    }
    function getFileContent(fileId: string) {
        gapi.client.drive.files.get({
            fileId: fileId,
            alt: 'media'
        }).then(function (response: any) {
            const base64String = btoa(response.body);
            console.log(base64String);
        }, function (error) {
            console.error('Error downloading file', error);
        });
    }
    function downloadFileUsingFetch(fileId: string) {
        const accessToken = gapi.auth.getToken().access_token;
        const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;

        fetch(url, {
            headers: new Headers({ 'Authorization': 'Bearer ' + accessToken })
        }).then(response => response.blob())
            .then(blob => {
                // 创建 File 对象
                const file = new File([blob], 'downloaded_file', { type: blob.type });
                console.log(file)
                // 可以将 File 对象传递给其他处理函数
                onSelect?.([file])
            })
            .catch(error => {
                console.error('Error fetching file', error);
            });
    }


    const init = async () => {
        gapiLoaded();
        gisLoaded();
    }
    useEffect(() => {
        init();
    }, [])
    return (
        <Icon name='google-drive' height={18} width={18} onClick={handleAuthClick} />
    )
}
