// scripts/seed.js - Seeds two demo businesses, customers, stock & invoices for quick viva demo
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const config = require('../src/config/env');
const { connectDB } = require('../src/config/db');
const Business = require('../src/models/Business');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Product = require('../src/models/Product');
const Invoice = require('../src/models/Invoice');
const Payment = require('../src/models/Payment');
const Notification = require('../src/models/Notification');
const { runWithTenant } = require('../src/tenancy/context');

async function seedShop({ ownerPhone, name, language, customers, products }) {
  let biz = await Business.findOne({ ownerPhone });
  if (!biz) {
    biz = await Business.create({ ownerPhone, name, language, onboardingComplete: true });
  }
  await User.findOneAndUpdate(
    { phone: ownerPhone },
    { phone: ownerPhone, name, role: 'owner', language, tenantId: biz._id.toString() },
    { upsert: true, new: true }
  );

  await runWithTenant(biz._id.toString(), async () => {
    for (const c of customers) {
      await Customer.findOneAndUpdate({ phone: c.phone }, { $set: c }, { upsert: true });
      await User.findOneAndUpdate(
        { phone: c.phone },
        { phone: c.phone, name: c.name, role: 'customer', language, tenantId: null },
        { upsert: true }
      );
    }
    for (const p of products) {
      await Product.findOneAndUpdate({ name: p.name }, { $set: p }, { upsert: true });
    }
    const ahmed = await Customer.findOne({ name: customers[0].name });
    if (ahmed && (await Invoice.countDocuments({})) === 0) {
      biz.invoiceSeq = 1;
      await biz.save();
      const inv = await Invoice.create({
        invoiceNumber: 'INV-0001',
        customerId: ahmed._id,
        customerName: ahmed.name,
        customerPhone: ahmed.phone,
        businessName: name,
        items: [{ item: 'sewing machine', quantity: 1, unitPrice: 12000, lineTotal: 12000 }],
        subtotal: 12000,
        discount: 0,
        total: 12000,
        paidAmount: 4000,
        status: 'partly_paid',
      });
      await Payment.create({
        invoiceId: inv._id,
        invoiceNumber: inv.invoiceNumber,
        paymentType: 'invoice_payment',
        customerId: ahmed._id,
        customerName: ahmed.name,
        customerPhone: ahmed.phone,
        businessName: name,
        amount: 4000,
        method: 'cash',
        paidAt: new Date(),
      });
      await Notification.create({
        tenantId: biz._id.toString(),
        businessName: name,
        customerPhone: ahmed.phone,
        type: 'invoice',
        title: 'New Invoice INV-0001',
        body: `${name} sent you an invoice of Rs. 12,000 for sewing machine.`,
        amount: 12000,
      });
    }
  });
}

(async () => {
  await connectDB(config.mongoUri);
  await seedShop({
    ownerPhone: '03001112222',
    name: 'ریاض سلائی سینٹر',
    language: 'ur',
    customers: [
      { name: 'Ahmed', phone: '03001234567' },
      { name: 'Bilal', phone: '03007654321' },
    ],
    products: [
      { name: 'tea', unit: 'packet', price: 400, stock: 50 },
      { name: 'sewing machine', unit: 'unit', price: 12000, stock: 5 },
    ],
  });

  await seedShop({
    ownerPhone: '03019998888',
    name: 'پنجاب ہارڈویئر',
    language: 'pa',
    customers: [{ name: 'Sana', phone: '03021113333' }],
    products: [{ name: 'cement', unit: 'bag', price: 1350, stock: 100 }],
  });

  console.log('Seeded 2 isolated demo businesses:');
  console.log('  Owner 1: 03001112222 (Urdu) | Owner 2: 03019998888 (Punjabi)');
  console.log('  Customer: 03001234567 (Ahmed)');
  await mongoose.disconnect();
})().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
