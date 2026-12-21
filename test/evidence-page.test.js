import test from 'node:test';
import assert from 'node:assert/strict';
import { pageEvidence, containsWord } from '../extension/engine/evidence.js';
import { BRANDS } from '../extension/engine/brands/index.js';

const facts = ({ formAction, ...over } = {}) => ({ title: '', headings: [], formActions: formAction ? [formAction] : [], ...over });
const codes = (f, href) => pageEvidence(f, href).map((e) => e.code);

test('brand named in the title or a heading of a non-brand site', () => {
  assert.deepEqual(codes(facts({ title: 'GCash Login' }), 'https://gcash-verify.com/'), ['brand-in-page']);
  assert.deepEqual(codes(facts({ headings: ['Sign in to PayPal'] }), 'https://example.org/'), ['brand-in-page']);
  const [absher] = pageEvidence(facts({ title: 'أبشر - تسجيل الدخول' }), 'https://absher-gov.com/');
  assert.deepEqual(absher.params, { domain: 'absher-gov.com', brand: 'Absher', official: 'absher.sa' });
});

test('brand words inside other words, and the brand on its own sites, are fine', () => {
  assert.deepEqual(codes(facts({ title: 'Purchase history' }), 'https://shop.example.com/'), []);
  assert.deepEqual(codes(facts({ title: 'Google' }), 'https://www.youtube.com/'), []);
});

test('brands named like ordinary words only match with their exact capitalization', () => {
  for (const title of ['Zoom in on the map', 'Steam cleaning tips', 'Apple pie recipe', 'Visa application', 'Kraken lore']) {
    assert.deepEqual(codes(facts({ title: title.toLowerCase() }), 'https://example.org/'), [], title);
  }
  assert.deepEqual(codes(facts({ title: 'the chase is on' }), 'https://example.org/'), []);
  assert.deepEqual(codes(facts({ title: 'Sign in to Zoom' }), 'https://zoom-meeting.example/'), ['brand-in-page']);
  assert.deepEqual(codes(facts({ headings: ['Chase Online'] }), 'https://example.org/'), ['brand-in-page']);
  assert.deepEqual(codes(facts({ title: 'paypal login' }), 'https://example.org/'), ['brand-in-page']); // invented names stay case-insensitive
  for (const key of ['zoom', 'slack', 'steam', 'chase', 'visa', 'apple', 'kraken', 'paymaya', 'citi', 'discord', 'booking', 'shopee']) {
    assert.equal(BRANDS[key].caseSensitiveName, true, key);
  }
});

test('single sign-on buttons are not a claim to be the brand', () => {
  for (const heading of ['Sign in with Google', 'Continue with Apple', 'Log in with Facebook', 'Login with PayPal']) {
    assert.deepEqual(codes(facts({ headings: [heading] }), 'https://example.org/'), [], heading);
  }
  assert.deepEqual(codes(facts({ headings: ['Continue with Apple', 'Apple ID'] }), 'https://example.org/'), ['brand-in-page']);
});

test('form sending data to another site', () => {
  const [e] = pageEvidence(facts({ formAction: 'https://collector.evil.example/steal' }), 'https://example.org/login');
  assert.equal(e.code, 'form-elsewhere');
  assert.equal(e.params.target, 'collector.evil.example');
  assert.deepEqual(codes(facts({ formAction: '/login' }), 'https://example.org/'), []);
  assert.deepEqual(codes(facts({ formAction: 'https://login.live.com/post' }), 'https://login.microsoftonline.com/'), []);
});

test('forms posting to popular, official, payment or identity providers are fine', () => {
  const at = (formAction, options) => pageEvidence(facts({ formAction }), 'https://small-shop.example/checkout', options).map((e) => e.code);
  for (const target of ['https://checkout.stripe.com/pay', 'https://www.paypal.com/cgi-bin/webscr', 'https://api.xendit.co/x',
    'https://login.microsoftonline.com/common/oauth2', 'https://accounts.google.com/o/oauth2', 'https://dev-1.okta.com/login',
    'https://secure.payfort.com/x', 'https://appleid.apple.com/auth']) {
    assert.deepEqual(at(target), [], target);
  }
  const isPopularTarget = (host) => host === 'shopify.com';
  assert.deepEqual(at('https://shopify.com/checkout', { isPopularTarget }), []);
  assert.deepEqual(at('https://collector.evil.example/x', { isPopularTarget }), ['form-elsewhere']);
});

test('a malformed form action is ignored, other evidence survives', () => {
  assert.deepEqual(codes(facts({ title: 'GCash Login', formAction: 'http://' }), 'https://gcash-verify.com/'), ['brand-in-page']);
  assert.deepEqual(codes(facts({ formAction: 'https://[bad' }), 'https://example.org/'), []);
  assert.deepEqual(codes(facts({ formAction: 'javascript:void(0)' }), 'https://example.org/'), []);
});

test('trailing dots in hostnames change nothing', () => {
  assert.deepEqual(codes(facts({ title: 'Google' }), 'https://www.youtube.com./'), []);
  assert.deepEqual(codes(facts({ formAction: 'https://example.org./x' }), 'https://example.org/'), []);
});

test('containsWord respects word boundaries in any script', () => {
  assert.equal(containsWord('Chase online', 'Chase'), true);
  assert.equal(containsWord('purchase', 'Chase'), false);
  assert.equal(containsWord('مرحبا أبشر', 'أبشر'), true);
});

test('shops and logins that only mention a company are fine', () => {
  for (const title of ['Pay with PayPal', 'Checkout - We accept Visa and Mastercard', 'Follow us on Facebook', 'Shipping by DHL or FedEx',
    'Sign up with Google', 'Sign in with Google or Facebook', 'Sign in with your Google account', 'Login via Facebook', 'Bloom Flowers | Continue with Apple',
    'WooCommerce plugin for PayPal', 'Continue with email or Google', 'Pay with PayPal now', 'Pay with PayPal or credit card', 'We accept Visa, Mastercard and Amex', 'Pay by Visa or Mastercard',
    'Sign in using your Microsoft 365 account', 'Checkout with PayPal - Bloom Flowers']) {
    assert.deepEqual(codes(facts({ title }), 'https://bloom-flowers.shop/'), [], title);
  }
});

test('pages that claim to be the brand are not excused', () => {
  for (const title of ['PayPal', 'Log in to PayPal', 'PayPal: Login', 'Sign in - Google Accounts', 'Netflix | Sign in', 'Facebook - log in or sign up', 'Welcome to GCash',
    'Continue to PayPal', 'Connect to MetaMask', 'Payment to Netflix failed', 'Delivery by DHL Express: pay customs fee',
    'Sign in with Microsoft - Microsoft Account', 'Log in with your PayPal account to continue - PayPal']) {
    assert.deepEqual(codes(facts({ title }), 'https://account-check.shop/'), ['brand-in-page'], title);
  }
});

test('every place a form can send its data counts, not just the first', () => {
  const at = (formActions) => codes(facts({ formActions }), 'https://example.org/');
  assert.deepEqual(at(['https://collector.evil.test/steal', '/ok']), ['form-elsewhere']);
  assert.deepEqual(at(['/ok', '/also-ok', 'https://collector.evil.test/steal']), ['form-elsewhere']);
  assert.deepEqual(at(['/ok', 'https://www.paypal.com/checkout']), []);
});
