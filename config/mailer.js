/**
 * Mailer Configuration
 * Creates and exports a reusable Nodemailer transporter.
 */
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

/**
 * Send a match notification email.
 * @param {string} to - Recipient email address
 * @param {string} subject - Email subject
 * @param {Object} data - { userName, itemTitle, matchTitle, matchScore, itemImage, matchImage, loginUrl }
 */
const sendMatchEmail = async (to, subject, data) => {
    const { userName, itemTitle, matchTitle, matchScore, itemImage, matchImage, loginUrl } = data;

    const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:auto;border:1px solid #e0e0e0;border-radius:12px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:30px;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:24px;">🔍 Potential Match Found!</h1>
      </div>
      <div style="padding:30px;">
        <p style="font-size:16px;color:#333;">Hi <strong>${userName}</strong>,</p>
        <p style="font-size:15px;color:#555;">Great news! We found a potential match for your item.</p>
        
        <div style="display:flex;gap:20px;margin:20px 0;">
          <div style="flex:1;text-align:center;">
            <h3 style="color:#6366f1;margin-bottom:8px;">Your Item</h3>
            ${itemImage ? `<img src="${loginUrl.replace('/auth/login', '')}${itemImage}" alt="Your item" style="width:100%;max-width:200px;border-radius:8px;"/>` : ''}
            <p style="font-weight:600;color:#333;">${itemTitle}</p>
          </div>
          <div style="flex:1;text-align:center;">
            <h3 style="color:#8b5cf6;margin-bottom:8px;">Matched Item</h3>
            ${matchImage ? `<img src="${loginUrl.replace('/auth/login', '')}${matchImage}" alt="Matched item" style="width:100%;max-width:200px;border-radius:8px;"/>` : ''}
            <p style="font-weight:600;color:#333;">${matchTitle}</p>
          </div>
        </div>

        <div style="background:#f0f0ff;padding:15px;border-radius:8px;text-align:center;margin:20px 0;">
          <p style="margin:0;color:#6366f1;font-size:18px;font-weight:700;">Match Score: ${Math.round(matchScore * 100)}%</p>
        </div>

        <div style="text-align:center;margin-top:25px;">
          <a href="${loginUrl}" style="background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;text-decoration:none;padding:14px 32px;border-radius:8px;font-size:16px;font-weight:600;display:inline-block;">
            View Match Details
          </a>
        </div>
      </div>
      <div style="background:#f9fafb;padding:15px;text-align:center;border-top:1px solid #e0e0e0;">
        <p style="margin:0;color:#999;font-size:12px;">Smart Lost &amp; Found Management System</p>
      </div>
    </div>
  `;

    try {
        await transporter.sendMail({
            from: `"Lost & Found System" <${process.env.EMAIL_USER}>`,
            to,
            subject,
            html,
        });
        console.log(`📧 Email sent to ${to}`);
    } catch (err) {
        console.error(`❌ Email failed to ${to}: ${err.message}`);
        // Non-blocking: don't throw — the app should continue even if email fails
    }
};

module.exports = { transporter, sendMatchEmail };
