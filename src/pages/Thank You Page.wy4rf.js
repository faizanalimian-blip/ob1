// FILE LOCATION: Thank you page code panel

import { local } from 'wix-storage-frontend';
import { trackAffiliateOrder } from 'backend/affiliateTracker.web';

const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;

$w.onReady(async function () {
    try {
        const affiliateKey  = local.getItem('affiliateKey');
        const affiliateDate = local.getItem('affiliateKeyDate');

        if (!affiliateKey || !affiliateDate) {
            console.log('[ThankYou] No affiliateKey in localStorage — direct sale');
            return;
        }

        // Check 10-day window
        const age = Date.now() - Number(affiliateDate);
        if (age > TEN_DAYS_MS) {
            console.log('[ThankYou] affiliateKey expired — clearing');
            local.removeItem('affiliateKey');
            local.removeItem('affiliateKeyDate');
            return;
        }

        // Get order
        const order = await $w('#thankYouPage').getOrder();
        console.log('[ThankYou] Order retrieved — number:', order.number, '| _id:', order._id);

        // Call backend BEFORE clearing localStorage
        const result = await trackAffiliateOrder({
            affiliateKey,
            affiliateDate: Number(affiliateDate),
            order
        });

        console.log('[ThankYou] trackAffiliateOrder result:', JSON.stringify(result));

        if (result.success) {
            // Only clear on success
            local.removeItem('affiliateKey');
            local.removeItem('affiliateKeyDate');
            console.log('[ThankYou] Sale tagged — localStorage cleared. Salesperson:', result.salespersonName, '| SP commission: £' + result.spCommission);
        } else {
            console.log('[ThankYou] Sale not tagged —', result.reason, '— localStorage kept for retry');
        }

    } catch (err) {
        console.error('[ThankYou] Error:', err);
    }
});