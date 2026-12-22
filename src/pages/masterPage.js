// FILE LOCATION: masterPage.js  (Site tab in Velo)
//
// Runs on every page of the site.
// When ?affiliateKey= is in the URL:
//   1. Validates the key against AffiliateLinks collection in backend
//   2. Clears any existing affiliate key from localStorage first
//   3. Saves the new valid key with a timestamp (expires after 10 days)
// The thank you page reads it after purchase and clears it.

import { local } from 'wix-storage-frontend';
import wixLocationFrontend from 'wix-location-frontend';
import { validateAffiliateKey } from 'backend/affiliateTracker.web';

$w.onReady(async function () {
    try {
        const affiliateKey = wixLocationFrontend.query.affiliateKey;

        // Exit immediately if no affiliateKey in URL — no backend call made
        if (!affiliateKey || affiliateKey.trim() === '') return;

        console.log('[Masterpage] affiliateKey found in URL:', affiliateKey.trim());

        // Validate against AffiliateLinks collection
        const { valid } = await validateAffiliateKey({ affiliateKey: affiliateKey.trim() });

        if (!valid) {
            console.log('[Masterpage] affiliateKey is invalid — not saved to localStorage');
            return;
        }

        // Clear any existing affiliate key first — new link always wins
        local.removeItem('affiliateKey');
        local.removeItem('affiliateKeyDate');
        console.log('[Masterpage] Cleared existing affiliateKey from localStorage');

        // Save new valid key with timestamp (10-day expiry checked on thank you page)
        local.setItem('affiliateKey',     affiliateKey.trim());
        local.setItem('affiliateKeyDate', String(Date.now()));
        console.log('[Masterpage] New affiliateKey saved to localStorage:', affiliateKey.trim());

    } catch (err) {
        console.error('[Masterpage] Error:', err);
    }
});