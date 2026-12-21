const path = require('node:path');

if (!process.env.VERCEL) {
  require('dotenv').config({
    path: path.join(__dirname, '.env')
  });
}

const express = require('express');
const mongoose = require('mongoose');

const { createServer } = require('node:http');
const { Server } = require('socket.io');

const {
  createAdapter
} = require('@socket.io/mongo-adapter');

const app = require('./src/app');

const connectDatabase = require(
  './src/config/database'
);



const entry = express();

const httpServer = createServer(entry);

const io = new Server(httpServer, {
  serveClient: true,
  transports: ['websocket']
});

app.set('io', io);

let startupPromise;

function ensureStarted() {

  if (!startupPromise) {

    startupPromise = (async () => {

      await connectDatabase();

      if (process.env.VERCEL) {

        const events = mongoose.connection.db
          .collection('socket_io_events');

        await events.createIndex(
          { createdAt: 1 },
          { expireAfterSeconds: 3600 }
        );

        io.adapter(
          createAdapter(events, {
            addCreatedAtField: true
          })
        );

      }

    })().catch(error => {

      startupPromise = null;
      throw error;

    });

  }

  return startupPromise;
}

entry.use(async (req, res, next) => {
  try {
    await ensureStarted();
    next();
  } catch (error) {
    console.error('[STARTUP ERROR]', error.name);

    res.status(503).send(
      'Hệ thống đang gặp lỗi kết nối cơ sở dữ liệu.'
    );
  }
});

entry.get('/healthz', (req, res) => {
  res.json({ status: 'ok' });
});

entry.use(app);

io.use(async (socket, next) => {
  try {
    await ensureStarted();
    next();
  } catch {
    next(new Error('Hệ thống chưa sẵn sàng.'));
  }
});

io.on('connection', socket => {

  socket.on('product:join', room => {

    if (
      typeof room !== 'string' ||
      !/^product:[a-z0-9-]{1,100}$/.test(room)
    ) {
      return;
    }

    if (socket.data.productRoom) {
      socket.leave(socket.data.productRoom);
    }

    socket.join(room);
    socket.data.productRoom = room;

  });

});

if (require.main === module && !process.env.VERCEL) {

  const PORT = process.env.PORT || 3000;

  ensureStarted()
    .then(() => {

      httpServer.listen(PORT, () => {
        console.log(
          `ComputerHub chạy tại http://localhost:${PORT}`
        );
      });

    })
    .catch(error => {
      console.error('[SERVER ERROR]', error.name);
      process.exitCode = 1;
    });

}

module.exports = httpServer;