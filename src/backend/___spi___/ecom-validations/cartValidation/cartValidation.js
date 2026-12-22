export function getValidationViolations(options) {
    const lineItems = options.validationInfo?.lineItems || [];
    const violations = [];

    const SINGLE_WILL_PRODUCT_ID = 'cb99bcaf-8205-15e1-80dd-ed0e78753c46';
    const MIRROR_WILL_PRODUCT_ID = 'da1479ae-3516-f0fb-5f58-44bd7ca5ca7b';

    const singleWillItem = lineItems.find(item =>
        item.catalogReference?.catalogItemId === SINGLE_WILL_PRODUCT_ID
    );

    const mirrorWillItem = lineItems.find(item =>
        item.catalogReference?.catalogItemId === MIRROR_WILL_PRODUCT_ID
    );

    if (singleWillItem && singleWillItem.quantity > 1) {
        violations.push({
            severity: 'ERROR',
            target: {
                lineItem: {
                    name: 'LINE_ITEM_DEFAULT',
                    _id: singleWillItem._id
                }
            },
            description: 'You can only purchase 1 Single Will per order.'
        });
    }

    if (mirrorWillItem && mirrorWillItem.quantity > 1) {
        violations.push({
            severity: 'ERROR',
            target: {
                lineItem: {
                    name: 'LINE_ITEM_DEFAULT',
                    _id: mirrorWillItem._id
                }
            },
            description: 'You can only purchase 1 Mirror Will per order.'
        });
    }

    return { violations };
}