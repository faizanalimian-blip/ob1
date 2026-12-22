import { Permissions, webMethod } from "wix-web-module";
import wixData from "wix-data";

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