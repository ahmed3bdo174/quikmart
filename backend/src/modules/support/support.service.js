const env = require("../../config/env");
const mailer = require("../../config/mailer");
const ApiError = require("../../utils/ApiError");

const SUPPORT_EMAIL = "owner@quikmart.com";
const escapeHtml = (value) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });

const sendRequest = async ({ fullName, email, orderNumber, subject, message }) => {
  if (!env.smtp.host) {
    throw ApiError.serviceUnavailable("Customer support email is not configured");
  }

  const details = [
    `Name: ${fullName}`,
    `Email: ${email}`,
    ...(orderNumber ? [`Order number: ${orderNumber}`] : []),
    "",
    message,
  ].join("\n");
  const htmlDetails = escapeHtml(details).replace(/\n/g, "<br>");

  await mailer.sendEmail({
    to: SUPPORT_EMAIL,
    replyTo: email,
    subject: `Customer support request: ${subject}`,
    text: details,
    html: `<p>${htmlDetails}</p>`,
  });
};

module.exports = { sendRequest };
