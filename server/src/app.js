const express = require('express');
const requireSameOrigin =
  require("./middleware/requireSameOrigin");
const path = require('path');
const mongoose = require('mongoose');
const Order = require('./models/Order');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');

const User = require("./models/User");

const indexRoutes = require('./routes');

const variantManagerRoutes =
  require('./routes/variantManagerRoutes');

const productRoutes = require('./routes/productRoutes');


const authRoutes = require('./routes/authRoutes');

const cartRoutes = require('./routes/cartRoutes');

const checkoutRoutes = require('./routes/checkoutRoutes');

const discountRoutes = require('./routes/discountRoutes');

const discountAdminRoutes = require('./routes/discountAdminRoutes');

const orderRoutes = require('./routes/orderRoutes');

const reviewRoutes = require('./routes/reviewRoutes');

const {
  mediaDir
} = require('./middleware/reviewUpload');

const addressEditRoutes =
  require('./routes/addressEditRoutes');

const payosRoutes = require('./routes/payosRoutes');

const { notFound, errorHandler } = require('./middleware/errorHandler');



const app = express();

if (process.env.VERCEL) {
  app.set('trust proxy', 1);
}

const sessionSecret =
  process.env.SESSION_SECRET;

if (
  !sessionSecret ||
  sessionSecret.length < 32
) {
  throw new Error(
    "SESSION_SECRET phải có ít nhất 32 ký tự."
  );
}


app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.set('view engine', 'ejs');

app.set(
  'views',
  path.join(__dirname, '../../client/views')
);



app.use(
  express.static(
    path.join(__dirname, '../../client/public')
  )
);



app.use(
  '/review-media',

  express.static(mediaDir, {
    dotfiles: 'deny',
    fallthrough: false,

    setHeaders: res => {
      res.setHeader(
        'X-Content-Type-Options',
        'nosniff'
      );

      res.setHeader(
        'Cache-Control',
        'public, max-age=86400'
      );
    }
  })
);



app.use(
  session({


    secret: sessionSecret,


    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: process.env.MONGODB_URI,
      collectionName: 'sessions'
    }),


cookie: {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: 1000 * 60 * 60 * 24
}


  })
);



app.use(async (req, res, next) => {
  try {
    const sessionUser = req.session?.user;

    if (!sessionUser) {
      return next();
    }

    const account = await User.findById(
      sessionUser.id
    )
      .select("isActive role authVersion deletedAt")
      .lean();

    const validSession =
      account &&
      account.isActive === true &&
      !account.deletedAt &&
      account.role === sessionUser.role &&
      Number(account.authVersion || 0) ===
        Number(sessionUser.authVersion || 0);

    if (validSession) {
      return next();
    }

    return req.session.destroy(error => {
      if (error) return next(error);

      res.clearCookie("connect.sid");

      if (
        req.path.startsWith("/api/") ||
        req.method !== "GET"
      ) {
        return res.status(401).json({
          success: false,
          message: "Phiên đăng nhập không còn hợp lệ."
        });
      }

      return res.redirect("/login");
    });

  } catch (error) {
    next(error);
  }
});

app.use((req, res, next) => {
  res.locals.user = req.session.user || null;

  res.locals.reviewMaxTotalBytes =
  process.env.VERCEL
    ? 4 * 1024 * 1024
    : 0;

  res.locals.path = req.path;
  res.locals.csrfToken = '';
  res.locals.googleOAuthEnabled = false;
  res.locals.flash = req.session.flash || null;

  if (req.session.flash) {
    delete req.session.flash;
  }

  next();
});



app.use(requireSameOrigin);

app.use('/', authRoutes);

app.use('/admin/variants', variantManagerRoutes);

app.use('/profile', addressEditRoutes);

app.use('/', indexRoutes);

app.use('/api/products', productRoutes);


app.use('/api/cart', cartRoutes);

app.use('/api/checkout', checkoutRoutes);

app.use('/api/discount', discountRoutes);

app.use('/admin/discounts', discountAdminRoutes);

app.use('/api/orders', orderRoutes);

app.use('/products', reviewRoutes);

app.use('/api/payos', payosRoutes);


app.get('/payment/:id', async (req, res, next) => {
  try {
    const userId = req.session?.user?.id;

    if (!userId) {
      return res.redirect('/login');
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send('Mã đơn không hợp lệ.');
    }

    const order = await Order.findOne({
      _id: req.params.id,
      user: userId,
      paymentMethod: 'bank_transfer'
    }).select('_id');

    if (!order) {
      return res.status(404).send(
        'Không tìm thấy đơn chuyển khoản của bạn.'
      );
    }

    return res.render('payment-qr', {
      title: 'Thanh toán QR - ComputerHub',
      orderId: String(order._id)
    });

  } catch (error) {
    next(error);
  }
});


app.use(notFound);
app.use(errorHandler);

module.exports = app;
