const express = require('express');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const { randomBytes } = require('node:crypto');
const User = require('../models/User');

const router = express.Router();

function googleEnabled() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    process.env.GOOGLE_REDIRECT_URI
  );
}

function createGoogleClient() {
  return new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save(error => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function sessionUser(user) {
  return {
    id: String(user._id),
    full_name: user.fullName || user.full_name || '',
    email: user.email,
    role: user.role || 'customer',
    authVersion: Number(user.authVersion || 0),
    loyalty_points: Number(user.loyaltyPoints || user.loyalty_points || 0)
  };
}

function authView(res, mode, values = {}, error = null, status = 200) {
  return res.status(status).render('auth', {
    mode,
    values,
    error,
    googleOAuthEnabled: googleEnabled()
  });
}

function getStoredPasswordHash(user) {
  return user.passwordHash || user.password || null;
}

function buildPasswordFields(passwordHash) {
  const data = {};

  // Compatible with the current project model (passwordHash)
  // and with a model that follows the Word schema name (password).
  if (User.schema.path('passwordHash')) data.passwordHash = passwordHash;
  if (User.schema.path('password')) data.password = passwordHash;

  // Fail loudly instead of silently creating an unusable account.
  if (!Object.keys(data).length) {
    throw new Error('User model đang thiếu field passwordHash/password.');
  }

  return data;
}

router.get('/login', (req, res) => {
  if (req.session?.user) return res.redirect('/');
  return authView(res, 'login', { email: '' });
});

router.post('/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  try {
    if (!email || !password) {
      return authView(res, 'login', { email }, 'Vui lòng nhập đầy đủ email và mật khẩu.', 400);
    }

    const user = await User.findOne({ email });

   if (
  !user ||
  user.isActive === false ||
  user.isBanned === true ||
  user.deletedAt
) {
      return authView(res, 'login', { email }, 'Email hoặc mật khẩu không chính xác.', 401);
    }

    const storedHash = getStoredPasswordHash(user);

    
   
   if (!storedHash) {
  return authView(
    res,
    'login',
    { email },
    'Hãy đăng nhập bằng Google.',
    401
  );
}



    const passwordOk = await bcrypt.compare(password, storedHash);
    if (!passwordOk) {
      return authView(res, 'login', { email }, 'Email hoặc mật khẩu không chính xác.', 401);
    }

    await new Promise((resolve, reject) => {
      req.session.regenerate((error) => (error ? reject(error) : resolve()));
    });

    req.session.user = sessionUser(user);
    req.session.flash = `Chào mừng ${user.fullName || user.email} quay lại ComputerHub!`;

    await new Promise((resolve, reject) => {
      req.session.save((error) => (error ? reject(error) : resolve()));
    });

    return res.redirect('/');
  } catch (error) {
    console.error('[AUTH LOGIN ERROR]', error);
    return authView(
      res,
      'login',
      { email },
      `Không thể đăng nhập: ${error.message}`,
      500
    );
  }
});

router.get('/register', (req, res) => {
  if (req.session?.user) return res.redirect('/');
  return authView(res, 'register', { full_name: '', email: '' });
});

router.post('/register', async (req, res) => {
  const fullName = String(req.body.full_name || '').trim().replace(/\s+/g, ' ');
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const confirmPassword = String(req.body.confirm_password || '');
  const values = { full_name: fullName, email };

  try {
    if (fullName.length < 2) {
      return authView(res, 'register', values, 'Họ và tên phải có ít nhất 2 ký tự.', 400);
    }

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return authView(res, 'register', values, 'Email chưa đúng định dạng.', 400);
    }

   if (
  password.length < 8 ||
  Buffer.byteLength(password, "utf8") > 72
){
      return authView(res, 'register', values, 'Mật khẩu cần ít nhất 8 ký tự và không vượt quá 72 byte.', 400);
    }

    if (password !== confirmPassword) {
      return authView(res, 'register', values, 'Mật khẩu nhập lại chưa khớp.', 400);
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return authView(res, 'register', values, 'Email này đã được sử dụng. Bạn có thể đăng nhập ngay.', 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const createData = {
      fullName,
      email,
      role: 'customer',
      loyaltyPoints: 0,
      ...buildPasswordFields(passwordHash)
    };

    if (User.schema.path('isActive')) createData.isActive = true;
    if (User.schema.path('isBanned')) createData.isBanned = false;
    if (User.schema.path('authProvider')) createData.authProvider = 'local';

    const user = await User.create(createData);
    console.log('[AUTH REGISTER OK]', user.email, String(user._id));

    await new Promise((resolve, reject) => {
      req.session.regenerate((error) => (error ? reject(error) : resolve()));
    });

    req.session.user = sessionUser(user);
    req.session.flash = 'Tạo tài khoản thành công. Chào mừng bạn đến với ComputerHub!';

    await new Promise((resolve, reject) => {
      req.session.save((error) => (error ? reject(error) : resolve()));
    });

    return res.redirect('/');
  } catch (error) {
    console.error('[AUTH REGISTER ERROR]', error);

    if (error && error.code === 11000) {
      return authView(res, 'register', values, 'Email này đã được sử dụng. Bạn có thể đăng nhập ngay.', 409);
    }

    return authView(
      res,
      'register',
      values,
      `Không thể tạo tài khoản: ${error.message}`,
      500
    );
  }
});

router.post('/logout', (req, res) => {
  if (!req.session) return res.redirect('/login');

  req.session.destroy((error) => {
    if (error) {
      console.error('[AUTH LOGOUT ERROR]', error);
      return res.status(500).send('Không thể đăng xuất.');
    }

    res.clearCookie('connect.sid');
    return res.redirect('/login');
  });
});


router.get('/auth/google', async (req, res, next) => {
  if (req.session?.user) {
    return res.redirect('/');
  }

  if (!googleEnabled()) {
    return res.status(503).send(
      'Google Login chưa được cấu hình.'
    );
  }

  try {
    const googleClient = createGoogleClient();

    const state = randomBytes(32).toString('hex');
    const nonce = randomBytes(32).toString('hex');

    const {
      codeVerifier,
      codeChallenge
    } = await googleClient.generateCodeVerifierAsync();

    req.session.googleOAuth = {
      state,
      nonce,
      codeVerifier,
      createdAt: Date.now()
    };

    const url = googleClient.generateAuthUrl({
      scope: ['openid', 'email', 'profile'],
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account'
    });

    await saveSession(req);

    return res.redirect(url);

  } catch (error) {
    next(error);
  }
});


router.get('/auth/google/callback', async (req, res) => {
  if (!googleEnabled() || req.session?.user) {
    return res.redirect('/login');
  }

  try {


   const pending = req.session.googleOAuth;
   const { code, state } = req.query;


   

   const hasPending = Boolean(pending);

const stateMatches =
    hasPending &&
    typeof state === 'string' &&
    state === pending.state;

const hasCode =
    typeof code === 'string' &&
    code.length > 0;

const expired =
    hasPending &&
    (
        !Number.isFinite(pending.createdAt) ||
        Date.now() - pending.createdAt > 10 * 60 * 1000
    );

if (
    !hasPending ||
    !stateMatches ||
    !hasCode ||
    expired
) {
    console.warn('[GOOGLE CALLBACK]', {
        hasPending,
        stateMatches,
        hasCode,
        expired
    });

    return authView(
        res,
        'login',
        {},
        'Phiên Google không hợp lệ hoặc đã hết hạn.',
        400
    );
}

delete req.session.googleOAuth;
await saveSession(req);




    const googleClient = createGoogleClient();

    const { tokens } = await googleClient.getToken({
      code,
      codeVerifier: pending.codeVerifier
    });

    const ticket = await googleClient.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID
    });

    const profile = ticket.getPayload();

    if (
      !profile?.sub ||
      !profile.email ||
      profile.email_verified !== true ||
      profile.nonce !== pending.nonce
    ) {
      return authView(
        res, 'login', {},
        'Không xác minh được tài khoản Google.',
        401
      );
    }

    const email = profile.email.trim().toLowerCase();

    let user = await User.findOne({
      googleSub: profile.sub
    });

    if (!user) {
      const existing = await User.findOne({ email });

      if (existing) {
        return authView(
          res, 'login', {},
          'Email đã tồn tại. Hãy đăng nhập bằng tài khoản đã đăng ký.',
          409
        );
      }

      user = await User.create({
        fullName: profile.name || email,
        email,
        googleSub: profile.sub,
        role: 'customer',
        isActive: true
      });
    }

    if (
      user.isActive !== true ||
      user.isBanned === true ||
      user.deletedAt ||
      user.role !== 'customer'
    ) {
      return authView(
        res, 'login', {},
        'Tài khoản không được phép đăng nhập Google.',
        403
      );
    }

    await new Promise((resolve, reject) => {
      req.session.regenerate(error => {
        if (error) reject(error);
        else resolve();
      });
    });

    req.session.user = sessionUser(user);
    req.session.googleAuthenticatedAt = Date.now();

    req.session.flash =
      'Đăng nhập Google thành công!';

    await saveSession(req);

    return res.redirect('/');

  } catch (error) {
    console.error('[GOOGLE LOGIN]', error.name);

    return authView(
      res, 'login', {},
      'Không thể đăng nhập bằng Google. Vui lòng thử lại.',
      500
    );
  }
});


module.exports = router;
