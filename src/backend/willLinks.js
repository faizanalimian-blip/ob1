// Permanent download links for delivered wills.
//
// Wix download URLs expire, so they are never emailed or stored. Emails and the
// CMS get a link to our own endpoint (http-functions.js), which asks Wix for a
// fresh download URL every time the link is opened.

import { randomBytes } from 'crypto';

const SITE_URL = 'https://www.orbitalwills.co.uk';

// One key per WillSubmissions record. Clearing it in the CMS kills that record's links.
export function newDownloadKey() {
    return randomBytes(24).toString('hex');
}

export function willDownloadLink(record, fileNumber) {
    return `${SITE_URL}/_functions/willDownload/${record._id}/${fileNumber}/${record.downloadKey}`;
}
