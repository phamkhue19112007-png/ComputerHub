
const Address = require('../models/Address');
const { addressInput } = require('./addressRules');

// Lấy danh sách địa chỉ đã lưu
async function checkoutAddressData(userId) {
  if (!userId) {
    return {
      addresses: [],
      defaultAddress: null
    };
  }

  const saved = await Address.find({
    user: userId
  })
    .sort({ isDefault: -1, createdAt: 1 })
    .lean();

  const addresses = saved.map(a => ({
    id: String(a._id),
    label: a.label || 'Nhà',
    recipient_name: a.recipientName,
    phone: a.phone,
    address_line: a.addressLine,
    province: a.province || '',
    ward: a.ward || '',
    district: a.district || '',
    is_default: Boolean(a.isDefault)
  }));

  return {
    addresses,
    defaultAddress:
      addresses.find(a => a.is_default) ||
      addresses[0] ||
      null
  };
}

// Chỉ gọi sau khi đơn hàng đã tạo thành công
async function rememberCheckoutAddress(
  userId,
  body,
  makeDefault = false
) {
  const data = addressInput(body);

  const filter = {
    user: userId,
    recipientName: data.recipientName,
    phone: data.phone,
    addressLine: data.addressLine,
    province: data.province
  };

  const oldDefault = await Address.exists({
    user: userId,
    isDefault: true
  });

  const shouldDefault =
    Boolean(makeDefault || !oldDefault);

  let address = await Address.findOne(filter);

  if (!address) {
    address = await Address.create({
      ...data,
      user: userId,
      label: 'Nhà',
      isDefault: false
    });
  }

  if (shouldDefault) {
    await Address.updateMany(
      {
        user: userId,
        _id: { $ne: address._id }
      },
      {
        $set: { isDefault: false }
      }
    );

    await Address.updateOne(
      {
        user: userId,
        _id: address._id
      },
      {
        $set: { isDefault: true }
      }
    );
  }

  return address;
}

module.exports = {
  checkoutAddressData,
  rememberCheckoutAddress
};
