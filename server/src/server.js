
require('dotenv').config();

const { createServer } = require('node:http');
const { Server } = require('socket.io');

const app = require('./app');
const connectDatabase = require('./config/database');

const PORT = process.env.PORT || 3000;

// Dùng chung HTTP server cho Express và Socket.IO
const httpServer = createServer(app);

const io = new Server(httpServer, {
  serveClient: true
});

// Để các route Express có thể phát sự kiện realtime
app.set('io', io);

io.on('connection', socket => {
  console.log('[SOCKET] Connected:', socket.id);

  socket.on('product:join', room => {
    if (
      typeof room !== 'string' ||
      !/^product:[a-z0-9-]{1,100}$/.test(room)
    ) {
      return;
    }

    // Mỗi kết nối theo dõi một sản phẩm
    if (socket.data.productRoom) {
      socket.leave(socket.data.productRoom);
    }

    socket.join(room);
    socket.data.productRoom = room;

    console.log('[SOCKET] Joined:', room);
  });

  socket.on('disconnect', () => {
    console.log('[SOCKET] Disconnected:', socket.id);
  });
});

async function startServer() {
  await connectDatabase();

  httpServer.listen(PORT, () => {
    console.log(
      `🚀 ComputerHub running at http://localhost:${PORT}`
    );
    console.log('✅ Socket.IO initialized');
  });
}

startServer().catch(error => {
  console.error('[SERVER START ERROR]', error);
  process.exit(1);
});
