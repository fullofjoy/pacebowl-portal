#!/usr/bin/env node
/**
 * Automated IndexNow Submitter for PaceBowl Studio (https://pacebowl.com)
 * Submits all 35 apex domain URLs to IndexNow network (Bing, Yandex, Naver, Seznam).
 */

import https from 'node:https';

const HOST = 'pacebowl.com';
const KEY = 'c89e21f47b6a4f90918237d04ea38971';
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;

const URL_LIST = [
  `https://${HOST}/`,
  `https://${HOST}/tools/dog-calorie-feeding-calculator/`,
  `https://${HOST}/tools/pet-food-cups-to-grams-converter/`,
  `https://${HOST}/tools/wet-and-dry-mixed-feeding-calculator/`,
  `https://${HOST}/tools/cat-calorie-feeding-calculator/`,
  `https://${HOST}/tools/puppy-and-kitten-feeding-schedule-calculator/`,
  `https://${HOST}/tools/pet-weight-loss-and-fridge-chart-generator/`,
  `https://${HOST}/tools/barf-raw-dog-food-calculator/`,
  `https://${HOST}/tools/dog-food-transition-calculator/`,
  `https://${HOST}/tools/puppy-adult-weight-calculator/`,
  `https://${HOST}/breeds/`,
  `https://${HOST}/breeds/golden-retriever/`,
  `https://${HOST}/breeds/labrador-retriever/`,
  `https://${HOST}/breeds/french-bulldog/`,
  `https://${HOST}/breeds/german-shepherd/`,
  `https://${HOST}/breeds/pembroke-welsh-corgi/`,
  `https://${HOST}/breeds/dachshund/`,
  `https://${HOST}/breeds/poodle/`,
  `https://${HOST}/breeds/beagle/`,
  `https://${HOST}/breeds/australian-shepherd/`,
  `https://${HOST}/breeds/yorkshire-terrier/`,
  `https://${HOST}/breeds/shih-tzu/`,
  `https://${HOST}/breeds/chihuahua/`,
  `https://${HOST}/breeds/siberian-husky/`,
  `https://${HOST}/breeds/great-dane/`,
  `https://${HOST}/breeds/maine-coon/`,
  `https://${HOST}/breeds/ragdoll/`,
  `https://${HOST}/breeds/british-shorthair/`,
  `https://${HOST}/breeds/siamese/`,
  `https://${HOST}/breeds/domestic-shorthair-cat/`,
  `https://${HOST}/breeds/persian-cat/`,
  `https://${HOST}/methodology/`,
  `https://${HOST}/about/`,
  `https://${HOST}/privacy/`,
  `https://${HOST}/terms/`
];

const ENDPOINTS = [
  { name: 'IndexNow Global (api.indexnow.org)', hostname: 'api.indexnow.org', path: '/indexnow' },
  { name: 'Bing IndexNow (www.bing.com)', hostname: 'www.bing.com', path: '/indexnow' }
];

function submitToIndexNow(endpoint, payload) {
  return new Promise((resolve) => {
    const data = JSON.stringify(payload);
    const options = {
      hostname: endpoint.hostname,
      port: 443,
      path: endpoint.path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(data),
      },
      timeout: 10000,
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        if (res.statusCode === 200 || res.statusCode === 202) {
          console.log(`✅ [IndexNow] ${endpoint.name} accepted submission (HTTP ${res.statusCode})`);
          resolve(true);
        } else {
          console.warn(`⚠️ [IndexNow] ${endpoint.name} responded HTTP ${res.statusCode}: ${body || 'No message'}`);
          resolve(false);
        }
      });
    });

    req.on('error', (err) => {
      console.error(`❌ [IndexNow] Error with ${endpoint.name}:`, err.message);
      resolve(false);
    });

    req.write(data);
    req.end();
  });
}

async function main() {
  console.log(`🚀 [IndexNow] Submitting ${URL_LIST.length} URLs to IndexNow endpoints for ${HOST}...`);
  const payload = {
    host: HOST,
    key: KEY,
    keyLocation: KEY_LOCATION,
    urlList: URL_LIST,
  };

  for (const endpoint of ENDPOINTS) {
    await submitToIndexNow(endpoint, payload);
  }

  console.log(`🎉 [IndexNow] Push complete for ${URL_LIST.length} URLs!`);
}

main();
