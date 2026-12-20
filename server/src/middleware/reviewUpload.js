const os = require('node:os');
const multer = require('multer');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const sharp = require('sharp');
const ffprobe = require('ffprobe-static');

const run = promisify(execFile);

const uploadsDir = process.env.VERCEL
  ? path.join(os.tmpdir(), 'computerhub')
  : path.resolve(__dirname, '../../uploads');

const tempDir = path.join(
  uploadsDir,
  'review-temp'
);

const mediaDir = path.join(
  uploadsDir,
  'reviews'
);

fs.mkdirSync(tempDir, { recursive: true });
fs.mkdirSync(mediaDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: tempDir,

    filename: (_req, _file, cb) => {
      cb(null, randomUUID() + '.tmp');
    }
  }),

  limits: {
    files: 6,
  fileSize: 30 * 1024 * 1024,
    fields: 3,
    parts: 10
  },

  fileFilter: (_req, file, cb) => {
    const allowed = file.fieldname === 'images'
      ? ['image/jpeg', 'image/png', 'image/webp']
      : file.fieldname === 'video'
        ? ['video/mp4', 'video/webm']
        : [];

    if (!allowed.includes(file.mimetype)) {
      return cb(
        new Error('Định dạng tệp không được hỗ trợ.')
      );
    }

    cb(null, true);
  }
}).fields([
  { name: 'images', maxCount: 5 },
  { name: 'video', maxCount: 1 }
]);






function receiveReviewFiles(req, res, next) {

  upload(req, res, async error => {

    try {

      // Kiểm tra lỗi do Multer trả về
      if (error) {

        await cleanupTemp(req);

        return res.status(400).json({
          success: false,
          message:
            'Tệp không hợp lệ. Tối đa 5 ảnh và 1 video.'
        });

      }

      // Lấy danh sách tất cả file được gửi lên
      const files = allUploaded(req);

      // Cộng tổng dung lượng các file
      const totalBytes = files.reduce(
        (sum, file) => sum + file.size,
        0
      );

      // Giới hạn tổng dung lượng khi chạy Vercel
      if (
        process.env.VERCEL &&
        totalBytes > 4 * 1024 * 1024
      ) {

        await cleanupTemp(req);

        return res.status(413).json({
          success: false,
          message:
            'Tổng dung lượng ảnh và video không được vượt quá 4 MiB.'
        });

      }

      // Hợp lệ thì cho phép xử lý tiếp
      return next();

    } catch (error) {

      return next(error);

    }

  });

}






function allUploaded(req) {
  return Object.values(req.files || {}).flat();
}

async function removePaths(paths) {

  await Promise.all(

    paths.map(async file => {

      try {

        if (file.startsWith('https://')) {

          const { del } = await import('@vercel/blob');

          await del(file);

        } else {

          await fsp.unlink(file);

        }

      } catch (error) {

        console.warn(
          'Không dọn được media:',
          error.name
        );

      }

    })

  );

}

async function cleanupTemp(req) {
  await removePaths(
    allUploaded(req).map(file => file.path)
  );
}

async function videoDuration(filePath) {
  const { stdout } = await run(ffprobe.path, [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath
  ], {
    timeout: 15000
  });

  return Number(stdout.trim());
}

async function publishMedia(
  localPath,
  name,
  savedPaths
) {

  if (!process.env.VERCEL) {
    return '/review-media/' + name;
  }

  const { put } = await import('@vercel/blob');

  const buffer = await fsp.readFile(localPath);

  const blob = await put(
    'reviews/' + name,
    buffer,
    {
      access: 'public',
      addRandomSuffix: false
    }
  );

  savedPaths.push(blob.url);

  await fsp.unlink(localPath).catch(() => {});

  return blob.url;

}

async function saveReviewMedia(req) {
  const images = req.files?.images || [];
  const videos = req.files?.video || [];

  const savedPaths = [];
  const savedImages = [];

  let videoUrl = null;

  try {
    const { fileTypeFromFile } =
      await import('file-type');

    for (const img of images) {
      const kind = await fileTypeFromFile(img.path);

      if (
        ![
          'image/jpeg',
          'image/png',
          'image/webp'
        ].includes(kind?.mime) ||
       img.size > 5 * 1024 * 1024
      ) {
        throw new Error(
          'Ảnh phải là JPG/PNG/WebP và không quá 5 MB.'
        );
      }

      const name = randomUUID() + '.webp';
      const target = path.join(mediaDir, name);

      savedPaths.push(target);

      await sharp(img.path, {
        limitInputPixels: 40000000
      })
        .rotate()
        .resize(1600, 1600, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .webp({ quality: 82 })
        .toFile(target);

     savedImages.push(
  await publishMedia(target, name, savedPaths)
);
    }

    if (videos.length) {
      const video = videos[0];

      const kind = await fileTypeFromFile(
        video.path
      );

      if (
        !['video/mp4', 'video/webm'].includes(
          kind?.mime
        )
      ) {
        throw new Error(
          'Video phải có định dạng MP4 hoặc WebM.'
        );
      }

      let seconds;

      try {
        seconds = await videoDuration(video.path);
      } catch {
        throw new Error(
          'Video không đọc được hoặc không đúng định dạng.'
        );
      }

      if (
        !Number.isFinite(seconds) ||
        seconds <= 0 ||
        seconds > 30
      ) {
        throw new Error(
          'Video có thể dài tối đa 30 giây.'
        );
      }

      const extension = kind.mime === 'video/mp4'
        ? '.mp4'
        : '.webm';

      const name = randomUUID() + extension;
      const target = path.join(mediaDir, name);

      savedPaths.push(target);

      await fsp.rename(video.path, target);

     videoUrl = await publishMedia(
  target,
  name,
  savedPaths
);
    }

    return {
      images: savedImages,
      videoUrl,
      savedPaths
    };

  } catch (error) {
    await removePaths(savedPaths);
    throw error;
  }
}

module.exports = {
  mediaDir,
  receiveReviewFiles,
  saveReviewMedia,
  cleanupTemp,
  removePaths
};
