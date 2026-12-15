
const mongoose = require('mongoose');

async function connectDatabase() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const db = mongoose.connection;

    console.log('MongoDB connected successfully');
    console.log(`Host: ${db.host}`);
    console.log(`Port: ${db.port || 27017}`);
    console.log(`Database: ${db.name}`);

    const hello = await db.db.admin().command({
      hello: 1
    });

    if (hello.setName) {
      console.log(`Replica Set: ${hello.setName}`);
      console.log('MongoDB transactions supported');
    } else if (hello.msg === 'isdbgrid') {
      console.log('MongoDB Sharded Cluster');
    } else {
      console.warn(
        'WARNING: MongoDB Standalone does not support transactions'
      );
    }

  } catch (error) {
    console.error(
      'MongoDB connection failed:',
      error.message
    );

    process.exit(1);
  }
}

module.exports = connectDatabase;
