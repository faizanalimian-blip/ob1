import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';

const SINGLE_WILL_COLLECTION = 'WixForms/f4cc2388-5e83-4876-a3e2-55afe4d54ec7';
const MIRROR_WILL_COLLECTION = 'WixForms/c1583b91-7bdf-4cc2-95bc-7690981db0a8';

export const getFormSubmission = webMethod(
    Permissions.Anyone,
    async (orderId, willType) => {
        const collectionId = willType === 'single' 
            ? SINGLE_WILL_COLLECTION 
            : MIRROR_WILL_COLLECTION;

        const result = await wixData.query(collectionId)
            .eq('hidden_order_id', orderId)
            .find({ suppressAuth: true });

        if (result.items.length === 0) {
            return { found: false };
        }

        return {
            found: true,
            formData: result.items[0]
        };
    }
);

export const getAllRecords = webMethod(
    Permissions.Anyone,
    async (collectionId) => {
        const result = await wixData.query(collectionId)
            .limit(50)
            .descending('createdDate')
            .find({ suppressAuth: true });

        return {
            total: result.totalCount,
            items: result.items
        };
    }
);