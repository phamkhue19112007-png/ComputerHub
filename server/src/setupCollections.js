require('dotenv').config();

const mongoose = require('mongoose');
const connectDatabase = require('./config/database');

const models = [
  require('./models/User'),
  require('./models/Category'),
  require('./models/Product'),
  require('./models/Address'),
  require('./models/Cart'),
  require('./models/Order'),
  require('./models/Review'),
  require('./models/DiscountCode'),
  require('./models/DiscountUsage'),
  require('./models/LoyaltyTransaction'),
  require('./models/OrderStatusHistory'),
  require('./models/Payment'),
  require('./models/ProductVariant'),
  require('./models/Rating'),
 
];

async function ensureCollection(name, createFn) {
  const existing = await mongoose.connection.db
    .listCollections({ name }, { nameOnly: true })
    .toArray();

  if (existing.length === 0) {
    await createFn();
    console.log(`✅ Created collection: ${name}`);
  } else {
    console.log(`↪ Collection already exists: ${name}`);
  }
}

async function setupCollections() {
  await connectDatabase();

  for (const Model of models) {
    const name = Model.collection.collectionName;
    await ensureCollection(name, () => Model.createCollection());
    await Model.init();
  }

  await ensureCollection('sessions', () => mongoose.connection.db.createCollection('sessions'));

  const collections = await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray();
  console.log('\nCollections in database:');
  collections
    .map((item) => item.name)
    .sort()
    .forEach((name) => console.log(` - ${name}`));

  await mongoose.disconnect();
  console.log('\n✅ MongoDB collection setup completed');
}

setupCollections().catch(async (error) => {
  console.error('❌ Setup failed:', error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
