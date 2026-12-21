const fs = require('node:fs');
const path = require('node:path');

const source = path.join(
  __dirname,
  'client',
  'public'
);

const destination = path.join(
  __dirname,
  'public'
);

if (!fs.existsSync(source)) {
  throw new Error(
    'Không tìm thấy thư mục client/public'
  );
}

fs.cpSync(source, destination, {
  recursive: true,
  force: true
});

console.log(
  'Đã chuẩn bị tài nguyên tĩnh cho Vercel.'
);