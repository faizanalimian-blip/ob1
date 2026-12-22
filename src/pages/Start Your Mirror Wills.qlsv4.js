import wixData from 'wix-data';
import { generateAndDeliverWill } from 'backend/willGenerator.web';
import { session } from 'wix-storage-frontend';

let validatedOrderId = null;
let collectedFormData = {};


$w.onReady(function () {
$w('#wixForms1').onFieldValueChange(() => {
    collectedFormData = $w('#wixForms1').getFieldValues();
    console.log('FIELD CHANGED:', JSON.stringify(collectedFormData));
});
    $w('#formSection').collapse();
    $w('#submissionSec').collapse();
    $w('#errorMessage').hide();
    $w('#alreadySubmittedMessage').hide();
    $w('#formText').hide();

    $w('#validateBtn').onClick(async () => {
        const orderId = $w('#orderIdInput').value.trim();

        if (!orderId) {
            $w('#errorMessage').text = 'Please enter your Order ID.';
            $w('#errorMessage').show();
            return;
        }

        try {
            const results = await wixData.query('WillSubmissions')
                .eq('orderId', orderId)
                .eq('willType', 'mirror')
                .find();

            if (results.items.length === 0) {
                $w('#errorMessage').text = 'Order ID not found. Please check your email or contact us at hello@orbitalwills.co.uk';
                $w('#errorMessage').show();
                $w('#alreadySubmittedMessage').hide();
                return;
            }

            const record = results.items[0];

            if (record.formSubmitted === true) {
                $w('#alreadySubmittedMessage').text = 'This order has already been completed. Please check your email for your will documents.';
                $w('#alreadySubmittedMessage').show();
                $w('#errorMessage').hide();
                return;
            }

            // Valid — collapse order ID section, reveal form
            validatedOrderId = orderId;
            $w('#wixForms1').setFieldValues({ hidden_order_id: orderId });
            $w('#errorMessage').hide();
            $w('#alreadySubmittedMessage').hide();
            $w('#orderIdSection').collapse();
            $w('#formSection').expand();

        } catch (error) {
            $w('#errorMessage').text = 'Something went wrong. Please try again or contact us.';
            $w('#errorMessage').show();
            console.error('Validation error:', error);
        }
    });

    // Capture form data before submission
    $w('#wixForms1').onSubmit((formValues) => {
        session.setItem('capturedFormData', JSON.stringify(formValues));
        session.setItem('capturedOrderId', validatedOrderId);
    });

    // After successful submission
    // $w('#wixForms1').onSubmitSuccess(async () => {
    //     // Collapse everything
    //     $w('#formSection').collapse();
    //     $w('#orderIdSection').collapse();

    //     // Show submission success section
    //     $w('#submissionSec').expand();
    //     $w('#formText').text = 'We have received your submission and your mirror wills are now being generated.';
    //     $w('#formText').show();

    //     const orderId = session.getItem('capturedOrderId');
    //     const formDataRaw = session.getItem('capturedFormData');

    //     if (!orderId || !formDataRaw) {
    //         console.error('Missing order ID or form data');
    //         return;
    //     }

    //     const formData = JSON.parse(formDataRaw);
    //     session.removeItem('capturedFormData');
    //     session.removeItem('capturedOrderId');

    //     const result = await generateAndDeliverWill({
    //         orderId: orderId,
    //         willType: 'mirror',
    //         formData: formData
    //     });

    //     if (!result.success) {
    //         console.error('Will delivery failed:', result.error);
    //     }
    // });
$w('#wixForms1').onSubmitSuccess(async () => {
    $w('#formSection').collapse();
    $w('#orderIdSection').collapse();
    $w('#submissionSec').expand();
    $w('#formText').text = 'We have received your submission and your will is now being generated.';
    $w('#formText').show();
    // ← nothing else. events.js handles the rest.
});
    $w('#wixForms1').onSubmitFailure((error) => {
        console.error('Form submission failed:', error);
    });
});