const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
export const money = (paise) => inr.format(paise / 100)
export const date = (value) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value))
export const stages = [
  ['placed', 'Order placed'], ['confirmed', 'Order confirmed'], ['preparing', 'Preparing food'],
  ['ready', 'Ready for pickup'], ['out_for_delivery', 'Out for delivery'], ['delivered', 'Delivered'],
]
export const statusLabel = (value) => Object.fromEntries([...stages, ['cancelled', 'Cancelled']])[value] || value
export const paymentLabel = (value) => ({ cod: 'Cash on Delivery', simulated: 'Simulated payment', paid: 'Paid', pending: 'Pending', cash_due: 'Cash due', cash_paid: 'Cash collected', void: 'Voided' })[value] || value
