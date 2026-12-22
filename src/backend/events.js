// FILE LOCATION: events.js
//
// No changes needed here for affiliate tracking.
// Affiliate tagging is handled entirely on the thank you page
// via $w('#thankYouPage').getOrder() + trackAffiliateOrder backend call.
//
// This file is unchanged from your original.

import wixData from 'wix-data';
import { contacts, triggeredEmails } from 'wix-crm-backend';
import { generateAndDeliverWill } from 'backend/willGenerator.web';

async function getOrCreateContactId(email, firstName, lastName) {
    const result = await contacts.queryContacts()
        .eq('primaryInfo.email', email)
        .find();

    if (result.items.length > 0) {
        return result.items[0]._id;
    }

    const newContact = await contacts.createContact({
        name: { first: firstName, last: lastName },
        emails: [{ email: email }]
    });

    return newContact._id;
}

async function handleSingleWillOrder(wixOrderNumber, secureOrderId, customerName, customerEmail) {
    await wixData.insert('WillSubmissions', {
        orderId:        secureOrderId,
        wixOrderNumber: String(wixOrderNumber),
        willType:       'single',
        customerName,
        customerEmail,
        formSubmitted:  false,
        status:         'Pending'
    });

    const contactId = await getOrCreateContactId(
        customerEmail,
        customerName.split(' ')[0],
        customerName.split(' ').slice(1).join(' ')
    );

    await triggeredEmails.emailContact('singleWillOrderEmail', contactId, {
        variables: { customerName, orderId: secureOrderId }
    });
}

async function handleMirrorWillOrder(wixOrderNumber, secureOrderId, customerName, customerEmail) {
    await wixData.insert('WillSubmissions', {
        orderId:        secureOrderId,
        wixOrderNumber: String(wixOrderNumber),
        willType:       'mirror',
        customerName,
        customerEmail,
        formSubmitted:  false,
        status:         'Pending'
    });

    const contactId = await getOrCreateContactId(
        customerEmail,
        customerName.split(' ')[0],
        customerName.split(' ').slice(1).join(' ')
    );

    await triggeredEmails.emailContact('mirrorWillOrderEmail', contactId, {
        variables: { customerName, orderId: secureOrderId }
    });
}

function generateSecureOrderId(wixOrderNumber) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let token = '';
    for (let i = 0; i < 12; i++) {
        token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `OW-${token}`;
}

export function wixStores_onOrderPlaced(event) {
    const order          = event.order || event;
    const wixOrderNumber = order.number;
    const customerEmail  = order.buyerInfo.email;
    const customerName   = order.buyerInfo.firstName + ' ' + order.buyerInfo.lastName;
    const lineItems      = order.lineItems;
    const productNames   = lineItems.map(item => item.name);
    const isSingleWill   = productNames.some(name => name === 'Single Will');
    const isMirrorWill   = productNames.some(name => name === 'Mirror Will');
    const secureOrderId  = generateSecureOrderId(wixOrderNumber);

    if (isSingleWill) {
        handleSingleWillOrder(wixOrderNumber, secureOrderId, customerName, customerEmail);
    }

    if (isMirrorWill) {
        handleMirrorWillOrder(wixOrderNumber, secureOrderId, customerName, customerEmail);
    }
}

export function wixStores_onNewOrder(event) {
    const wixOrderId     = event.orderId;
    const wixOrderNumber = event.number;
    const customerEmail  = event.buyerInfo.email;
    const customerName   = event.buyerInfo.firstName + ' ' + event.buyerInfo.lastName;
    const secureOrderId  = generateSecureOrderId(wixOrderNumber);

    wixData.get('Stores/Orders', wixOrderId)
        .then((order) => {
            const productNames = order.lineItems.map(item => item.name);
            const isSingleWill = productNames.some(name => name === 'Single Will');
            const isMirrorWill = productNames.some(name => name === 'Mirror Will');

            if (isSingleWill) handleSingleWillOrder(wixOrderNumber, secureOrderId, customerName, customerEmail);
            if (isMirrorWill) handleMirrorWillOrder(wixOrderNumber, secureOrderId, customerName, customerEmail);
        })
        .catch((error) => {
            console.error('Error fetching order line items:', error);
        });
}

export async function wixForms_onSubmissionCreated(event) {
    console.log('FORM SUBMISSION CREATED:', JSON.stringify(event));

    const formId      = event.entity.formId;
    const submissions = event.entity.submissions;

    const SINGLE_WILL_FORM_ID = 'f4cc2388-5e83-4876-a3e2-55afe4d54ec7';
    const MIRROR_WILL_FORM_ID = 'c1583b91-7bdf-4cc2-95bc-7690981db0a8';

    let willType;
    if (formId === SINGLE_WILL_FORM_ID)      willType = 'single';
    else if (formId === MIRROR_WILL_FORM_ID) willType = 'mirror';
    else {
        console.error('Unknown form ID:', formId);
        return;
    }

    const orderId = submissions['hidden_order_id'];
    if (!orderId) {
        console.error('No order ID in submission for form:', formId);
        return;
    }

    await generateAndDeliverWill({ orderId, willType, formData: submissions });
}


 // Try this instead
export function wixEcom_onOrderCreated(event) {
    console.log('RAW EVENT:', JSON.stringify(event));
    
    const order = event.order || event;
    const orderId = order.number;
    const customerEmail = order.buyerInfo.email;
    const customerName = order.buyerInfo.firstName + ' ' + order.buyerInfo.lastName;
    const lineItems = order.lineItems;
    const productNames = lineItems.map(item => item.name);

    const isSingleWill = productNames.some(name => name === 'Single Will');
    const isMirrorWill = productNames.some(name => name === 'Mirror Will');

    if (isSingleWill) {
        handleSingleWillOrder(orderId, customerName, customerEmail);
    }

    if (isMirrorWill) {
        handleMirrorWillOrder(orderId, customerName, customerEmail);
    }
}