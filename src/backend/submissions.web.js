import { Permissions, webMethod } from "wix-web-module";
import wixData from "wix-data";

// Order ID check for the "Start your will" pages. It returns no customer details,
// so WillSubmissions itself can be restricted to admins.
export const checkWillOrder = webMethod(
  Permissions.Anyone,
  async (orderId, willType) => {
    const results = await wixData.query("WillSubmissions")
      .eq("orderId", String(orderId))
      .eq("willType", willType)
      .find({ suppressAuth: true });

    const record = results.items[0];
    return {
      found: !!record,
      formSubmitted: !!record && record.formSubmitted === true
    };
  }
);

export const createWillSubmission = webMethod(
  Permissions.Anyone,
  async (orderId, willType, customerName, customerEmail, partnerEmail) => {
    const record = {
      orderId: orderId,
      willType: willType,
      customerName: customerName,
      customerEmail: customerEmail,
      partnerEmail: partnerEmail || "",
      formSubmitted: false,
      status: "Pending"
    };

    const result = await wixData.insert("WillSubmissions", record);
    return result;
  }
);