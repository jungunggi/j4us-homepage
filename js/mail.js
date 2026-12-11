'use strict';

const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
require('dotenv').config();

const SERVICE_LABELS = Object.freeze({
  plm: 'PLM · 제품정보·BOM·설계변경 관리',
  dms: 'DMS · 도면·문서·개정 이력 관리',
  mes: 'MES · 작업·공정·생산 실적 관리',
  cad: 'GstarCAD · CAD 도입 문의',
  gstarcad: 'GstarCAD · CAD 도입 문의',
  custom: '맞춤 개발',
  etc: '기타 문의'
});

// Templates are loaded only by the server. Restart the Node process after editing them.
const templateDir = path.join(__dirname, '..', 'mail-templates');
const adminTemplate = fs.readFileSync(path.join(templateDir, 'admin-notification.html'), 'utf8');
const customerTemplate = fs.readFileSync(path.join(templateDir, 'customer-confirmation.html'), 'utf8');
let transporter;

function isEmail(value) {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@<>;,"\\]+@[^\s@<>;,"\\]+\.[^\s@<>;,"\\]+$/.test(value);
}
function cleanHeader(value) {
  return String(value || '').replace(/[\r\n\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 180);
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}
function render(template, values) {
  // Never interpret customer text as HTML or execute template expressions.
  return template.replace(/\{\{([a-z_]+)\}\}/g, (match, key) => {
    if (!Object.prototype.hasOwnProperty.call(values, key)) throw new Error('UNKNOWN_TEMPLATE_VARIABLE');
    const escaped = escapeHtml(values[key]);
    return key === 'message' ? escaped.replace(/\r\n|\r|\n/g, '<br>') : escaped;
  });
}
function getConfig() {
  const sender = String(process.env.EMAIL_USER || '').trim();
  const password = process.env.EMAIL_PASSWORD;
  const admin = String(process.env.ADMIN_EMAIL || 'J4us@j4us.co.kr').trim();
  const replyTo = String(process.env.CONTACT_REPLY_TO || admin).trim();
  if (!isEmail(sender) || !password || !isEmail(admin) || !isEmail(replyTo)) {
    throw new Error('MAIL_CONFIGURATION_REQUIRED');
  }
  return { sender, password, admin, replyTo };
}
function getTransport(config) {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: config.sender, pass: config.password },
      connectionTimeout: 15000,
      greetingTimeout: 10000,
      socketTimeout: 30000
    });
  }
  return transporter;
}
function assertAccepted(info) {
  if (info && ((Array.isArray(info.accepted) && info.accepted.length === 0) ||
      (Array.isArray(info.rejected) && info.rejected.length > 0))) {
    throw new Error('RECIPIENT_REJECTED');
  }
}
function logFailure(stage, error) {
  // Do not log customer information, SMTP responses, credentials or request bodies.
  const code = String(error?.code || '').replace(/[^A-Z0-9_]/gi, '').slice(0, 32) || 'MAIL_ERROR';
  console.error(`[contact-mail] ${stage}: ${code}`);
}

// Compatible with the existing server.js call signature.
async function sendEmail(name, company, tel, email, service, message) {
  let config, transport, adminMail, customerMail;
  try {
    if (email && !isEmail(email)) throw new Error('INVALID_CUSTOMER_EMAIL');
    config = getConfig();
    const label = SERVICE_LABELS[service] || '일반 문의 · 솔루션 미선택';
    const values = {
      name: String(name || ''),
      company_display: String(company || '').trim() || '미입력',
      tel: String(tel || ''),
      email_display: email || '미입력',
      service_label: label,
      message: String(message || '')
    };
    const from = { name: '제이포유솔루션', address: config.sender };
    adminMail = {
      from,
      to: config.admin,
      replyTo: email || config.replyTo,
      subject: `[홈페이지 문의] ${label} | ${cleanHeader(company) || '회사명 미입력'} · ${cleanHeader(name)}`,
      text: [
        '제이포유솔루션 홈페이지 문의',
        `관심 솔루션: ${label}`,
        `회사명: ${values.company_display}`,
        `이름: ${values.name}`,
        `연락처: ${values.tel}`,
        `이메일: ${values.email_display}`,
        '', '문의 내용', values.message,
        '', '고객 개인정보가 포함될 수 있으므로 업무에 필요한 담당자에게만 공유해 주세요.'
      ].join('\n'),
      html: render(adminTemplate, values),
      disableFileAccess: true,
      disableUrlAccess: true
    };
    if (email) {
      customerMail = {
        from,
        to: email,
        replyTo: config.replyTo,
        subject: `[제이포유솔루션] ${cleanHeader(name)}님, 문의가 접수되었습니다.`,
        text: [
          `${values.name}님, 문의해 주셔서 감사합니다.`,
          '문의가 접수되었습니다. 담당자가 내용을 검토한 후 남겨주신 연락처로 안내드리겠습니다.',
          '', `이름: ${values.name}`, `회사명: ${values.company_display}`, `관심 솔루션: ${label}`,
          '', '개인정보 보호를 위해 이 메일에는 연락처와 문의 내용 전체를 표시하지 않습니다.',
          '', '진행 안내', '1. 담당자가 문의 내용을 확인합니다.', '2. 필요하면 추가 정보를 요청드립니다.',
          '3. 검토 결과에 따라 상담을 안내드립니다.',
          '', '추가 문의: J4us@j4us.co.kr', '홈페이지: https://j4us.co.kr/'
        ].join('\n'),
        html: render(customerTemplate, values),
        disableFileAccess: true,
        disableUrlAccess: true
      };
    }
    transport = getTransport(config);
    // Admin notification first: never acknowledge a lead that failed at this step.
    const info = await transport.sendMail(adminMail);
    assertAccepted(info);
  } catch (error) {
    logFailure('admin-notification-failed', error);
    return {
      success: false,
      message: '문의 접수 결과를 확인하지 못했습니다. 중복 제출 전에 대표 연락처로 확인해 주세요.'
    };
  }

  // A confirmation failure must not turn an accepted inquiry into a failed submission.
  let autoReplySent = false;
  if (customerMail) {
    try {
      const info = await transport.sendMail(customerMail);
      assertAccepted(info);
      autoReplySent = true;
    } catch (error) {
      logFailure('customer-confirmation-failed', error);
    }
  }
  return {
    success: true,
    autoReplySent,
    message: customerMail && !autoReplySent
      ? '문의는 접수되었으나 접수 확인 메일을 보내지 못했습니다. 다시 제출하지 않으셔도 되며, 담당자가 확인 후 연락드리겠습니다.'
      : '문의가 접수되었습니다. 담당자가 확인 후 연락드리겠습니다.'
  };
}

module.exports = { sendEmail };
