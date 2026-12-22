// PAGE CODE — Salespeople Admin Page

import {
    getAllSalespeople,
    addSalesperson,
    addIntroducer,
    getAllIntroducers,
    generateAffiliateLink,
    getAllAffiliateLinks,
    editSalesperson,
    editIntroducer
} from 'backend/salespeople.web';

$w.onReady(async function () {
    console.log('[SP Page] onReady fired');

    await loadData();

    // ── Add salesperson ──────────────────────────────────────────────────────
    $w('#spDashboard').on('add-salesperson', async (event) => {
        console.log('[SP Page] add-salesperson:', event.detail);
        const { name, email, company } = event.detail;
        try {
            const result = await addSalesperson({ name, email, company });
            console.log('[SP Page] addSalesperson result:', JSON.stringify(result));
            $w('#spDashboard').setAttribute('add-result', JSON.stringify({ ...result, _ts: Date.now() }));
            if (result.success) await loadData();
        } catch (err) {
            console.error('[SP Page] addSalesperson threw:', err);
            $w('#spDashboard').setAttribute('add-result', JSON.stringify({ error: true, message: err.message }));
        }
    });

    // ── Add new introducer ───────────────────────────────────────────────────
    $w('#spDashboard').on('add-introducer', async (event) => {
        console.log('[SP Page] add-introducer:', event.detail);
        const { name, email, salespersonId, salespersonName } = event.detail;
        try {
            const result = await addIntroducer({ name, email, salespersonId, salespersonName });
            console.log('[SP Page] addIntroducer result:', JSON.stringify(result));
            // Add timestamp so setAttribute always fires even if result is identical
            $w('#spDashboard').setAttribute('add-introducer-result', JSON.stringify({ ...result, _ts: Date.now() }));
            if (result.success) await loadData();
        } catch (err) {
            console.error('[SP Page] addIntroducer threw:', err);
            $w('#spDashboard').setAttribute('add-introducer-result', JSON.stringify({ error: true, message: err.message }));
        }
    });

    // ── Edit salesperson ─────────────────────────────────────────────────────
    $w('#spDashboard').on('edit-salesperson', async (event) => {
        console.log('[SP Page] edit-salesperson:', event.detail);
        const { id, name, email } = event.detail;
        try {
            const result = await editSalesperson({ id, name, email });
            console.log('[SP Page] editSalesperson result:', JSON.stringify(result));
            $w('#spDashboard').setAttribute('edit-result', JSON.stringify({ ...result, _ts: Date.now() }));
            if (result.success) await loadData();
        } catch (err) {
            console.error('[SP Page] editSalesperson threw:', err);
            $w('#spDashboard').setAttribute('edit-result', JSON.stringify({ success: false, error: err.message, _ts: Date.now() }));
        }
    });

    // ── Edit introducer ───────────────────────────────────────────────────────
    $w('#spDashboard').on('edit-introducer', async (event) => {
        console.log('[SP Page] edit-introducer:', event.detail);
        const { id, name, email } = event.detail;
        try {
            const result = await editIntroducer({ id, name, email });
            console.log('[SP Page] editIntroducer result:', JSON.stringify(result));
            $w('#spDashboard').setAttribute('edit-introducer-result', JSON.stringify({ ...result, _ts: Date.now() }));
            if (result.success) await loadData();
        } catch (err) {
            console.error('[SP Page] editIntroducer threw:', err);
            $w('#spDashboard').setAttribute('edit-introducer-result', JSON.stringify({ success: false, error: err.message, _ts: Date.now() }));
        }
    });

    // ── Generate affiliate link ──────────────────────────────────────────────
    $w('#spDashboard').on('generate-link', async (event) => {
        console.log('[SP Page] generate-link:', event.detail);
        const { salespersonId, salespersonName, introducerId, introducerName } = event.detail;
        try {
            const result = await generateAffiliateLink({ salespersonId, salespersonName, introducerId, introducerName });
            console.log('[SP Page] generateAffiliateLink result:', JSON.stringify(result));
            $w('#spDashboard').setAttribute('link-result', JSON.stringify({ ...result, _ts: Date.now() }));
            if (result.success) await loadData();
        } catch (err) {
            console.error('[SP Page] generateAffiliateLink threw:', err);
            $w('#spDashboard').setAttribute('link-result', JSON.stringify({ error: true, message: err.message }));
        }
    });
});

async function loadData() {
    console.log('[SP Page] loadData called');
    try {
        const [spResult, linksResult, introducersResult] = await Promise.all([
            getAllSalespeople(),
            getAllAffiliateLinks(),
            getAllIntroducers()
        ]);

        const salespeople    = spResult.success         ? spResult.items          : [];
        const affiliateLinks = linksResult.success      ? linksResult.items       : [];
        const introducers    = introducersResult.success ? introducersResult.items : [];

        console.log('[SP Page] salespeople:', salespeople.length, '| links:', affiliateLinks.length, '| introducers:', introducers.length);

        $w('#spDashboard').setAttribute('salespeople',    JSON.stringify(salespeople));
        $w('#spDashboard').setAttribute('affiliatelinks', JSON.stringify(affiliateLinks));
        $w('#spDashboard').setAttribute('introducers',    JSON.stringify(introducers));

    } catch (err) {
        console.error('[SP Page] loadData threw:', err);
        $w('#spDashboard').setAttribute('salespeople',    JSON.stringify([]));
        $w('#spDashboard').setAttribute('affiliatelinks', JSON.stringify([]));
        $w('#spDashboard').setAttribute('introducers',    JSON.stringify([]));
    }
}