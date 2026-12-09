require('dotenv').config();

const ProductVariant = require('./models/ProductVariant');
const mongoose = require('mongoose');
const connectDatabase = require('./config/database');
const Category = require('./models/Category');
const Product = require('./models/Product');

async function seed() {
  await connectDatabase();

  const categories = [
    { name: 'Laptop', slug: 'laptop', description: 'Máy tính xách tay' },
    { name: 'PC', slug: 'pc', description: 'Máy tính để bàn' },
    { name: 'Linh kiện', slug: 'linh-kien', description: 'Linh kiện máy tính' },
    { name: 'Phụ kiện', slug: 'phu-kien', description: 'Phụ kiện công nghệ' }
  ];

  for (const data of categories) {
    await Category.updateOne({ slug: data.slug }, { $set: data }, { upsert: true });
  }

  const laptop = await Category.findOne({ slug: 'laptop' });
  const pc = await Category.findOne({ slug: 'pc' });
  const accessory = await Category.findOne({ slug: 'phu-kien' });

  const products = [
    {
      name: 'Laptop Gaming ComputerHub G15',
      slug: 'laptop-gaming-computerhub-g15',
      sku: 'CH-G15',
      description: 'Laptop gaming mẫu cho dự án ComputerHub.',
      price: 21990000,
      stock: 10,
      category: laptop?._id,
      brand: 'ComputerHub',
      isFeatured: true
    },
    {
      name: 'PC Gaming ComputerHub RTX',
      slug: 'pc-gaming-computerhub-rtx',
      sku: 'CH-PC-RTX',
      description: 'PC gaming mẫu cho dự án ComputerHub.',
      price: 25990000,
      stock: 8,
      category: pc?._id,
      brand: 'ComputerHub',
      isFeatured: true
    },
    {
      name: 'Chuột Gaming ComputerHub M1',
      slug: 'chuot-gaming-computerhub-m1',
      sku: 'CH-M1',
      description: 'Chuột gaming mẫu.',
      price: 590000,
      stock: 30,
      category: accessory?._id,
      brand: 'ComputerHub'
    }
  ];

  for (const data of products) {
    await Product.updateOne({ slug: data.slug }, { $set: data }, { upsert: true });
  }

  const laptopProduct = await Product.findOne({
  slug: 'laptop-gaming-computerhub-g15'
});

const pcProduct = await Product.findOne({
  slug: 'pc-gaming-computerhub-rtx'
});

const mouseProduct = await Product.findOne({
  slug: 'chuot-gaming-computerhub-m1'
});

const variants = [
  {
    _id: 'G15-16-512',
    productId: String(laptopProduct._id),
    sku: 'CH-G15-16-512',
    variantName: 'RAM 16GB / SSD 512GB',
    attributes: {
      memory: '16GB',
      storage: '512GB'
    },
    price: 21990000,
    stock: 6,
    isActive: true
  },
  {
    _id: 'G15-32-1TB',
    productId: String(laptopProduct._id),
    sku: 'CH-G15-32-1TB',
    variantName: 'RAM 32GB / SSD 1TB',
    attributes: {
      memory: '32GB',
      storage: '1TB'
    },
    price: 24990000,
    stock: 4,
    isActive: true
  },

  {
    _id: 'PC-RTX-16-512',
    productId: String(pcProduct._id),
    sku: 'CH-PC-RTX-16-512',
    variantName: 'RAM 16GB / SSD 512GB',
    attributes: {
      memory: '16GB',
      storage: '512GB'
    },
    price: 25990000,
    stock: 5,
    isActive: true
  },
  {
    _id: 'PC-RTX-32-1TB',
    productId: String(pcProduct._id),
    sku: 'CH-PC-RTX-32-1TB',
    variantName: 'RAM 32GB / SSD 1TB',
    attributes: {
      memory: '32GB',
      storage: '1TB'
    },
    price: 28990000,
    stock: 3,
    isActive: true
  },

  {
    _id: 'M1-BLACK',
    productId: String(mouseProduct._id),
    sku: 'CH-M1-BLACK',
    variantName: 'Màu đen',
    attributes: {
      color: 'Đen'
    },
    price: 590000,
    stock: 20,
    isActive: true
  },
  {
    _id: 'M1-WHITE',
    productId: String(mouseProduct._id),
    sku: 'CH-M1-WHITE',
    variantName: 'Màu trắng',
    attributes: {
      color: 'Trắng'
    },
    price: 620000,
    stock: 10,
    isActive: true
  }
];

for (const data of variants) {
  await ProductVariant.updateOne(
    { _id: data._id },
    {
      $set: {
        ...data,
        updatedAt: new Date()
      },
      $setOnInsert: {
        createdAt: new Date()
      }
    },
    { upsert: true }
  );
}

  console.log('✅ Seed completed');
  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error('❌ Seed failed:', error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
