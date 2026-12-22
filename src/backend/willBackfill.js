// Gives already delivered wills a permanent download link, replacing the expired
// Wix link in pdfUrl1/pdfUrl2. Run by jobs.config. Records that already have the
// right link are skipped, so running it again changes nothing.

import wixData from 'wix-data';
import { newDownloadKey, willDownloadLink } from 'backend/willLinks';

const PAGE_SIZE = 100;

export async function backfillWillLinks() {
    let updated = 0;
    let skip = 0;
    let page;

    do {
        page = await wixData.query('WillSubmissions')
            .ascending('_createdDate')
            .skip(skip)
            .limit(PAGE_SIZE)
            .find({ suppressAuth: true });

        const changes = [];

        for (const item of page.items) {
            if (!item.wixPdfUrl1) continue;

            const record = { ...item, downloadKey: item.downloadKey || newDownloadKey() };
            record.pdfUrl1 = willDownloadLink(record, 1);
            record.pdfUrl2 = record.wixPdfUrl2 ? willDownloadLink(record, 2) : '';

            if (record.pdfUrl1 !== item.pdfUrl1 || record.pdfUrl2 !== (item.pdfUrl2 || '')) {
                changes.push(record);
            }
        }

        if (changes.length > 0) {
            const result = await wixData.bulkUpdate('WillSubmissions', changes, { suppressAuth: true });
            updated += result.updated;
            if (result.errors.length > 0) console.error('Will link backfill errors:', result.errors);
        }

        skip += PAGE_SIZE;
    } while (page.items.length === PAGE_SIZE);

    console.log('Will link backfill updated records:', updated);
    return updated;
}
