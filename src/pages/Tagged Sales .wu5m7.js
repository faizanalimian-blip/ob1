// FILE LOCATION: Page code for Tagged Sales admin page
//
// WIX EDITOR SETUP:
//   1. Add Custom Element → Velo File → public/custom-elements/tagged-sales-dashboard.js
//   2. Tag name: tagged-sales-dashboard
//   3. Element ID: #tsDashboard
//   4. Stretch CE to fill the full page body area
//   5. Password-protect this page

import { getAllTaggedSales } from 'backend/affiliateTracker.web';

$w.onReady(async function () {
    console.log('[TS Page] onReady fired');
    await loadSales();
});

async function loadSales() {
    console.log('[TS Page] loadSales called');
    try {
        const result = await getAllTaggedSales();
        console.log('[TS Page] getAllTaggedSales — success:', result.success, '| count:', result.items?.length);

        if (result.success) {
            $w('#tsDashboard').setAttribute('sales', JSON.stringify(result.items));
        } else {
            console.error('[TS Page] getAllTaggedSales failed:', result.error);
            $w('#tsDashboard').setAttribute('sales', JSON.stringify([]));
        }
    } catch (err) {
        console.error('[TS Page] loadSales error:', err);
        $w('#tsDashboard').setAttribute('sales', JSON.stringify([]));
    }
}