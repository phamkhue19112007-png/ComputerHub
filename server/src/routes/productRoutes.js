const express = require('express');
const requireAdmin = require('../middleware/requireAdmin');

const {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct
} = require('../controllers/productController');

const router = express.Router();

// CRUD API sản phẩm
router.get('/', getProducts);                  // GET    /api/products
router.get('/:idOrSlug', getProductById);      // GET    /api/products/:idOrSlug
router.post('/', requireAdmin,createProduct);               // POST   /api/products
router.put('/:idOrSlug',requireAdmin, updateProduct);       // PUT    /api/products/:idOrSlug
router.patch('/:idOrSlug',requireAdmin, updateProduct);     // PATCH  /api/products/:idOrSlug
router.delete('/:idOrSlug',requireAdmin, deleteProduct);    // DELETE /api/products/:idOrSlug

module.exports = router;
