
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

const tempDir = path.resolve(
  __dirname,
  '../../uploads/review-temp'
);

const mediaDir = path.resolve(
  __dirname,
  '../../uploads/reviews'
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
  upload(req, res, error => {
    if (error) {
      return res.status(400).json({
        success: false,
        message:
          'Tối đa 5 ảnh và 1 video; ' +
          'video không quá 30 MB.'
      });
    }

    next();
  });
}

function allUploaded(req) {
  return Object.values(req.files || {}).flat();
}

async function removePaths(paths) {
  await Promise.all(
    paths.map(p =>
      fsp.unlink(p).catch(() => {})
    )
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

      savedImages.push('/review-media/' + name);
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

      videoUrl = '/review-media/' + name;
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
