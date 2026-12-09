
require('dotenv').config();

const { PayOS } = require('@payos/node');

async function main() {
  const baseUrl = String(
    process.env.APP_BASE_URL || ''
  ).replace(/\/$/, '');

  if (
    !/^https:\/\//i.test(baseUrl) ||
    !process.env.PAYOS_CLIENT_ID ||
    !process.env.PAYOS_API_KEY ||
    !process.env.PAYOS_CHECKSUM_KEY
  ) {
    throw new Error(
      'Thiếu URL HTTPS công khai hoặc khóa payOS.'
    );
  }

  const payOS = new PayOS({
    clientId: process.env.PAYOS_CLIENT_ID,
    apiKey: process.env.PAYOS_API_KEY,
    checksumKey: process.env.PAYOS_CHECKSUM_KEY
  });

  const webhookUrl =
    `${baseUrl}/api/payos/webhook`;

  await payOS.webhooks.confirm(webhookUrl);

  console.log('Đăng ký webhook thành công.');
}

main().catch(error => {
  console.error('Đăng ký thất bại:', error.message);
  process.exitCode = 1;
});
