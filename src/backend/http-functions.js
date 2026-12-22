import { response } from 'wix-http-functions';
import wixData from 'wix-data';
import { mediaManager } from 'wix-media-backend';

// GET /_functions/willDownload/<record id>/<1 or 2>/<download key>
// The permanent link sent to customers. See willLinks.js.
export async function get_willDownload(request) {
    const [recordId, fileNumber, key] = request.path;

    try {
        const record = recordId && await wixData.get('WillSubmissions', recordId, { suppressAuth: true });
        const fileUrl = record && (fileNumber === '2' ? record.wixPdfUrl2 : record.wixPdfUrl1);

        if (!fileUrl || !key || key !== record.downloadKey) {
            return errorPage(404);
        }

        const downloadUrl = await mediaManager.getDownloadUrl(fileUrl);

        // 302 and no-store, so the browser never remembers a URL that will expire.
        return response({
            status: 302,
            headers: { 'Location': downloadUrl, 'Cache-Control': 'no-store' }
        });
    } catch (error) {
        console.error('Will download failed:', recordId, error);
        return errorPage(500);
    }
}

function errorPage(status) {
    return response({
        status,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
        body: '<p>Sorry, we could not open this will. Please email <a href="mailto:hello@orbitalwills.co.uk">hello@orbitalwills.co.uk</a> and we will send it to you.</p>'
    });
}
