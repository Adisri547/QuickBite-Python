import { Field } from './ui'

export const addressValues = (form) => Object.fromEntries(
  ['label', 'name', 'phone', 'house', 'street', 'landmark', 'city', 'pin'].map((key) => [key, String(form.get(key) || '').trim()]),
)
export function AddressFields({ value = {}, user }) {
  return <div className="form-grid">
    <Field label="Address label"><input name="label" required maxLength={30} defaultValue={value.label || 'Home'} /></Field>
    <Field label="Full name"><input name="name" autoComplete="name" required minLength={2} maxLength={70} defaultValue={value.name || user?.name || ''} /></Field>
    <Field label="Mobile number"><input name="phone" type="tel" autoComplete="tel" pattern="(?:[+][9][1](?: |-)?)?[6-9][0-9]{9}" required maxLength={15} defaultValue={value.phone || user?.phone || ''} /></Field>
    <Field label="House or flat number"><input name="house" autoComplete="address-line1" required maxLength={90} defaultValue={value.house || ''} /></Field>
    <Field label="Street or building"><input name="street" autoComplete="address-line2" required maxLength={150} defaultValue={value.street || ''} /></Field>
    <Field label="Landmark (optional)"><input name="landmark" maxLength={120} defaultValue={value.landmark || ''} /></Field>
    <Field label="City"><input name="city" autoComplete="address-level2" required maxLength={80} defaultValue={value.city || 'Bengaluru'} /></Field>
    <Field label="PIN code"><input name="pin" inputMode="numeric" autoComplete="postal-code" pattern="[1-9][0-9]{5}" required maxLength={6} defaultValue={value.pin || ''} /></Field>
  </div>
}
export function AddressText({ value }) {
  return <p>{value.name} · {value.phone}<br />{[value.house, value.street, value.landmark, value.city, value.pin].filter(Boolean).join(', ')}</p>
}
