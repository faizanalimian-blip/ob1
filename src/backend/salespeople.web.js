// FILE LOCATION: backend/salespeople.web.js

import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';

const SALESPEOPLE_COLLECTION  = 'Salespeople';
const INTRODUCERS_COLLECTION  = 'Introducers';
const AFFILIATE_LINKS         = 'AffiliateLinks';
const BASE_URL                = 'https://www.orbitalwills.co.uk/?affiliateKey=';

// ── Get all salespeople ───────────────────────────────────────────────────────

export const getAllSalespeople = webMethod(
    Permissions.Anyone,
    async () => {
        try {
            const result = await wixData.query(SALESPEOPLE_COLLECTION)
                .descending('_createdDate')
                .limit(500)
                .find({ suppressAuth: true });

            return { success: true, items: result.items };
        } catch (err) {
            console.error('[salespeople] getAllSalespeople error:', err);
            return { success: false, error: err.message };
        }
    }
);

// ── Add salesperson ───────────────────────────────────────────────────────────

export const addSalesperson = webMethod(
    Permissions.Anyone,
    async ({ name, email, company }) => {
        try {
            // Duplicate check by email
            const existing = await wixData.query(SALESPEOPLE_COLLECTION)
                .eq('email', email.toLowerCase().trim())
                .find({ suppressAuth: true });

            if (existing.items.length > 0) {
                const existingSP = existing.items[0];
                console.log('[salespeople] Duplicate email found:', email);
                return {
                    success:      false,
                    duplicate:    true,
                    existingId:   existingSP._id,
                    existingName: existingSP.name
                };
            }

            const inserted = await wixData.insert(SALESPEOPLE_COLLECTION, {
                name:        name.trim(),
                email:       email.toLowerCase().trim(),
                companyName: company.trim()
            }, { suppressAuth: true });

            console.log('[salespeople] New salesperson inserted — _id:', inserted._id);
            return { success: true, newId: inserted._id, name: inserted.name };

        } catch (err) {
            console.error('[salespeople] addSalesperson error:', err);
            return { success: false, error: err.message };
        }
    }
);

// ── Get introducers by salesperson ────────────────────────────────────────────

export const getIntroducersBySP = webMethod(
    Permissions.Anyone,
    async ({ salespersonId }) => {
        try {
            const result = await wixData.query(INTRODUCERS_COLLECTION)
                .eq('salespersonId', salespersonId)
                .ascending('name')
                .find({ suppressAuth: true });

            return { success: true, items: result.items };
        } catch (err) {
            console.error('[salespeople] getIntroducersBySP error:', err);
            return { success: false, error: err.message };
        }
    }
);

// ── Add introducer ────────────────────────────────────────────────────────────
// Duplicate check: same name under the same salesperson is not allowed.

export const addIntroducer = webMethod(
    Permissions.Anyone,
    async ({ name, email, salespersonId, salespersonName }) => {
        try {
            // Duplicate check — by name globally (introducers are shared across all SPs)
            const existing = await wixData.query(INTRODUCERS_COLLECTION)
                .eq('name', name.trim())
                .find({ suppressAuth: true });

            if (existing.items.length > 0) {
                const dup = existing.items[0];
                console.log('[salespeople] Duplicate introducer:', name);
                return {
                    success:       false,
                    duplicate:     true,
                    existingId:    dup._id,
                    existingName:  dup.name
                };
            }

            const inserted = await wixData.insert(INTRODUCERS_COLLECTION, {
                name:            name.trim(),
                email:           (email || '').trim(),
                salespersonId,
                salespersonName: salespersonName.trim(),
                dateAdded:       new Date()
            }, { suppressAuth: true });

            console.log('[salespeople] New introducer inserted — _id:', inserted._id);
            return {
                success:          true,
                introducerId:     inserted._id,
                introducerName:   inserted.name,
                introducerEmail:  inserted.email || ''
            };

        } catch (err) {
            console.error('[salespeople] addIntroducer error:', err);
            return { success: false, error: err.message };
        }
    }
);

// ── Get all introducers ───────────────────────────────────────────────────────

export const getAllIntroducers = webMethod(
    Permissions.Anyone,
    async () => {
        try {
            const result = await wixData.query(INTRODUCERS_COLLECTION)
                .ascending('name')
                .limit(1000)
                .find({ suppressAuth: true });

            return { success: true, items: result.items };
        } catch (err) {
            console.error('[salespeople] getAllIntroducers error:', err);
            return { success: false, error: err.message };
        }
    }
);

// ── Generate affiliate link ───────────────────────────────────────────────────
// introducerId and introducerName must come from the Introducers CMS record.
// The AffiliateLinks record _id becomes the affiliateKey in the URL.

export const generateAffiliateLink = webMethod(
    Permissions.Anyone,
    async ({ salespersonId, salespersonName, introducerId, introducerName }) => {
        try {
            const hasIntroducer = !!(introducerId && introducerId.trim() !== '');

            // Duplicate guard — prevent same SP + introducer combo being linked twice
            if (hasIntroducer) {
                const dupCheck = await wixData.query(AFFILIATE_LINKS)
                    .eq('salespersonId', salespersonId)
                    .eq('introducerId', introducerId.trim())
                    .find({ suppressAuth: true });
                if (dupCheck.items.length > 0) {
                    console.log('[salespeople] Duplicate introducer link blocked — SP:', salespersonId, '| introducer:', introducerId);
                    return { success: false, error: 'A link for this introducer already exists for this salesperson.' };
                }
            } else {
                // Duplicate guard for no-introducer link
                const dupCheck = await wixData.query(AFFILIATE_LINKS)
                    .eq('salespersonId', salespersonId)
                    .eq('hasIntroducer', false)
                    .find({ suppressAuth: true });
                if (dupCheck.items.length > 0) {
                    console.log('[salespeople] Duplicate SP link blocked — SP:', salespersonId);
                    return { success: false, error: 'A direct link already exists for this salesperson.' };
                }
            }

            const inserted = await wixData.insert(AFFILIATE_LINKS, {
                salespersonId,
                salespersonName:  salespersonName.trim(),
                introducerId:     hasIntroducer ? introducerId.trim() : '',
                introducerName:   hasIntroducer ? introducerName.trim() : '',
                hasIntroducer,
                generatedLink:    '',
                dateCreated:      new Date()
            }, { suppressAuth: true });

            const generatedLink = BASE_URL + inserted._id;

            await wixData.update(AFFILIATE_LINKS, {
                ...inserted,
                generatedLink
            }, { suppressAuth: true });

            console.log('[salespeople] AffiliateLink generated — _id:', inserted._id, '| hasIntroducer:', hasIntroducer);

            return {
                success:        true,
                linkId:         inserted._id,
                generatedLink,
                hasIntroducer,
                introducerId:   hasIntroducer ? introducerId.trim() : '',
                introducerName: hasIntroducer ? introducerName.trim() : ''
            };

        } catch (err) {
            console.error('[salespeople] generateAffiliateLink error:', err);
            return { success: false, error: err.message };
        }
    }
);

// ── Get all affiliate links ───────────────────────────────────────────────────

export const getAllAffiliateLinks = webMethod(
    Permissions.Anyone,
    async () => {
        try {
            const result = await wixData.query(AFFILIATE_LINKS)
                .ascending('salespersonName')
                .limit(1000)
                .find({ suppressAuth: true });

            return { success: true, items: result.items };
        } catch (err) {
            console.error('[salespeople] getAllAffiliateLinks error:', err);
            return { success: false, error: err.message };
        }
    }
);

// ── Edit salesperson ──────────────────────────────────────────────────────────

export const editSalesperson = webMethod(
    Permissions.Anyone,
    async ({ id, name, email }) => {
        try {
            const existing = await wixData.get(SALESPEOPLE_COLLECTION, id, { suppressAuth: true });
            if (!existing) return { success: false, error: 'Salesperson not found' };

            const updated = await wixData.update(SALESPEOPLE_COLLECTION, {
                ...existing,
                name:  name.trim(),
                email: email.toLowerCase().trim()
            }, { suppressAuth: true });

            console.log('[salespeople] Salesperson updated — _id:', id);
            return { success: true, updatedId: updated._id, updatedName: updated.name, updatedEmail: updated.email };
        } catch (err) {
            console.error('[salespeople] editSalesperson error:', err);
            return { success: false, error: err.message };
        }
    }
);

// ── Edit introducer ───────────────────────────────────────────────────────────

export const editIntroducer = webMethod(
    Permissions.Anyone,
    async ({ id, name, email }) => {
        try {
            const existing = await wixData.get(INTRODUCERS_COLLECTION, id, { suppressAuth: true });
            if (!existing) return { success: false, error: 'Introducer not found' };

            const updated = await wixData.update(INTRODUCERS_COLLECTION, {
                ...existing,
                name:  name.trim(),
                email: (email || '').trim()
            }, { suppressAuth: true });

            console.log('[salespeople] Introducer updated — _id:', id);
            return { success: true, updatedId: updated._id, updatedName: updated.name, updatedEmail: updated.email || '' };
        } catch (err) {
            console.error('[salespeople] editIntroducer error:', err);
            return { success: false, error: err.message };
        }
    }
);