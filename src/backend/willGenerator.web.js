import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';
import { mediaManager } from 'wix-media-backend';
import { contacts, triggeredEmails } from 'wix-crm-backend';
import { jsPDF } from 'jspdf';
import { newDownloadKey, willDownloadLink } from 'backend/willLinks';

// ─── CONTACT HELPER ───────────────────────────────────────────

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

// ─── MAIN FUNCTION ────────────────────────────────────────────

export const generateAndDeliverWill = webMethod(
    Permissions.Anyone,
    async ({ orderId, willType, formData }) => {
        let record = null;

        try {
            // Step 1: Find CMS record
            const results = await wixData.query('WillSubmissions')
                .eq('orderId', String(orderId))
                .eq('willType', willType)
                .find({ suppressAuth: true });

            if (results.items.length === 0) {
                throw new Error(`No CMS record found for orderId: ${orderId}`);
            }

            record = results.items[0];

            // Step 2: Mark formSubmitted immediately — prevents duplicates
            record = {
                ...record,
                formSubmitted: true,
                status: 'Processing',
                submittedAt: new Date()
            };
            await wixData.update('WillSubmissions', record, { suppressAuth: true });

            // Step 3: Generate PDF(s)
            let pdfBuffers = [];

            if (willType === 'single') {
                const buffer = generateSingleWillPDF(formData);
                pdfBuffers.push({ buffer, fileName: `will_${orderId}.pdf` });
            } else {
                const buffer1 = generateMirrorWillPDF(formData, 1);
                const buffer2 = generateMirrorWillPDF(formData, 2);
                pdfBuffers.push({ buffer: buffer1, fileName: `will_${orderId}_person1.pdf` });
                pdfBuffers.push({ buffer: buffer2, fileName: `will_${orderId}_person2.pdf` });
            }

            // Step 4: Upload PDF(s) to Wix Media
            const wixPdfUrls = [];

            for (const { buffer, fileName } of pdfBuffers) {
                const uploadResult = await mediaManager.upload(
                    `/wills/${orderId}`,
                    buffer,
                    fileName, {
                        mediaOptions: {
                            mimeType: 'application/pdf',
                            mediaType: 'document'
                        },
                        metadataOptions: {
                            isPrivate: false,
                            isVisitorUpload: false
                        }
                    }
                );
                wixPdfUrls.push(uploadResult.fileUrl);
            }

            // Save the files and their permanent links before any email goes out.
            // Never email a getDownloadUrl() link: it expires.
            record = {
                ...record,
                downloadKey: record.downloadKey || newDownloadKey(),
                wixPdfUrl1: wixPdfUrls[0] || '',
                wixPdfUrl2: wixPdfUrls[1] || ''
            };
            const pdfUrls = wixPdfUrls.map((_, i) => willDownloadLink(record, i + 1));
            record.pdfUrl1 = pdfUrls[0] || '';
            record.pdfUrl2 = pdfUrls[1] || '';
            await wixData.update('WillSubmissions', record, { suppressAuth: true });

            // Step 5: Send delivery emails
            if (willType === 'single') {
                const customerNameParts = record.customerName.split(' ');
                const contactId = await getOrCreateContactId(
                    record.customerEmail,
                    customerNameParts[0],
                    customerNameParts.slice(1).join(' ')
                );

                await triggeredEmails.emailContact(
                    'singleWillDeliveryEmail',
                    contactId, {
                        variables: {
                            customerName: record.customerName,
                            pdfUrl: pdfUrls[0]
                        }
                    }
                );
            } else {
                // Email Person 1
                const customerNameParts = record.customerName.split(' ');
                const contactId1 = await getOrCreateContactId(
                    record.customerEmail,
                    customerNameParts[0],
                    customerNameParts.slice(1).join(' ')
                );

                await triggeredEmails.emailContact(
                    'mirrorWillDeliveryEmail',
                    contactId1, {
                        variables: {
                            customerName: record.customerName,
                            pdfUrl1: pdfUrls[0],
                            pdfUrl2: pdfUrls[1] || 'N/A'
                        }
                    }
                );

                // Email Person 2 if partner email provided
                const partnerEmail = formData['email_a445_1'];
                if (partnerEmail) {
                    const partnerName = val(formData['last_name_cb7c']);
                    const contactId2 = await getOrCreateContactId(
                        partnerEmail,
                        partnerName,
                        ''
                    );

                    await triggeredEmails.emailContact(
                        'mirrorWillDeliveryEmail',
                        contactId2, {
                            variables: {
                                customerName: partnerName,
                                pdfUrl1: pdfUrls[0],
                                pdfUrl2: pdfUrls[1] || 'N/A'
                            }
                        }
                    );
                }
            }

            // Step 6: Admin notification
            const adminContactId = await getOrCreateContactId(
                'hello@orbitalwills.co.uk',
                'Jonathan',
                'Fowler'
            );

            await triggeredEmails.emailContact(
                'adminNotificationEmail',
                adminContactId, {
                    variables: {
                        orderId: String(orderId),
                        willType: willType,
                        customerName: record.customerName,
                        customerEmail: record.customerEmail,
                        pdfUrl1: pdfUrls[0] || 'N/A',
                        pdfUrl2: pdfUrls[1] || 'N/A',
                        deliveredAt: new Date().toISOString()
                    }
                }
            );

            // Step 7: Final CMS update
            await wixData.update('WillSubmissions', {
                ...record,
                status: 'Delivered',
                deliveredAt: new Date()
            }, { suppressAuth: true });

            return { success: true };

        } catch (error) {
            console.error('Will delivery error:', error);

            try {
                if (record) {
                    await wixData.update('WillSubmissions', {
                        ...record,
                        status: 'Error',
                        errorLog: error.message
                    }, { suppressAuth: true });
                }

                const adminContactId = await getOrCreateContactId(
                    'hello@orbitalwills.co.uk',
                    'Jonathan',
                    'Fowler'
                );

                await triggeredEmails.emailContact(
                    'errorAlertEmail',
                    adminContactId, {
                        variables: {
                            orderId: String(orderId),
                            willType: willType || 'Unknown',
                            customerName: record ? record.customerName : 'Unknown',
                            customerEmail: record ? record.customerEmail : 'Unknown',
                            errorLog: error.message,
                            errorTime: new Date().toISOString()
                        }
                    }
                );
            } catch (e) {
                console.error('Error in error handler:', e);
            }

            return { success: false, error: error.message };
        }
    }
);

export const testGenerateWill = webMethod(
    Permissions.Anyone,
    async () => {
        return generateAndDeliverWill({
            orderId: 'OW-TEST123456789',
            willType: 'single',
            formData: {
                first_name_and_any_middle_names: 'Faizan Ali',
                last_name_cb7c: 'Mian',
                multi_line_address_330d: {
                    addressLine: '124 Elite Apartments',
                    city: 'Blackpool',
                    subdivision: 'England',
                    postalCode: 'FY1 4JJ',
                    country: 'GB'
                },
                birthday_705e: '1999-01-12',
                email_a445: 'faizanalimian@gmail.com',
                what_is_your_marital_status_1: 'Single',
                do_you_have_any_children: ['No'],
                if_yes_list_their_full_names_and_ages: null,
                do_you_have_any_step_children_or_other_dependents_you_wish_to_in: ['No'],
                if_yes_list_their_full_names_and_ages_1: null,
                if_applicable_would_you_like_to_include_your_spouse_partner_in_y: ['No'],
                if_yes_what_is_your_spouse_partners_full_name: null,
                who_would_you_like_to_act_as_your_executor_full_name: 'James Smith, 10 Baker Street, London, W1U 3BW',
                if_you_d_like_to_add_a_second_executor_add_their_full_name_here: 'Sarah Johnson, 22 Queens Road, Manchester, M2 4WQ',
                if_you_d_like_a_reserve_executor_add_their_full_name_here: null,
                do_you_have_any_specific_instructions_or_restrictions_for_your_e: null,
                if_applicable_would_you_like_to_appoint_guardians_for_your_child: ['No'],
                guardian_1_full_name_and_address: null,
                guardian_2_optional_full_name_and_address: null,
                reserve_guardian_optional_full_name_and_address: null,
                please_indicate_any_specific_wishes_or_guidance_for_your_guardia: null,
                if_you_d_like_to_leave_any_specific_gifts_please_describe_each_b: 'My grandfather clock to my brother Ahmed Mian',
                if_you_d_like_to_leave_anything_to_charity_please_describe_in_de: null,
                clearly_state_who_should_receive_the_rest_of_your_estate_along_w: 'My brother Ahmed Mian — 100%',
                in_case_of_any_beneficiaries_passing_away_if_you_wish_to_include: 'Estate to be divided equally among surviving family members',
                please_include_any_specific_notes_or_conditions_for_any_benefici: null,
                do_you_have_any_preferences_for_your_funeral_arrangements: 'Cremation',
                other_please_specify: null,
                please_specify_where_you_wish_to_be_buried_or_ashes_scattered_if: 'Ashes to be scattered at sea',
                if_you_have_any_other_wishes_or_messages_you_d_like_to_leave_in: 'I would like my family to celebrate my life with a gathering rather than a formal funeral service',
                form_field_26ad: true,
                form_field_81a7: true,
                form_field_e5a1: true,
                form_field_13f9: false,
                hidden_order_id: 'OW-TEST123456789'
            }
        });
    }
);

// ─── HELPERS ──────────────────────────────────────────────────

function val(v) {
    return (v && String(v).trim() !== '') ? String(v).trim() : 'Not Applicable';
}

function makeDoc() {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const margin = 20;
    const pageWidth = 210;
    const contentWidth = pageWidth - margin * 2;
    let y = 25;

    function checkPage(needed = 10) {
        if (y + needed > 275) {
            doc.addPage();
            y = 25;
        }
    }

    function addTitle(text) {
        checkPage(12);
        doc.setFont('times', 'bold');
        doc.setFontSize(13);
        doc.text(text, margin, y); // left aligned — removed center
        y += 8;
    }

    function addSubtitle(text) {
        checkPage(8);
        doc.setFont('times', 'italic');
        doc.setFontSize(11);
        doc.text(text, margin, y); // left aligned
        y += 7;
    }

    function addSectionHeader(text) {
        checkPage(12);
        doc.setFont('times', 'bold');
        doc.setFontSize(11);
        doc.text(text, margin, y);
        y += 7; // removed the underline — no dividers except witness section
    }

    function addText(text, bold = false, indent = 0) {
        checkPage(8);
        doc.setFont('times', bold ? 'bold' : 'normal');
        doc.setFontSize(10);
        const lines = doc.splitTextToSize(String(text), contentWidth - indent);
        lines.forEach(line => {
            checkPage(6);
            doc.text(line, margin + indent, y);
            y += 6;
        });
    }

    function addBlankLine(h = 5) { y += h; }

    function addDivider() {
        checkPage(8);
        y += 3;
        doc.setLineWidth(0.2);
        doc.line(margin, y, pageWidth - margin, y);
        y += 6;
    }

    function addSignatureLine(label) {
        checkPage(8);
        doc.setFont('times', 'normal');
        doc.setFontSize(10);
        doc.text(label, margin, y);
        doc.line(margin + 35, y, margin + 110, y);
        y += 8;
    }

    return { doc, addTitle, addSubtitle, addSectionHeader, addText, addBlankLine, addDivider, addSignatureLine };
}

// ─── ADDRESS HELPER ───────────────────────────────────────────

function formatUKDate(dateStr) {
    if (!dateStr) return 'Not Applicable';
    const parts = String(dateStr).split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
}

function formatAddress(addr) {
    if (!addr) return 'Not Applicable';
    if (typeof addr === 'string') return addr;
    return [addr.addressLine, addr.city, addr.subdivision, addr.postalCode, addr.country]
        .filter(Boolean).join(', ');
}

function generateSingleWillPDF(d) {
    const { doc, addTitle, addSectionHeader, addText, addBlankLine, addDivider, addSignatureLine } = makeDoc();

    // Title
    addTitle('LAST WILL AND TESTAMENT');
    addBlankLine(4);

    // Section 1
    addSectionHeader('1. Personal Details');
    addText(`I, ${val(d.first_name_and_any_middle_names)} ${val(d.last_name_cb7c)}, of ${formatAddress(d.multi_line_address_330d)}, born on ${formatUKDate(d.birthday_705e)}, declare this to be my Last Will and Testament.`);
    addBlankLine(3);
    addText('I revoke all former wills and testamentary dispositions previously made by me.');
    addBlankLine(6);

    // Section 2
    addSectionHeader('2. Marital and Family Status');
    addText(`My current marital status is ${val(d.what_is_your_marital_status_1)}.`);
    addBlankLine(3);
    addText('I have the following children (if any):');
    addText(`• ${val(d.if_yes_list_their_full_names_and_ages)}`, false, 4);
    addBlankLine(3);
    addText('I have the following step-children or dependants whom I wish to include in this will (if any):');
    addText(`• ${val(d.if_yes_list_their_full_names_and_ages_1)}`, false, 4);
    addBlankLine(6);

    // Section 3
    addSectionHeader('3. Executors');
    addText('I appoint the following person(s) to act as the Executor(s) of my Will:');
    addBlankLine(2);
    addText(`1. ${val(d.who_would_you_like_to_act_as_your_executor_full_name)}`, false, 4);
    if (d.if_you_d_like_to_add_a_second_executor_add_their_full_name_here) {
        addText(`2. ${d.if_you_d_like_to_add_a_second_executor_add_their_full_name_here}`, false, 4);
    }
    addBlankLine(3);
    addText('If applicable, I appoint the following reserve executor:');
    addText(`• ${val(d.if_you_d_like_a_reserve_executor_add_their_full_name_here)}`, false, 4);
    addBlankLine(3);
    addText('I give my Executors all powers granted to executors by law.');
    addBlankLine(3);
    addText('Any specific instructions or wishes for my Executors:');
    addText(val(d.do_you_have_any_specific_instructions_or_restrictions_for_your_e), false, 4);
    addBlankLine(6);

    // Section 4
    addSectionHeader('4. Guardians (for children under 18, if applicable)');
    addText('If at my death I have any children under the age of 18, I appoint the following person(s) to act as their guardian(s):');
    addBlankLine(2);
    addText(`• ${val(d.guardian_1_full_name_and_address)}`, false, 4);
     
    if (d.reserve_guardian_optional_full_name_and_address) {
        addBlankLine(2);
        addText(`Reserve Guardian: ${d.reserve_guardian_optional_full_name_and_address}`);
    }
    if (d.please_indicate_any_specific_wishes_or_guidance_for_your_guardia) {
        addBlankLine(2);
        addText(`Guardian wishes: ${d.please_indicate_any_specific_wishes_or_guidance_for_your_guardia}`);
    }
    addBlankLine(6);

    // Section 5
    addSectionHeader('5. Specific Gifts');
    addText('I make the following specific gifts (if any):');
    addBlankLine(2);
    addText(`• ${val(d.if_you_d_like_to_leave_any_specific_gifts_please_describe_each_b)}`, false, 4);
    addBlankLine(6);

    // Section 6
    addSectionHeader('6. Charitable Gifts (if any)');
    addText('I leave the following gifts to charity:');
    addBlankLine(2);
    addText(`• ${val(d.if_you_d_like_to_leave_anything_to_charity_please_describe_in_de)}`, false, 4);
    addBlankLine(6);

    // Section 7
    addSectionHeader('7. Residue of Estate');
    addText('I give the residue of my estate (being everything I own not otherwise disposed of in this Will) as follows:');
    addBlankLine(2);
    addText(`• ${val(d.clearly_state_who_should_receive_the_rest_of_your_estate_along_w)}`, false, 4);
    addBlankLine(3);
    addText('If any beneficiary predeceases me, their share shall pass in accordance with my stated wishes or, failing that, be divided proportionally among the surviving beneficiaries.');
    if (d.in_case_of_any_beneficiaries_passing_away_if_you_wish_to_include) {
        addBlankLine(2);
        addText(d.in_case_of_any_beneficiaries_passing_away_if_you_wish_to_include, false, 4);
    }
    if (d.please_include_any_specific_notes_or_conditions_for_any_benefici) {
        addBlankLine(2);
        addText(`Notes or conditions: ${d.please_include_any_specific_notes_or_conditions_for_any_benefici}`);
    }
    addBlankLine(6);

    // Section 8
    addSectionHeader('8. Funeral Wishes');
    addText('I express the wish that my funeral arrangements be as follows:');
    addBlankLine(2);
    addText(val(d.do_you_have_any_preferences_for_your_funeral_arrangements), false, 4);
    if (d.other_please_specify) {
        addText(d.other_please_specify, false, 4);
    }
    if (d.please_specify_where_you_wish_to_be_buried_or_ashes_scattered_if) {
        addBlankLine(2);
        addText(`Burial / ashes wishes: ${d.please_specify_where_you_wish_to_be_buried_or_ashes_scattered_if}`);
    }
    if (d.if_you_have_any_other_wishes_or_messages_you_d_like_to_leave_in) {
        addBlankLine(2);
        addText(`Final wishes / messages: ${d.if_you_have_any_other_wishes_or_messages_you_d_like_to_leave_in}`);
    }
    addBlankLine(3);
    addText('I understand that these wishes are not legally binding but ask my Executors to respect them.');
    addBlankLine(6);

    // Section 9
    addSectionHeader('9. Declarations');
    addText('I declare that I am over the age of 18, of sound mind, and that I make this Will voluntarily.');
    addBlankLine(6);

    // Section 10 — Signing
    addSectionHeader('10. Signing');
    addText('Signed by the Testator');
    addBlankLine(3);
    addText(`Signed by me, ${val(d.first_name_and_any_middle_names)} ${val(d.last_name_cb7c)}, on this ___ day of __________________ 20___.`);
    addBlankLine(6);
    addSignatureLine('Signature:');
    addBlankLine(6);

    // Witnesses — only divider here
    addDivider();
    addSectionHeader('Witnesses');
    addText('Signed by the Testator in our presence and then by us in their presence.');
    addBlankLine(5);
    addText('Witness 1', true);
    addBlankLine(2);
    addSignatureLine('Name:');
    addSignatureLine('Address:');
    addSignatureLine('Occupation:');
    addSignatureLine('Signature:');
    addSignatureLine('Date:');
    addBlankLine(8);
    addText('Witness 2', true);
    addBlankLine(2);
    addSignatureLine('Name:');
    addSignatureLine('Address:');
    addSignatureLine('Occupation:');
    addSignatureLine('Signature:');
    addSignatureLine('Date:');

    return Buffer.from(doc.output('arraybuffer'));
}

function generateMirrorWillPDF(d, personNumber) {
    const isP1 = personNumber === 1;

    const testatorName = isP1 ? val(d.first_name_and_any_middle_names) : val(d.last_name_cb7c);
    const testatorAddr = formatAddress(isP1 ? d.multi_line_address_330d : d.multi_line_address_330d_1);
    const testatorDOB = isP1 ? val(d.date_of_birth_dd_mm_yyyy) : val(d.date_of_birth_dd_mm_yyyy_1);
    const partnerName = isP1 ? val(d.last_name_cb7c) : val(d.first_name_and_any_middle_names);
    const partnerDOB = isP1 ? val(d.date_of_birth_dd_mm_yyyy_1) : val(d.date_of_birth_dd_mm_yyyy);

    const { doc, addTitle, addSubtitle, addSectionHeader, addText, addBlankLine, addDivider, addSignatureLine } = makeDoc();

    // Title block
    addTitle('LAST WILL AND TESTAMENT');
    addSubtitle('(Mirror Will — Individual Will)');
    addBlankLine(4);
    addTitle('LAST WILL AND TESTAMENT OF');
    addTitle(testatorName.toUpperCase());
    addBlankLine(4);
    addText(`I, ${testatorName}, of ${testatorAddr}, born on ${testatorDOB}, declare this to be my Last Will and Testament. I revoke all former wills and testamentary dispositions previously made by me.`);
    addBlankLine(3);
    addText('This Will is made as part of a pair of mirror wills, intended to reflect the same wishes as the Will made by my partner, although each Will is legally separate.');
    addBlankLine(6);

    // Section 1
    addSectionHeader('1. Interpretation');
    addText(`In this Will:`);
    addBlankLine(2);
    addText(`• "My Partner" refers to ${partnerName}, born on ${partnerDOB}.`, false, 4);
    addBlankLine(2);
    addText('• "My Children" refers to the children and/or dependants listed in Section 3 of this Will.', false, 4);
    addBlankLine(2);
    addText('• References to the singular include the plural and vice versa where the context permits.', false, 4);
    addBlankLine(6);

    // Section 2
    addSectionHeader('2. Relationship Status');
    addText(`At the date of this Will, I am ${val(d.what_is_your_marital_status_1)} with ${partnerName}.`);
    addBlankLine(6);

    // Section 3
    addSectionHeader('3. Children and Dependants');
    addText('I have the following children and/or dependants:');
    addBlankLine(2);
    addText(val(d.if_yes_list_their_full_names_and_ages), false, 4);
    if (d.if_yes_list_their_full_names_and_ages_1) {
        addBlankLine(3);
        addText('Step-children / other dependants:');
        addText(d.if_yes_list_their_full_names_and_ages_1, false, 4);
    }
    addBlankLine(6);

    // Section 4
    addSectionHeader('4. Appointment of Executors');

    const executor1 = val(d.who_would_you_like_to_act_as_your_executor_full_name);
    const executor2 = d.if_you_d_like_to_add_a_second_executor_add_their_full_name_here;
    const reserveExecutor = d.if_you_d_like_a_reserve_executor_add_their_full_name_here;

    if (executor2) {
        addText(`I appoint ${executor1} and ${executor2} to act jointly as the Executors of my Will.`);
    } else {
        addText(`I appoint ${executor1} to be the Executor of my Will.`);
    }

    if (reserveExecutor) {
        addBlankLine(3);
        addText(`If they are unable or unwilling to act, I appoint ${reserveExecutor} to act as substitute Executor.`);
    }

    addBlankLine(3);
    addText('My Executors may employ professional assistance where reasonably required and may reimburse themselves for reasonable expenses incurred in administering my estate.');
    if (d.do_you_have_any_specific_instructions_or_restrictions_for_your_e) {
        addBlankLine(3);
        addText(`Specific instructions for Executors: ${d.do_you_have_any_specific_instructions_or_restrictions_for_your_e}`);
    }
    addBlankLine(6);

    // Section 5
    addSectionHeader('5. Appointment of Guardians');
    addText('(If applicable)');
    addBlankLine(3);
    addText(`If at my death any of my children are under the age of 18 and my Partner has predeceased me or does not survive me, I appoint ${val(d.guardian_1_full_name_and_address)} to be the Guardian(s) of such children.`);
     
    if (d.reserve_guardian_optional_full_name_and_address) {
        addBlankLine(3);
        addText(`Reserve Guardian: ${d.reserve_guardian_optional_full_name_and_address}`);
    }
    addBlankLine(3);
    addText('I express the following wishes and guidance for my Guardians (which are not legally binding):');
    addText(val(d.please_indicate_any_specific_wishes_or_guidance_for_your_guardia), false, 4);
    addBlankLine(6);

    // Section 6
    addSectionHeader('6. Specific Gifts');
    addText('I give the following specific gifts:');
    addBlankLine(2);
    addText(val(d.if_you_d_like_to_leave_any_specific_gifts_please_describe_each_b), false, 4);
    if (d.are_any_of_these_gifts_intended_to_apply_to_only_one_of_you_if_n) {
        addBlankLine(3);
        addText(`Gifts applying to one partner only: ${d.are_any_of_these_gifts_intended_to_apply_to_only_one_of_you_if_n}`);
    }
    if (d.if_you_d_like_to_leave_anything_to_charity_please_describe_in_de) {
        addBlankLine(3);
        addText(`Charitable gifts: ${d.if_you_d_like_to_leave_anything_to_charity_please_describe_in_de}`);
    }
    addBlankLine(3);
    addText('If any beneficiary of a specific gift fails to survive me by 28 days, that gift shall fall into my residuary estate unless otherwise stated.');
    addBlankLine(6);

    // Section 7
    addSectionHeader('7. Main Beneficiaries (Residuary Estate)');
    addText('7.1 If My Partner Survives Me', true);
    addBlankLine(3);
    addText(`If my Partner ${partnerName} survives me by 28 days, I give the whole of my residuary estate to them absolutely.`);
    addBlankLine(5);
    addText('7.2 If My Partner Does Not Survive Me', true);
    addBlankLine(3);
    addText('If my Partner does not survive me by 28 days, or if we both die in circumstances where the order of death is uncertain, I give my residuary estate as follows:');
    addBlankLine(2);
    addText(val(d.clearly_state_who_should_receive_the_rest_of_your_estate_along_w), false, 4);
    if (d.if_one_of_you_passes_away_first_should_the_surviving_partner_inh) {
        addBlankLine(2);
        addText(`Surviving partner inheritance: ${d.if_one_of_you_passes_away_first_should_the_surviving_partner_inh}`);
    }
    if (d.if_no_please_clearly_explain_how_you_would_like_the_estate_to_be) {
        addBlankLine(2);
        addText(`Alternative distribution: ${d.if_no_please_clearly_explain_how_you_would_like_the_estate_to_be}`);
    }
    addBlankLine(5);
    addText('7.3 Substitute Beneficiaries', true);
    addBlankLine(3);
    addText('If any beneficiary named above does not survive me, their share shall pass as follows:');
    addBlankLine(2);
    addText(val(d.in_case_of_any_beneficiaries_passing_away_if_you_wish_to_include), false, 4);
    addBlankLine(5);
    addText('7.4 Variations Between Mirror Wills (If Applicable)', true);
    addBlankLine(3);
    addText('Where the beneficiary arrangements or instructions in this Will differ from those in my Partner\'s Will, the differences are as follows:');
    addBlankLine(2);
    addText(val(d.please_briefly_explain_the_differences_if_applicable), false, 4);
    addBlankLine(6);

    // Section 8
    addSectionHeader('8. Conditions or Special Instructions');
    addText('(If applicable)');
    addBlankLine(3);
    addText('I include the following conditions or special instructions relating to my estate:');
    addBlankLine(2);
    addText(val(d.please_include_any_specific_notes_or_conditions_for_any_benefici), false, 4);
    addBlankLine(6);

    // Section 9
    addSectionHeader('9. Funeral and Final Wishes');
    addText('(Not legally binding)');
    addBlankLine(3);
    addText('I express the following wishes regarding my funeral arrangements and final matters. These wishes are not intended to be legally binding but are provided as guidance to my Executors and family:');
    addBlankLine(2);
    addText(val(d.do_you_have_any_preferences_for_your_funeral_arrangements), false, 4);
    if (d.other_please_specify) addText(d.other_please_specify, false, 4);
    if (d.please_specify_where_you_wish_to_be_buried_or_ashes_scattered_if) {
        addBlankLine(2);
        addText(`Burial / ashes wishes: ${d.please_specify_where_you_wish_to_be_buried_or_ashes_scattered_if}`);
    }
    if (d.if_you_have_any_other_wishes_or_messages_you_d_like_to_leave_in) {
        addBlankLine(2);
        addText(`Final wishes / messages: ${d.if_you_have_any_other_wishes_or_messages_you_d_like_to_leave_in}`);
    }
    addBlankLine(6);

    // Section 10
    addSectionHeader('10. General Powers');
    addText('My Executors shall have all powers conferred upon personal representatives by law, including the power to sell, invest, and distribute my estate as necessary to give effect to this Will.');
    addBlankLine(6);

    // Section 11
    addSectionHeader('11. Declaration');
    addText('I declare that I am over the age of 18, that I understand the nature and effect of making this Will, and that I make it freely and voluntarily.');
    addBlankLine(6);

    // Signature
    addSectionHeader('Signature');
    addText(`Signed by ${testatorName} as their Last Will and Testament:`);
    addBlankLine(6);
    addSignatureLine('Signature:');
    addSignatureLine('Date:');
    addBlankLine(6);

    // Witnesses — only divider here
    addDivider();
    addSectionHeader('Witnesses');
    addText('Signed by the Testator in our presence, and we now sign below in their presence and in the presence of each other.');
    addBlankLine(5);
    addText('Witness 1', true);
    addBlankLine(2);
    addSignatureLine('Full name:');
    addSignatureLine('Address:');
    addSignatureLine('Occupation:');
    addSignatureLine('Signature:');
    addSignatureLine('Date:');
    addBlankLine(8);
    addText('Witness 2', true);
    addBlankLine(2);
    addSignatureLine('Full name:');
    addSignatureLine('Address:');
    addSignatureLine('Occupation:');
    addSignatureLine('Signature:');
    addSignatureLine('Date:');

    return Buffer.from(doc.output('arraybuffer'));
}


export const testGenerateMirrorWill = webMethod(
    Permissions.Anyone,
    async () => {
        return generateAndDeliverWill({
            orderId: 'OW-TESTMIRROR1234',
            willType: 'mirror',
            formData: {
                first_name_and_any_middle_names: 'Faizan Ali',
                last_name_cb7c: 'Testy Testy',
                multi_line_address_330d: {
                    addressLine: '124 Elite Apartments',
                    city: 'Blackpool',
                    subdivision: 'England',
                    postalCode: 'FY1 4JJ',
                    country: 'GB'
                },
                multi_line_address_330d_1: {
                    addressLine: '55 Queen Street',
                    city: 'Manchester',
                    subdivision: 'England',
                    postalCode: 'M2 4WQ',
                    country: 'GB'
                },
                date_of_birth_dd_mm_yyyy: '1990-01-12',
                date_of_birth_dd_mm_yyyy_1: '1992-07-20',
                email_a445: 'faizanalimian@gmail.com',
                email_a445_1: 'faizanalimian@gmail.com',
                date_of_marriage_civil_partnership_if_applicable: '2015-06-10',
                what_is_your_marital_status_1: 'Married',
                do_you_have_any_children: ['Yes'],
                if_yes_list_their_full_names_and_ages: 'Child 1, Child 2',
                if_yes_list_their_full_names_and_ages_1: null,
                who_would_you_like_to_act_as_your_executor_full_name: 'Hercules, 3 King Coel Road, Colchester',
                if_you_d_like_to_add_a_second_executor_add_their_full_name_here: 'Panther, 4 King Coel Road, Colchester',
                if_you_d_like_a_reserve_executor_add_their_full_name_here: 'Reserve Person, 5 Some Street, London',
                do_you_have_any_specific_instructions_or_restrictions_for_your_e: null,
                if_applicable_would_you_like_to_appoint_guardians_for_your_child: ['Yes'],
                guardian_1_full_name_and_address: 'Hercules, 3 King Coel Road, Colchester',
                guardian_2_optional_full_name_and_address: 'Panther, 4 King Coel Road, Colchester',
                reserve_guardian_optional_full_name_and_address: null,
                please_indicate_any_specific_wishes_or_guidance_for_your_guardia: null,
                if_you_d_like_to_leave_any_specific_gifts_please_describe_each_b: 'My watch to my son',
                are_any_of_these_gifts_intended_to_apply_to_only_one_of_you_if_n: null,
                if_you_d_like_to_leave_anything_to_charity_please_describe_in_de: null,
                clearly_state_who_should_receive_the_rest_of_your_estate_along_w: 'Equally between children',
                if_one_of_you_passes_away_first_should_the_surviving_partner_inh: 'Yes',
                if_no_please_clearly_explain_how_you_would_like_the_estate_to_be: null,
                in_case_of_any_beneficiaries_passing_away_if_you_wish_to_include: 'Estate split equally among surviving children',
                are_these_beneficiary_wishes_the_same_for_both_of_you: 'Yes',
                please_briefly_explain_the_differences_if_applicable: null,
                are_the_above_wishes_the_same_for_both_of_you_if_yes_leave_the_b: null,
                please_include_any_specific_notes_or_conditions_for_any_benefici: null,
                do_you_have_any_preferences_for_your_funeral_arrangements: 'Cremation',
                other_please_specify: null,
                please_specify_where_you_wish_to_be_buried_or_ashes_scattered_if: 'Ashes scattered at sea',
                if_you_have_any_other_wishes_or_messages_you_d_like_to_leave_in: null,
                form_field_26ad: true,
                form_field_81a7: true,
                form_field_e5a1: true,
                form_field_13f9: false,
                hidden_order_id: 'OW-TESTMIRROR1234'
            }
        });
    }
);