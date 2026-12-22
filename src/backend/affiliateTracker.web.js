// FILE LOCATION: backend/affiliateTracker.web.js

import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';

const SALESPEOPLE_COLLECTION  = 'Salespeople';
const TAGGED_COLLECTION       = 'TaggedSales';
const WILL_SUBMISSIONS        = 'WillSubmissions';
const AFFILIATE_LINKS         = 'AffiliateLinks';
const TEN_DAYS_MS             = 10 * 24 * 60 * 60 * 1000;

// ── Core tracking function ────────────────────────────────────────────────────

export const trackAffiliateOrder = webMethod(
    Permissions.Anyone,
    async ({ affiliateKey, affiliateDate, order }) => {
        try {
            console.log('[affiliateTracker] trackAffiliateOrder — order:', order.number, '| affiliateKey:', affiliateKey);

            // 1. Check 10-day window
            const age = Date.now() - Number(affiliateDate);
            if (age > TEN_DAYS_MS) {
                console.log('[affiliateTracker] Attribution expired');
                return { success: false, reason: 'Attribution expired' };
            }

            // 2. Duplicate guard
            const alreadyTagged = await wixData.query(TAGGED_COLLECTION)
                .eq('wixOrderId', order._id)
                .find({ suppressAuth: true });

            if (alreadyTagged.items.length > 0) {
                console.log('[affiliateTracker] Already tagged');
                return { success: false, reason: 'Already tagged' };
            }

            // 3. Look up the AffiliateLinks record using affiliateKey
            const linkRecord = await wixData.get(AFFILIATE_LINKS, affiliateKey, { suppressAuth: true });
            if (!linkRecord) {
                console.error('[affiliateTracker] No affiliate link found for key:', affiliateKey);
                return { success: false, reason: 'Affiliate link not found' };
            }
            console.log('[affiliateTracker] Affiliate link found — salesperson:', linkRecord.salespersonName, '| hasIntroducer:', linkRecord.hasIntroducer);

            // 4. Look up the salesperson
            const sp = await wixData.get(SALESPEOPLE_COLLECTION, linkRecord.salespersonId, { suppressAuth: true });
            if (!sp) {
                console.error('[affiliateTracker] No salesperson found for id:', linkRecord.salespersonId);
                return { success: false, reason: 'Salesperson not found' };
            }
            console.log('[affiliateTracker] Salesperson found:', sp.name);

            // 5. Determine will type and calculate will products total
            const SINGLE_WILL_PRODUCT_ID = 'cb99bcaf-8205-15e1-80dd-ed0e78753c46';
            const MIRROR_WILL_PRODUCT_ID = 'da1479ae-3516-f0fb-5f58-44bd7ca5ca7b';

            const lineItems = order.lineItems || [];
            const willItems = lineItems.filter(i => {
                const byId   = i.productId === SINGLE_WILL_PRODUCT_ID || i.productId === MIRROR_WILL_PRODUCT_ID;
                const byName = (i.name || '').toLowerCase().includes('single will') || (i.name || '').toLowerCase().includes('mirror will');
                return byId || byName;
            });
            const hasSingle = willItems.some(i => i.productId === SINGLE_WILL_PRODUCT_ID || (i.name || '').toLowerCase().includes('single will'));
            const hasMirror = willItems.some(i => i.productId === MIRROR_WILL_PRODUCT_ID || (i.name || '').toLowerCase().includes('mirror will'));
            const willType     = hasSingle && hasMirror ? 'both' : hasSingle ? 'single' : hasMirror ? 'mirror' : 'unknown';

            // Sum will product prices only
            const willProductsTotal = parseFloat(
                willItems.reduce((sum, i) => sum + (Number(i.price) * Number(i.quantity || 1)), 0).toFixed(2)
            );
            console.log('[affiliateTracker] Will type:', willType, '| willProductsTotal:', willProductsTotal);

            // if (willProductsTotal <= 0) {
            //     console.log('[affiliateTracker] Will products total is zero — skipping tag');
            //     return { success: false, reason: 'No will products in order' };
            // }

            // 6. Get secure order ID from WillSubmissions
            let secureOrderId = '';
            const willQuery = await wixData.query(WILL_SUBMISSIONS)
                .eq('wixOrderNumber', String(order.number))
                .find({ suppressAuth: true });
            if (willQuery.items.length > 0) {
                secureOrderId = willQuery.items[0].orderId || '';
            }
            console.log('[affiliateTracker] secureOrderId:', secureOrderId || 'not found');

            // 7. Fetch commission config
            const configQuery = await wixData.query('CommissionConfig')
                .eq('configKey', 'main')
                .find({ suppressAuth: true });

            if (configQuery.items.length === 0) {
                console.error('[affiliateTracker] CommissionConfig not found');
                return { success: false, reason: 'Commission config missing' };
            }

            const { wixFeePercent, companyFlatFee: introducerFee, spSplitPercent } = configQuery.items[0];
            console.log('[affiliateTracker] Config:', { wixFeePercent, introducerFee, spSplitPercent });

            // 8. Calculate commission
            // Step 1: Deduct Wix fee from will products total
            const wixFeeDeducted = parseFloat((willProductsTotal * (wixFeePercent / 100)).toFixed(2));
            const residual       = parseFloat((willProductsTotal - wixFeeDeducted).toFixed(2));

            // Step 2: Deduct introducer fee if applicable
            const hasIntroducer      = linkRecord.hasIntroducer === true;
            const introducerCommission = hasIntroducer ? parseFloat(introducerFee.toFixed(2)) : 0;
            const netAfterIntroducer   = parseFloat(Math.max(0, residual - introducerCommission).toFixed(2));

            // Step 3: SP gets 50% of what remains
            const spCommission = parseFloat((netAfterIntroducer * (spSplitPercent / 100)).toFixed(2));

            console.log('[affiliateTracker] Commission breakdown:', {
                willProductsTotal,
                wixFeeDeducted,
                residual,
                introducerCommission,
                netAfterIntroducer,
                spCommission
            });

            // 9. Insert TaggedSales
            const tagged = await wixData.insert(TAGGED_COLLECTION, {
                wixOrderId:           order._id,
                wixOrderNumber:       String(order.number),
                secureOrderId,
                customerName:         `${order.buyerInfo.firstName} ${order.buyerInfo.lastName}`.trim(),
                customerEmail:        order.buyerInfo.email,
                willType,
                willProductsTotal,
                wixFeeDeducted,
                introducerCommission,
                spCommission,
                salespersonId:        sp._id,
                salespersonName:      sp.name,
                introducerName:       hasIntroducer ? (linkRecord.introducerName || '') : '',
                dateOfSale:           new Date()
            }, { suppressAuth: true });

            console.log('[affiliateTracker] TaggedSales inserted — _id:', tagged._id);

            return {
                success:         true,
                taggedSaleId:    tagged._id,
                salespersonName: sp.name,
                spCommission
            };

        } catch (err) {
            console.error('[affiliateTracker] trackAffiliateOrder error:', err);
            return { success: false, reason: err.message };
        }
    }
);

// ── Validate affiliate key ────────────────────────────────────────────────────
// Called from masterPage.js before saving to localStorage.
// Only saves to localStorage if the key exists in AffiliateLinks.

export const validateAffiliateKey = webMethod(
    Permissions.Anyone,
    async ({ affiliateKey }) => {
        try {
            const linkRecord = await wixData.get(AFFILIATE_LINKS, affiliateKey, { suppressAuth: true });
            if (!linkRecord) {
                console.log('[affiliateTracker] validateAffiliateKey — invalid key:', affiliateKey);
                return { valid: false };
            }
            console.log('[affiliateTracker] validateAffiliateKey — valid key:', affiliateKey);
            return { valid: true };
        } catch (err) {
            console.error('[affiliateTracker] validateAffiliateKey error:', err);
            return { valid: false };
        }
    }
);

// ── Get all tagged sales ──────────────────────────────────────────────────────

export const getAllTaggedSales = webMethod(
    Permissions.Anyone,
    async () => {
        try {
            const result = await wixData.query(TAGGED_COLLECTION)
                .descending('dateOfSale')
                .limit(500)
                .find({ suppressAuth: true });

            return { success: true, items: result.items };
        } catch (err) {
            console.error('[affiliateTracker] getAllTaggedSales error:', err);
            return { success: false, error: err.message };
        }
    }
);

// ── TEST FUNCTION ─────────────────────────────────────────────────────────────
// Run directly from the Wix backend panel using the blue Run button.
// No frontend call needed — uses a fake order object.
//
// BEFORE RUNNING:
//   1. Paste a real _id from your AffiliateLinks CMS collection into TEST_AFFILIATE_KEY
//   2. Make sure CommissionConfig has a record with configKey = "main"

export const testTrackAffiliateOrder = webMethod(
    Permissions.Anyone,
    async () => {

        // ── UPDATE THIS WITH A REAL AffiliateLinks _id ────────────────────────
        const TEST_AFFILIATE_KEY = 'd4cfc144-c0dd-49b7-bb9e-31644e39c52e';
        // ─────────────────────────────────────────────────────────────────────

        const fakeOrder = {
            _id:      'TEST-ORDER-' + Date.now(),
            number:   92191,
            buyerInfo: {
                firstName: 'Test',
                lastName:  'Buyer',
                email:     'testbuyer@orbitalwills.co.uk'
            },
            lineItems: [
                { name: 'Mirror Will', price: 25, quantity: 1 },
                { name: 'Single Will', price: 15, quantity: 1 },
                { name: 'Hard Copy Posted', price: 10, quantity: 1 }  // should be excluded from calculation
            ],
            totals: { total: 159 }
        };

        console.log('[TEST] Running testTrackAffiliateOrder...');
        console.log('[TEST] affiliateKey:', TEST_AFFILIATE_KEY);
        console.log('[TEST] fake order _id:', fakeOrder._id);

        const result = await trackAffiliateOrder({
            affiliateKey:  TEST_AFFILIATE_KEY,
            affiliateDate: Date.now(),
            order:         fakeOrder
        });

        console.log('[TEST] Result:', JSON.stringify(result));
        return result;
    }
);

// ── SEED COMMISSION CONFIG ────────────────────────────────────────────────────
// Run this ONCE from the Wix backend panel blue Run button.
// wixFeePercent  = 2     (2% flat Wix fee)
// companyFlatFee = 5     (£5 introducer fee — reusing existing field name)
// spSplitPercent = 50    (SP gets 50% of net after deductions)

export const seedCommissionConfig = webMethod(
    Permissions.Anyone,
    async () => {
        try {
            const existing = await wixData.query('CommissionConfig')
                .find({ suppressAuth: true });

            console.log('[seedConfig] Existing records:', existing.totalCount);

            if (existing.totalCount > 0) {
                const updated = await wixData.update('CommissionConfig', {
                    ...existing.items[0],
                    configKey:      'main',
                    wixFeePercent:  2,
                    companyFlatFee: 5,
                    spSplitPercent: 50,
                    notes:          'Wix fee 2%, introducer flat fee £5 (companyFlatFee), SP gets 50% of net'
                }, { suppressAuth: true });
                console.log('[seedConfig] Updated:', JSON.stringify(updated));
                return { success: true, action: 'updated', config: updated };
            }

            const inserted = await wixData.insert('CommissionConfig', {
                configKey:      'main',
                wixFeePercent:  2,
                companyFlatFee: 5,
                spSplitPercent: 50,
                notes:          'Wix fee 2%, introducer flat fee £5 (companyFlatFee), SP gets 50% of net'
            }, { suppressAuth: true });
            console.log('[seedConfig] Inserted:', JSON.stringify(inserted));
            return { success: true, action: 'created', config: inserted };

        } catch (err) {
            console.error('[seedConfig] Error:', err);
            return { success: false, error: err.message };
        }
    }
);