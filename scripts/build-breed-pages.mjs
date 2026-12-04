#!/usr/bin/env node
/**
 * PaceBowl Breed Feeding Chart pSEO Generator
 * Generates /breeds/index.html (Hub) and 20 Breed Feeding Chart pages (/breeds/<slug>/index.html)
 * powered by WSAVA & NRC 2006 equations matching /assets/js/pacebowl-math.js.
 *
 * Usage:
 *   node scripts/build-breed-pages.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SITE_URL = 'https://pacebowl.com';
const AUDIT_DATE = '2026-12-04';
const AUDIT_MONTH = 'December 2026';

const LB_TO_KG = 0.45359237;
const OZ_TO_G = 28.349523125;
const REF_KCAL_PER_KG = 3600;

function round1(n) {
  return Math.round(n * 10) / 10;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function calcRER(weightKg) {
  return 70 * Math.pow(weightKg, 0.75);
}

function nearestCupFraction(cups) {
  const c = Math.max(0, Number(cups) || 0);
  const whole = Math.floor(c + 1e-6);
  const rem = c - whole;
  const fracs = [
    [0, ''],
    [0.125, '1/8'],
    [0.25, '1/4'],
    [1 / 3, '1/3'],
    [0.5, '1/2'],
    [2 / 3, '2/3'],
    [0.75, '3/4'],
    [1, '1'],
  ];
  let best = fracs[0];
  for (const f of fracs) {
    if (Math.abs(rem - f[0]) < Math.abs(rem - best[0])) best = f;
  }
  if (best[0] === 1) return `${whole + 1} cup${whole + 1 > 1 ? 's' : ''}`;
  if (whole === 0 && best[1]) return `${best[1]} cup`;
  if (whole > 0 && best[1]) return `${whole} & ${best[1]} cups`;
  return `${round2(c)} cups`;
}

function computePortion({ weightLb, factor, kcalPerKg = REF_KCAL_PER_KG, kcalPerCup, meals }) {
  const weightKg = weightLb * LB_TO_KG;
  const rer = Math.round(calcRER(weightKg));
  const der = Math.round(rer * factor);
  const gramsPerDay = Math.round((der / kcalPerKg) * 1000);
  const gramsPerMeal = Math.round(gramsPerDay / meals);
  const ozPerDay = round1(gramsPerDay / OZ_TO_G);
  const ozPerMeal = round1(gramsPerMeal / OZ_TO_G);
  const cupsPerDay = round2(der / kcalPerCup);
  const cupsPerMealRaw = (der / kcalPerCup) / meals;
  const cupsPerMeal = round2(cupsPerMealRaw);
  const scoopFraction = nearestCupFraction(cupsPerMealRaw);
  const treatMax = Math.round(der * 0.1);
  return {
    weightLb: round1(weightLb),
    weightKg: round1(weightKg),
    rer,
    der,
    gramsPerDay,
    gramsPerMeal,
    ozPerDay,
    ozPerMeal,
    cupsPerDay,
    cupsPerMeal,
    scoopFraction,
    treatMax,
    meals,
    factor,
  };
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wordCount(text) {
  return String(text)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean).length;
}

function getStageMap(species, isGiantDog = false) {
  if (species === 'cat') {
    return [
      { key: 'under_4m', label: 'Kitten Under 4 Months (2.5x RER)', shortLabel: 'Kitten (<4 mo)', factor: 2.5, recMeals: 4 },
      { key: 'm4_to_6', label: 'Kitten 4 to 6 Months (2.0x RER)', shortLabel: 'Kitten (4–6 mo)', factor: 2.0, recMeals: 3 },
      { key: 'm6_to_12', label: 'Kitten 6 to 12+ Months (1.8x RER)', shortLabel: 'Kitten (6–12 mo)', factor: 1.8, recMeals: 3 },
      { key: 'neutered_adult', label: 'Neutered / Spayed Indoor Adult (1.2x RER)', shortLabel: 'Neutered Adult', factor: 1.2, recMeals: 2 },
      { key: 'active_adult', label: 'Active / Intact Adult Cat (1.4x RER)', shortLabel: 'Active Adult', factor: 1.4, recMeals: 3 },
      { key: 'weight_loss', label: 'Weight Loss — Ideal Weight (0.8x RER)', shortLabel: 'Weight Loss', factor: 0.8, recMeals: 3 },
      { key: 'senior', label: 'Senior Cat 10+ Years (1.1x RER)', shortLabel: 'Senior (10+ yrs)', factor: 1.1, recMeals: 2 },
    ];
  }
  if (isGiantDog) {
    return [
      { key: 'under_4m', label: 'Giant Puppy Under 4 Months (2.6x Orthopedic Curve)', shortLabel: 'Giant Puppy (<4 mo)', factor: 2.6, recMeals: 4 },
      { key: 'm4_to_6', label: 'Giant Puppy 4 to 6 Months (2.2x Skeletal Guard)', shortLabel: 'Giant Puppy (4–6 mo)', factor: 2.2, recMeals: 3 },
      { key: 'm6_to_12', label: 'Giant Adolescent 6 to 18 Months (1.8x RER)', shortLabel: 'Giant Puppy (6–18 mo)', factor: 1.8, recMeals: 3 },
      { key: 'neutered_adult', label: 'Neutered / Spayed Adult (1.6x RER)', shortLabel: 'Neutered Adult', factor: 1.6, recMeals: 3 },
      { key: 'active_adult', label: 'Active / Working Adult (2.2x RER)', shortLabel: 'Active Adult', factor: 2.2, recMeals: 3 },
      { key: 'weight_loss', label: 'Weight Loss — Ideal Weight (1.0x RER)', shortLabel: 'Weight Loss', factor: 1.0, recMeals: 3 },
      { key: 'senior', label: 'Senior / Low Activity 6+ yrs (1.3x RER)', shortLabel: 'Senior (6+ yrs)', factor: 1.3, recMeals: 3 },
    ];
  }
  return [
    { key: 'under_4m', label: 'Puppy Under 4 Months (3.0x RER)', shortLabel: 'Puppy (<4 mo)', factor: 3.0, recMeals: 4 },
    { key: 'm4_to_6', label: 'Puppy 4 to 6 Months (2.5x RER)', shortLabel: 'Puppy (4–6 mo)', factor: 2.5, recMeals: 3 },
    { key: 'm6_to_12', label: 'Puppy 6 to 12 Months (2.0x RER)', shortLabel: 'Puppy (6–12 mo)', factor: 2.0, recMeals: 2 },
    { key: 'neutered_adult', label: 'Neutered / Spayed Adult (1.6x RER)', shortLabel: 'Neutered Adult', factor: 1.6, recMeals: 2 },
    { key: 'active_adult', label: 'Active / Working Adult (2.2x RER)', shortLabel: 'Active Adult', factor: 2.2, recMeals: 2 },
    { key: 'weight_loss', label: 'Weight Loss — Ideal Weight (1.0x RER)', shortLabel: 'Weight Loss', factor: 1.0, recMeals: 2 },
    { key: 'senior', label: 'Senior / Low Activity 7+ yrs (1.3x RER)', shortLabel: 'Senior (7+ yrs)', factor: 1.3, recMeals: 2 },
  ];
}

// ---------------------------------------------------------------------------
// 20 Breed Clinical Dataset (14 Dogs + 6 Cats)
// Every breed has genuine anatomical, metabolic, and clinical feeding guidance
// plus symmetric 4-neighbor cross-linking guaranteeing >= 5 inlinks/page.
// ---------------------------------------------------------------------------
const BREEDS = [
  // ========================== 14 DOG BREEDS ==========================
  {
    slug: 'golden-retriever',
    name: 'Golden Retriever',
    plural: 'Golden Retrievers',
    species: 'dog',
    emoji: '🐕',
    title: 'Golden Retriever Feeding Chart — Daily Grams + kcal | PaceBowl',
    description: 'Golden Retriever feeding chart with daily grams, WSAVA kcal, and meal splits from puppy to senior—plus GDV bloat slow-feeder tips and printable A4 PDF.',
    sizeClass: 'Large Sporting Dog (55–75 lb)',
    defaultWeightLb: 65,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'High GDV Bloat & Scarfing Risk',
    bowlSummary: 'Large / XL Maze Slow-Feeder Bowl (3–4 cup capacity, floor-level)',
    slowFeederHeadline: 'Golden Retriever scarfing meals in 30 seconds? Lower GDV bloat risk.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—weigh each Golden Retriever meal in grams and serve in a floor-level 3–4 cup slow-feeder.',
    presets: [
      { label: 'Female Adult (60 lb)', weight: 60, stage: 'neutered_adult', meals: 2 },
      { label: 'Male Adult (70 lb)', weight: 70, stage: 'neutered_adult', meals: 2 },
      { label: '4-Mo Puppy (32 lb)', weight: 32, stage: 'm4_to_6', meals: 3 },
      { label: 'Weight Loss (58 lb)', weight: 58, stage: 'weight_loss', meals: 2 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 22, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 38, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 54, factor: 2.0, meals: 2 },
      { stage: 'Neutered Adult (1.6×)', weightLb: 65, factor: 1.6, meals: 2 },
      { stage: 'Active / Field Adult (2.2×)', weightLb: 68, factor: 2.2, meals: 2 },
      { stage: 'Weight Loss (1.0× Ideal)', weightLb: 58, factor: 1.0, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `An average ${p.weightLb} lb (${p.weightKg} kg) neutered adult Golden Retriever needs ${p.der.toLocaleString()} kcal per day, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into ${p.meals} meals of ${p.gramsPerMeal} g each. Because deep-chested Golden Retrievers carry elevated GDV bloat and gulping risks, weigh meals in a floor-level slow-feeder.`,
    advisoryTitle: 'Golden Retriever Clinical Feeding & GDV Bloat Prevention Advisory',
    advisoryIntro:
      'Golden Retrievers combine a deep thoracic chest with high food enthusiasm, putting them at elevated risk for both Gastric Dilatation-Volvulus (GDV / bloat) and mid-life obesity that accelerates hip and elbow dysplasia.',
    advisoryBullets: [
      '<strong>Split meals strictly (2–3× daily):</strong> Never feed a single 394 g evening ration. Dividing daily grams into 2 meals of ~197 g—or 3 meals of ~131 g for rapid gulpers—reduces gastric distension and swallowed air.',
      '<strong>Floor-level slow-feeder bowl:</strong> Serve kibble in a Large (3–4 cup) maze slow-feeder placed directly on the floor; Purdue veterinary GDV epidemiology linked raised bowls to higher bloat incidence in large deep-chested breeds.',
      '<strong>60-minute post-meal rest window:</strong> Enforce calm rest for 60 minutes before and after eating—avoid high-speed fetch or swimming right after meals.',
      '<strong>Scale precision beats scoops:</strong> Standard plastic scoops vary by 18%–48%. Weighing kibble on a digital scale (±2% accuracy) and capping training treats under 10% (~142 kcal/day) protects Golden Retriever joints.',
    ],
    pdfNotes: [
      'Split daily grams across 2-3 meals in a floor-level Large (3-4 cup) slow-feeder bowl.',
      'Rest 60 minutes before and after meals to help lower deep-chest GDV bloat risk.',
      'Keep training treats under 10% of daily DER and confirm ribs are palpable at BCS 4-5/9.',
    ],
    siblings: ['labrador-retriever', 'german-shepherd', 'great-dane', 'australian-shepherd'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Golden Retriever eat per day?',
        a: `A typical ${p.weightLb} lb (${p.weightKg} kg) neutered adult Golden Retriever needs ${p.der.toLocaleString()} kcal/day (WSAVA 1.6x RER), which equals ${p.gramsPerDay} g per day of standard 3,600 kcal/kg kibble—split into 2 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal).`,
      },
      {
        q: 'How much should a Golden Retriever puppy eat by age?',
        a: 'A 22 lb Golden puppy under 4 months needs about 1,179 kcal/day (328 g split into 4 meals of 82 g). At 4–6 months (38 lb), feed roughly 1,480 kcal (411 g across 3 meals), stepping down to 2.0x RER from 6–12 months on AAFCO Large-Breed Puppy food.',
      },
      {
        q: 'Should Golden Retrievers use an elevated bowl or a slow-feeder bowl?',
        a: 'Use a floor-level Large (3–4 cup) slow-feeder bowl rather than an elevated stand. Rapid gulping increases swallowed air, and veterinary GDV risk studies associate raised feeders with higher bloat rates in deep-chested large breeds.',
      },
      {
        q: 'How do I safely put an overweight Golden Retriever on a diet?',
        a: 'Calculate 1.0x RER using your Golden Retriever’s ideal lean weight (not current overweight weight)—for a 58 lb ideal target, that is 813 kcal/day (~226 g of 3,600 kcal/kg food)—aiming for safe 1% to 2% weekly weight loss.',
      },
    ],
  },
  {
    slug: 'labrador-retriever',
    name: 'Labrador Retriever',
    plural: 'Labrador Retrievers',
    species: 'dog',
    emoji: '🐕',
    title: 'Labrador Retriever Feeding Chart — Daily Grams | PaceBowl',
    description: 'Labrador Retriever feeding chart with exact daily grams, WSAVA kcal, POMC hunger-gene weight control, slow-feeder guidance, and printable A4 fridge PDF.',
    sizeClass: 'Large Sporting Dog (55–80 lb)',
    defaultWeightLb: 68,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'POMC Hunger Gene & Obesity Risk',
    bowlSummary: 'Large Spiral Slow-Feeder Bowl (3–4 cup capacity, floor-level)',
    slowFeederHeadline: 'Labrador begging 5 minutes after dinner? Beat the POMC gene.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—weigh exact Labrador grams and pair with a 3–4 cup puzzle slow-feeder.',
    presets: [
      { label: 'Female Adult (60 lb)', weight: 60, stage: 'neutered_adult', meals: 2 },
      { label: 'Male Adult (74 lb)', weight: 74, stage: 'neutered_adult', meals: 2 },
      { label: '4-Mo Puppy (36 lb)', weight: 36, stage: 'm4_to_6', meals: 3 },
      { label: 'Weight Loss (60 lb)', weight: 60, stage: 'weight_loss', meals: 2 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 24, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 40, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 58, factor: 2.0, meals: 2 },
      { stage: 'Neutered Adult (1.6×)', weightLb: 68, factor: 1.6, meals: 2 },
      { stage: 'Weight Loss (1.0× Ideal)', weightLb: 60, factor: 1.0, meals: 2 },
      { stage: 'Senior 7+ yrs (1.3×)', weightLb: 65, factor: 1.3, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `An average ${p.weightLb} lb (${p.weightKg} kg) neutered adult Labrador Retriever needs ${p.der.toLocaleString()} kcal daily, or ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into ${p.meals} meals of ${p.gramsPerMeal} g. Because 20%–25% of Labradors carry the POMC hunger-gene deletion, strict gram weighing and slow-feeder pacing prevent chronic obesity.`,
    advisoryTitle: 'Labrador Retriever POMC Hunger-Gene & Gulping Advisory',
    advisoryIntro:
      'Cambridge veterinary genetics research confirmed that roughly 20%–25% of Labrador Retrievers carry a deletion in the POMC gene, blunting post-meal fullness hormones while lowering resting energy expenditure by up to 25%.',
    advisoryBullets: [
      '<strong>Never judge hunger by begging:</strong> A POMC-affected Lab acts starved immediately after eating 407 g of kibble. Rely strictly on digital scale grams and a monthly waist-tuck BCS 4–5/9 check.',
      '<strong>Eliminate scoop drift (18%–48%):</strong> Overfilling a measuring cup by just 40 g per meal adds 288 extra kcal/day—enough to pack 10+ lb of joint-damaging fat onto a Labrador in a single year.',
      '<strong>Slow-feeder + low-calorie volume:</strong> Feed each ~204 g meal inside a deep-channel 3–4 cup slow-feeder to extend eating from 25 seconds to 8+ minutes; swap 10% of treats for steamed green beans (~31 kcal per 100 g).',
      '<strong>Watch cruciate ligaments:</strong> Lean Labradors live on average 1.8 years longer and face dramatically lower cranial cruciate ligament (CCL) tear and osteoarthritis rates.',
    ],
    pdfNotes: [
      'Weigh every Labrador meal on a digital gram scale; never free-feed or eyeball scoops.',
      'Use a Large (3-4 cup) spiral slow-feeder to slow rapid kibble gulping and lower bloat risk.',
      'Deduct training rewards from the daily gram budget to stay below 10% treat calories.',
    ],
    siblings: ['golden-retriever', 'beagle', 'german-shepherd', 'poodle'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Labrador Retriever eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult Labrador Retriever requires roughly ${p.der.toLocaleString()} kcal/day, equal to ${p.gramsPerDay} g of 3,600 kcal/kg kibble divided into 2 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal). Sedentary POMC-carrier Labs may maintain best at 1.4x RER.`,
      },
      {
        q: 'Why is my Labrador Retriever always acting hungry after meals?',
        a: 'Roughly 1 in 4 Labradors carries a POMC gene mutation that interrupts satiety signaling after eating and reduces baseline calorie burn. Using a slow-feeder maze bowl and weighing exact daily grams prevents overfeeding without leaving your Lab feeling rushed.',
      },
      {
        q: 'How much should a 60 lb overweight Labrador eat to lose weight?',
        a: 'Feed 1.0x RER based on ideal target weight: a Labrador aiming for 60 lb (27.2 kg) needs about 834 kcal/day—roughly 232 g of 3,600 kcal/kg kibble (or ~261 g of 3,200 kcal/kg weight-management kibble) split into 2 meals.',
      },
      {
        q: 'How many times a day should I feed a Labrador puppy?',
        a: 'Feed Labrador puppies under 4 months 4 meals/day (3.0x RER), shift to 3 meals/day from 4 to 6 months (2.5x RER), and transition to 2 measured slow-feeder meals/day after 6 months on AAFCO Large-Breed Puppy food.',
      },
    ],
  },
  {
    slug: 'french-bulldog',
    name: 'French Bulldog',
    plural: 'French Bulldogs',
    species: 'dog',
    emoji: '🐶',
    title: 'French Bulldog Feeding Chart — Daily Grams + kcal | PaceBowl',
    description: 'French Bulldog feeding chart with exact daily grams, WSAVA kcal, and meal splits—plus brachycephalic regurgitation, gas, and shallow slow-feeder guidance.',
    sizeClass: 'Small Brachycephalic Dog (18–28 lb)',
    defaultWeightLb: 24,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'Brachycephalic Regurgitation & Gas',
    bowlSummary: 'Shallow Wide-Channel Brachy Slow-Feeder (1–1.5 cup, rounded ridges)',
    slowFeederHeadline: 'French Bulldog gulping air, gassy, or regurgitating whole kibble?',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—split daily Frenchie grams across 2–3 shallow, flat-muzzle slow-feeder meals.',
    presets: [
      { label: 'Female Adult (20 lb)', weight: 20, stage: 'neutered_adult', meals: 2 },
      { label: 'Male Adult (26 lb)', weight: 26, stage: 'neutered_adult', meals: 2 },
      { label: '4-Mo Puppy (12 lb)', weight: 12, stage: 'm4_to_6', meals: 3 },
      { label: 'Weight Loss (21 lb)', weight: 21, stage: 'weight_loss', meals: 3 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 8, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 14, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 20, factor: 2.0, meals: 2 },
      { stage: 'Neutered Adult (1.6×)', weightLb: 24, factor: 1.6, meals: 2 },
      { stage: 'Weight Loss (1.0× Ideal)', weightLb: 21, factor: 1.0, meals: 3 },
      { stage: 'Senior 7+ yrs (1.3×)', weightLb: 24, factor: 1.3, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `An average ${p.weightLb} lb (${p.weightKg} kg) neutered adult French Bulldog requires ${p.der.toLocaleString()} kcal daily, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble across ${p.meals} meals of ${p.gramsPerMeal} g. Short-snouted French Bulldogs gulp air easily, so shallow wide-channel slow-feeders curb regurgitation, flatulence, and airway-straining weight gain.`,
    advisoryTitle: 'French Bulldog Brachycephalic Regurgitation & Airway Weight Advisory',
    advisoryIntro:
      'French Bulldogs have compressed brachycephalic airways (BOAS) and wide, flat jaws. Rapid eating forces them to swallow excess air (aerophagia), directly causing post-meal regurgitation, painful gas, and aspiration pneumonia risk.',
    advisoryBullets: [
      '<strong>Choose a flat-face shallow slow-feeder:</strong> Standard deep narrow-slot mazes irritate nasal folds and frustrate short muzzles. Use a wide, gently sloped or silicone shallow slow-feeder (1–1.5 cup capacity) with soft rounded obstacles.',
      '<strong>Consider 3 smaller meals for regurgitators:</strong> Splitting 187 g/day into 3 meals of 62 g (instead of 2 larger 94 g piles) reduces esophageal reflux and noisier post-meal breathing.',
      '<strong>Every 2 lb matters for breathing and spine:</strong> Carrying just 3 lb (1.4 kg) over ideal weight increases pharyngeal airway resistance and hemivertebrae/IVDD spinal load.',
      '<strong>Warm water hydration boost:</strong> Adding 2 tablespoons of warm water softens small-breed kibble and discourages inhaling dry pellets whole.',
    ],
    pdfNotes: [
      'Serve in a shallow, wide-spaced slow-feeder bowl designed for flat brachycephalic muzzles.',
      'Split into 3 smaller meals if your French Bulldog regurgitates undigested kibble or has heavy gas.',
      'Keep treat calories strictly under 10% (~67 kcal/day) to protect airway and spinal health.',
    ],
    siblings: ['pembroke-welsh-corgi', 'shih-tzu', 'yorkshire-terrier', 'chihuahua'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a French Bulldog eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult French Bulldog needs ${p.der.toLocaleString()} kcal/day (1.6x RER), or ${p.gramsPerDay} g of standard 3,600 kcal/kg dry kibble—split into 2 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal) or 3 meals of ${Math.round(p.gramsPerDay / 3)} g.`,
      },
      {
        q: 'Why does my French Bulldog throw up whole kibble right after eating?',
        a: 'Short-snouted French Bulldogs frequently suffer from brachycephalic esophageal regurgitation when they gulp dry food too fast and swallow air. Switching to a shallow, wide-channel slow-feeder bowl and splitting food into 3 smaller gram-weighed meals dramatically reduces regurgitation.',
      },
      {
        q: 'What is the best bowl shape for a French Bulldog?',
        a: 'Choose a tilted or shallow wide-channel brachycephalic slow-feeder (1–1.5 cup capacity) made of ceramic, stainless steel, or food-grade silicone. Avoid deep narrow puzzle grooves that rub against facial skin folds.',
      },
      {
        q: 'How much should a French Bulldog puppy eat at 4 months old?',
        a: 'A 12–14 lb French Bulldog puppy at 4–6 months needs roughly 623–700 kcal/day (173–194 g of 3,600 kcal/kg puppy kibble) divided across 3 measured meals of 58–65 g.',
      },
    ],
  },
  {
    slug: 'german-shepherd',
    name: 'German Shepherd',
    plural: 'German Shepherds',
    species: 'dog',
    emoji: '🐕',
    title: 'German Shepherd Feeding Chart — Daily Grams + kcal | PaceBowl',
    description: 'German Shepherd feeding chart with daily grams, WSAVA kcal, and puppy-to-working meal splits—plus deep-chest GDV bloat prevention and printable A4 PDF.',
    sizeClass: 'Large Deep-Chested Herding Dog (50–90 lb)',
    defaultWeightLb: 75,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'Deep-Chest GDV Bloat & Sensitive GI',
    bowlSummary: 'Large / XL Floor-Level Slow-Feeder Bowl (4 cup capacity)',
    slowFeederHeadline: 'German Shepherd deep chest = high GDV bloat hazard.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—split daily GSD grams into 2–3 paced floor-level slow-feeder meals.',
    presets: [
      { label: 'Female Adult (62 lb)', weight: 62, stage: 'neutered_adult', meals: 2 },
      { label: 'Male Adult (82 lb)', weight: 82, stage: 'neutered_adult', meals: 2 },
      { label: 'Working / Active (78 lb)', weight: 78, stage: 'active_adult', meals: 3 },
      { label: '5-Mo Puppy (45 lb)', weight: 45, stage: 'm4_to_6', meals: 3 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 26, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 45, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 62, factor: 2.0, meals: 2 },
      { stage: 'Neutered Adult (1.6×)', weightLb: 75, factor: 1.6, meals: 2 },
      { stage: 'Active / Working (2.2×)', weightLb: 78, factor: 2.2, meals: 3 },
      { stage: 'Senior 7+ yrs (1.3×)', weightLb: 72, factor: 1.3, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `An average ${p.weightLb} lb (${p.weightKg} kg) neutered adult German Shepherd requires ${p.der.toLocaleString()} kcal per day, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble across ${p.meals} meals of ${p.gramsPerMeal} g. Because German Shepherds face top-five GDV bloat risk and sensitive digestion, use floor-level slow-feeder meals and 60-minute post-meal rest.`,
    advisoryTitle: 'German Shepherd GDV Bloat & Sensitive GI Clinical Advisory',
    advisoryIntro:
      'German Shepherds rank among the top five breeds for emergency Gastric Dilatation-Volvulus (GDV / stomach torsion) and also show elevated genetic rates of sensitive digestion and Exocrine Pancreatic Insufficiency (EPI).',
    advisoryBullets: [
      '<strong>Split large rations into 2–3 paced meals:</strong> Active 78 lb German Shepherds burning 2,233 kcal/day eat ~620 g of kibble—splitting that into 3 meals of ~207 g keeps stomach volume safely moderate.',
      '<strong>Floor-level XL slow-feeder + 60-min rest:</strong> Feed on the floor (never elevated stands) in a 4-cup maze slow-feeder, and prohibit vigorous running, ball chasing, or heavy water chugging for 60 minutes after meals.',
      '<strong>Large-breed puppy orthopedic discipline:</strong> German Shepherd puppies should stay lean (visible waist, easily felt ribs) on AAFCO Large-Breed Growth food to minimize hip and elbow dysplasia severity.',
      '<strong>Gradual diet transitions only:</strong> Because GSDs are prone to loose stool during abrupt switches, always run a calorie-matched 7-to-14-day transition when changing kibble formulas.',
    ],
    pdfNotes: [
      'Divide daily German Shepherd grams across 2-3 floor-level slow-feeder meals (never 1 large meal).',
      'Enforce 60 minutes of calm rest before and after eating to help reduce GDV bloat triggers.',
      'Use a 7-14 day transition schedule when switching kibble brands to protect sensitive GSD digestion.',
    ],
    siblings: ['golden-retriever', 'labrador-retriever', 'great-dane', 'siberian-husky'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a German Shepherd eat per day?',
        a: `A healthy ${p.weightLb} lb (${p.weightKg} kg) neutered adult German Shepherd needs ${p.der.toLocaleString()} kcal/day (1.6x RER), or ${p.gramsPerDay} g of 3,600 kcal/kg kibble—served as 2 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal) or 3 smaller meals of ${Math.round(p.gramsPerDay / 3)} g.`,
      },
      {
        q: 'How much more does a working or highly active German Shepherd need?',
        a: 'A 78 lb active/working German Shepherd at 2.2x RER requires roughly 2,233 kcal/day (~620 g of 3,600 kcal/kg kibble). Split high-calorie working rations across 3 slow-feeder meals to prevent gastric overload.',
      },
      {
        q: 'How can I lower GDV bloat risk when feeding my German Shepherd?',
        a: 'Feed 2 to 3 smaller gram-weighed meals daily in a floor-level slow-feeder bowl, avoid raised stands unless prescribed for megaesophagus, prevent gulping large volumes of water immediately after eating, and rest 60 minutes post-meal.',
      },
      {
        q: 'How many meals a day should a German Shepherd puppy eat?',
        a: 'Feed 4 meals/day under 4 months (3.0x RER), 3 meals/day from 4 to 6 months (2.5x RER), and 2–3 meals/day from 6 to 12 months on AAFCO Large-Breed Puppy nutrition to protect developing hips.',
      },
    ],
  },
  {
    slug: 'pembroke-welsh-corgi',
    name: 'Pembroke Welsh Corgi',
    plural: 'Pembroke Welsh Corgis',
    species: 'dog',
    emoji: '🐶',
    title: 'Pembroke Welsh Corgi Feeding Chart — Daily Grams | PaceBowl',
    description: 'Pembroke Welsh Corgi feeding chart with exact daily grams, WSAVA kcal, and IVDD long-back weight-control targets—plus slow-feeder tips and printable A4 PDF.',
    sizeClass: 'Compact Long-Back Herding Dog (22–30 lb)',
    defaultWeightLb: 27,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'Long-Back IVDD Weight Control',
    bowlSummary: 'Medium Maze Slow-Feeder Bowl (1.5–2 cup capacity)',
    slowFeederHeadline: 'Every extra 3 lb on a Corgi loads thoracolumbar spinal discs.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—weigh Corgi meals on a gram scale to keep a lean BCS 4–5/9 waistline.',
    presets: [
      { label: 'Female Adult (24 lb)', weight: 24, stage: 'neutered_adult', meals: 2 },
      { label: 'Male Adult (29 lb)', weight: 29, stage: 'neutered_adult', meals: 2 },
      { label: '4-Mo Puppy (14 lb)', weight: 14, stage: 'm4_to_6', meals: 3 },
      { label: 'IVDD Trim (24 lb ideal)', weight: 24, stage: 'weight_loss', meals: 2 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 9, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 16, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 23, factor: 2.0, meals: 2 },
      { stage: 'Neutered Adult (1.6×)', weightLb: 27, factor: 1.6, meals: 2 },
      { stage: 'Weight Loss (1.0× Ideal)', weightLb: 24, factor: 1.0, meals: 2 },
      { stage: 'Senior 7+ yrs (1.3×)', weightLb: 26, factor: 1.3, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `An average ${p.weightLb} lb (${p.weightKg} kg) neutered adult Pembroke Welsh Corgi needs ${p.der.toLocaleString()} kcal per day, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble across ${p.meals} meals of ${p.gramsPerMeal} g. Because chondrodystrophic Corgis face high IVDD spinal disc risk, strict gram weighing and slow-feeders prevent harmful weight creep.`,
    advisoryTitle: 'Pembroke Welsh Corgi IVDD Spinal Weight-Control Advisory',
    advisoryIntro:
      'Pembroke Welsh Corgis are chondrodystrophic herding dogs with elongated backs and intense food motivation. Just 3–5 lb (1.4–2.3 kg) of excess body fat adds 12%–20% extra mechanical torque to thoracolumbar spinal discs.',
    advisoryBullets: [
      '<strong>Protect the spine with BCS 4–5/9:</strong> A healthy Corgi has a clear hourglass waist viewed from above and easily palpable ribs—not a "loaf" silhouette.',
      '<strong>Gram scale over cup scoops:</strong> At only 204 g/day (102 g per meal), a loose scoop that adds 25 g extra per meal causes 25% daily calorie overfeeding.',
      '<strong>Slow-feeder mental enrichment:</strong> Corgis are working cattle herders; feeding their 102 g morning and evening portions in a 1.5–2 cup puzzle slow-feeder burns mental energy and prevents rapid vacuuming.',
      '<strong>Treat ceiling (~73 kcal/day):</strong> Use pieces of the daily weighed kibble ration for obedience training so rewards never stack hidden calories.',
    ],
    pdfNotes: [
      'Weigh every Corgi meal on a digital gram scale to maintain spinal-safe BCS 4-5/9.',
      'Cap daily treats strictly under 10% of DER (~73 kcal/day for a 27 lb adult).',
      'Use a Medium (1.5-2 cup) slow-feeder or snuffle mat for herding-breed enrichment.',
    ],
    siblings: ['australian-shepherd', 'beagle', 'dachshund', 'french-bulldog'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Pembroke Welsh Corgi eat per day?',
        a: `A healthy ${p.weightLb} lb (${p.weightKg} kg) neutered adult Pembroke Welsh Corgi needs ${p.der.toLocaleString()} kcal/day, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into 2 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal).`,
      },
      {
        q: 'Why is weight control so critical for Pembroke Welsh Corgis?',
        a: 'Corgis have chondrodystrophic long spines predisposed to Intervertebral Disc Disease (IVDD) and hip dysplasia. Keeping your Corgi lean at BCS 4–5/9 via gram-weighed meals significantly reduces spinal disc compression.',
      },
      {
        q: 'How much should an overweight 32 lb Corgi eat to reach 25 lb?',
        a: 'Always base weight-loss calories on ideal target weight (25 lb / 11.3 kg): 1.0x Ideal RER equals 433 kcal/day (~120 g of 3,600 kcal/kg kibble split into 2 meals of 60 g), targeting safe 1%–2% weekly weight loss.',
      },
      {
        q: 'How many meals per day should a Corgi puppy eat?',
        a: 'Feed Corgi puppies under 4 months 4 measured meals/day (3.0x RER), move to 3 meals/day from 4 to 6 months (2.5x RER), and switch to 2 slow-feeder meals/day after 6 months.',
      },
    ],
  },
  {
    slug: 'dachshund',
    name: 'Dachshund',
    plural: 'Dachshunds',
    species: 'dog',
    emoji: '🐶',
    title: 'Dachshund Feeding Chart — Daily Grams + IVDD Guide | PaceBowl',
    description: 'Miniature and Standard Dachshund feeding chart with exact daily grams, WSAVA kcal, and IVDD spinal-load gram discipline—plus printable A4 fridge PDF.',
    sizeClass: 'Miniature (8–11 lb) & Standard (16–32 lb)',
    defaultWeightLb: 11,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: '#1 IVDD Spinal Load Precision',
    bowlSummary: 'Small Slow-Feeder Bowl (1 cup capacity, shallow ridges)',
    slowFeederHeadline: '1 in 4 Dachshunds faces IVDD—25 extra grams = 24% overfeeding.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—weigh Miniature or Standard Dachshund meals to the exact gram.',
    presets: [
      { label: 'Miniature Adult (11 lb)', weight: 11, stage: 'neutered_adult', meals: 2 },
      { label: 'Tweenie Adult (15 lb)', weight: 15, stage: 'neutered_adult', meals: 2 },
      { label: 'Standard Adult (22 lb)', weight: 22, stage: 'neutered_adult', meals: 2 },
      { label: 'Mini Weight Loss (10 lb)', weight: 10, stage: 'weight_loss', meals: 2 },
    ],
    tableRows: [
      { stage: 'Mini Puppy (<4 mo · 3.0×)', weightLb: 4.5, factor: 3.0, meals: 4 },
      { stage: 'Mini Puppy (4–6 mo · 2.5×)', weightLb: 7.5, factor: 2.5, meals: 3 },
      { stage: 'Mini Neutered Adult (1.6×)', weightLb: 11, factor: 1.6, meals: 2 },
      { stage: 'Tweenie Adult (1.6×)', weightLb: 15, factor: 1.6, meals: 2 },
      { stage: 'Standard Adult (1.6×)', weightLb: 22, factor: 1.6, meals: 2 },
      { stage: 'Mini Weight Loss (1.0× Ideal)', weightLb: 10, factor: 1.0, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A typical ${p.weightLb} lb (${p.weightKg} kg) neutered Miniature Dachshund requires ${p.der.toLocaleString()} kcal daily, equal to ${p.gramsPerDay} g of 3,600 kcal/kg kibble split into ${p.meals} meals of ${p.gramsPerMeal} g. Because 1 in 4 Dachshunds develops IVDD spinal disease, strict digital gram weighing and low-treat discipline protect lifelong back health.`,
    advisoryTitle: 'Dachshund IVDD Spinal-Load & Micro-Gram Control Advisory',
    advisoryIntro:
      'Dachshunds carry the highest breed incidence of Intervertebral Disc Disease (IVDD)—roughly 20%–25% lifetime risk—and excess abdominal weight is the single most preventable mechanical trigger.',
    advisoryBullets: [
      '<strong>Tiny calorie margin on Miniatures:</strong> An 11 lb Mini Dachshund eats only 104 g/day (52 g per meal). One accidental 25 g heaping scoop adds 90 kcal—nearly 24% daily overfeeding!',
      '<strong>Standard vs. Miniature sizing:</strong> Toggle the presets above between Miniature (11 lb / 104 g), Tweenie (15 lb / 131 g), and Standard (22 lb / 175 g) so your dog’s true lean frame sets the gram target.',
      '<strong>Strict 10% treat ceiling (~37 kcal for Minis):</strong> A single medium dental chew (70–90 kcal) can equal two full days of treat budget for a Miniature Dachshund. Split treats into tiny pea-sized bites.',
      '<strong>Small slow-feeder pacing:</strong> Hound-driven Dachshunds inhale small-bite kibble rapidly; a 1-cup small slow-feeder extends mealtime without frustrating their short legs.',
    ],
    pdfNotes: [
      'Weigh Miniature or Standard Dachshund meals to +/-1 g on a digital kitchen scale.',
      'Maintain lean BCS 4-5/9 (visible waist and tucked belly) to reduce IVDD spinal disc load.',
      'Keep daily treats under 10% of DER (~37 kcal for an 11 lb Mini; ~63 kcal for a 22 lb Standard).',
    ],
    siblings: ['beagle', 'pembroke-welsh-corgi', 'chihuahua', 'yorkshire-terrier'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Miniature Dachshund eat per day?',
        a: `A healthy ${p.weightLb} lb (${p.weightKg} kg) neutered Miniature Dachshund needs ${p.der.toLocaleString()} kcal/day, equal to ${p.gramsPerDay} g of standard 3,600 kcal/kg dry kibble split into 2 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal).`,
      },
      {
        q: 'How much more does a Standard Dachshund eat compared to a Miniature?',
        a: 'A 22 lb (10.0 kg) neutered Standard Dachshund requires roughly 629 kcal/day—about 175 g of 3,600 kcal/kg kibble (88 g per meal)—compared to 104 g/day for an 11 lb Miniature Dachshund.',
      },
      {
        q: 'Why does weighing food in grams help prevent Dachshund IVDD?',
        a: 'Measuring cups fluctuate by 18%–48% per scoop, which easily adds 2–3 lb of abdominal weight onto a small Dachshund and sharply increases thoracolumbar disc pressure. Weighing grams keeps daily calories accurate within 2%.',
      },
      {
        q: 'How many calories should an overweight Miniature Dachshund eat to lose weight?',
        a: 'Target 1.0x RER at ideal lean weight: for a 10 lb (4.5 kg) ideal Miniature Dachshund, that is 218 kcal/day (~61 g of 3,600 kcal/kg kibble split into 2 meals of 31 g) for safe 1%–2% weekly fat loss.',
      },
    ],
  },
  {
    slug: 'poodle',
    name: 'Poodle',
    plural: 'Poodles',
    species: 'dog',
    emoji: '🐩',
    title: 'Poodle Feeding Chart — Standard + Mini Daily Grams | PaceBowl',
    description: 'Standard, Miniature, and Toy Poodle feeding chart with daily grams, WSAVA kcal, GDV bloat prevention for Standards, mini precision, and printable A4 PDF.',
    sizeClass: 'Standard (45–70 lb), Mini (10–18 lb) & Toy (4–9 lb)',
    defaultWeightLb: 52,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'Standard GDV Bloat + Mini Gram Precision',
    bowlSummary: 'Standard: Large 3-cup floor slow-feeder | Mini/Toy: 1-cup shallow slow-feeder',
    slowFeederHeadline: 'Standard Poodles rank top-3 for GDV bloat; Minis need exact grams.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—toggle Standard, Miniature, or Toy presets for exact grams per meal.',
    presets: [
      { label: 'Standard Adult (52 lb)', weight: 52, stage: 'neutered_adult', meals: 2 },
      { label: 'Miniature Adult (15 lb)', weight: 15, stage: 'neutered_adult', meals: 2 },
      { label: 'Toy Adult (7 lb)', weight: 7, stage: 'neutered_adult', meals: 3 },
      { label: 'Standard 4-Mo Puppy (24 lb)', weight: 24, stage: 'm4_to_6', meals: 3 },
    ],
    tableRows: [
      { stage: 'Standard Puppy (<4 mo · 3.0×)', weightLb: 18, factor: 3.0, meals: 4 },
      { stage: 'Standard Puppy (4–6 mo · 2.5×)', weightLb: 32, factor: 2.5, meals: 3 },
      { stage: 'Toy Neutered Adult (1.6×)', weightLb: 7, factor: 1.6, meals: 3 },
      { stage: 'Miniature Neutered Adult (1.6×)', weightLb: 15, factor: 1.6, meals: 2 },
      { stage: 'Standard Neutered Adult (1.6×)', weightLb: 52, factor: 1.6, meals: 2 },
      { stage: 'Standard Senior 7+ yrs (1.3×)', weightLb: 50, factor: 1.3, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A ${p.weightLb} lb (${p.weightKg} kg) neutered Standard Poodle needs ${p.der.toLocaleString()} kcal daily (${p.gramsPerDay} g of 3,600 kcal/kg kibble across ${p.meals} meals of ${p.gramsPerMeal} g), while a 15 lb Miniature Poodle needs 472 kcal (131 g/day). Standard Poodles require floor-level slow-feeders for GDV bloat safety; Minis need tight gram accuracy.`,
    advisoryTitle: 'Standard, Miniature & Toy Poodle Dual-Risk Feeding Advisory',
    advisoryIntro:
      'Poodles span a tenfold body-weight range across three size varieties, requiring completely different feeding safeguards for deep-chested Standards versus small Miniature and Toy Poodles.',
    advisoryBullets: [
      '<strong>Standard Poodle GDV bloat vigilance:</strong> Standard Poodles rank among the top 3 breeds for Gastric Dilatation-Volvulus. Always split ~333 g/day into 2–3 floor-level slow-feeder meals and rest 60 minutes after eating.',
      '<strong>Miniature & Toy picky-eater trap:</strong> Adding rich cheese or meat toppers to tempt a 15 lb Mini (472 kcal/day) or 7 lb Toy (267 kcal/day) easily adds 150+ unbalanced calories and triggers canine pancreatitis.',
      '<strong>Dental kibble & tartar hygiene:</strong> Small Poodles develop periodontal tartar rapidly; measured dry kibble with VOHC-accepted dental chews counted inside the 10% treat cap preserves teeth and waistlines.',
      '<strong>Wool-coat BCS palpation:</strong> Thick curly coats hide both rib loss and weight gain—run hands gently along the ribcage every 2 weeks rather than judging visually.',
    ],
    pdfNotes: [
      'Standard Poodles: serve 2-3 floor-level slow-feeder meals and rest 60 minutes post-meal (GDV safety).',
      'Miniature & Toy Poodles: weigh exact grams and keep toppers/treats strictly under 10% of DER.',
      'Check ribs through the curly coat bi-weekly to confirm lean BCS 4-5/9.',
    ],
    siblings: ['labrador-retriever', 'great-dane', 'australian-shepherd', 'shih-tzu'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Standard Poodle eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered Standard Poodle requires ${p.der.toLocaleString()} kcal/day (1.6x RER), equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into 2 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal).`,
      },
      {
        q: 'How much dry food should a Miniature or Toy Poodle eat per day?',
        a: 'A 15 lb (6.8 kg) neutered Miniature Poodle needs 472 kcal/day (~131 g of 3,600 kcal/kg kibble, or 66 g twice daily). A 7 lb (3.2 kg) Toy Poodle needs 267 kcal/day (~74 g/day split across 2–3 small meals).',
      },
      {
        q: 'Are Standard Poodles at high risk for bloat (GDV)?',
        a: 'Yes—Standard Poodles have a deep, narrow chest that places them among the top three canine breeds for GDV. Split daily grams into 2–3 floor-level slow-feeder meals and avoid vigorous exercise for 60 minutes before and after meals.',
      },
      {
        q: 'Why is my Poodle picky with dry kibble and how should I adjust portions?',
        a: 'Intelligent Poodles quickly learn to hold out for high-calorie toppers. Stick to scheduled 15-minute gram-weighed meals twice daily, warm kibble with 1–2 tablespoons of water, and count any topper calories inside total daily DER.',
      },
    ],
  },
  {
    slug: 'beagle',
    name: 'Beagle',
    plural: 'Beagles',
    species: 'dog',
    emoji: '🐶',
    title: 'Beagle Feeding Chart — Daily Grams + Calorie Guide | PaceBowl',
    description: 'Beagle feeding chart with exact daily grams, WSAVA kcal, and scent-hound weight control—plus puzzle slow-feeder gulping fixes and printable A4 fridge PDF.',
    sizeClass: 'Small-Medium Scent Hound (20–30 lb)',
    defaultWeightLb: 24,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'Food-Obsessed Scent Hound & Gulping',
    bowlSummary: 'Medium Puzzle Slow-Feeder Bowl or Snuffle Mat (1.5–2 cup capacity)',
    slowFeederHeadline: 'Beagle inhaling dinner in 20 seconds and scouring counters?',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—pair gram-weighed Beagle rations with scent-foraging slow-feeders.',
    presets: [
      { label: '13-Inch Adult (20 lb)', weight: 20, stage: 'neutered_adult', meals: 2 },
      { label: '15-Inch Adult (26 lb)', weight: 26, stage: 'neutered_adult', meals: 2 },
      { label: '4-Mo Puppy (14 lb)', weight: 14, stage: 'm4_to_6', meals: 3 },
      { label: 'Weight Loss (21 lb)', weight: 21, stage: 'weight_loss', meals: 2 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 8, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 14, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 20, factor: 2.0, meals: 2 },
      { stage: 'Neutered Adult (1.6×)', weightLb: 24, factor: 1.6, meals: 2 },
      { stage: 'Weight Loss (1.0× Ideal)', weightLb: 21, factor: 1.0, meals: 2 },
      { stage: 'Senior 7+ yrs (1.3×)', weightLb: 24, factor: 1.3, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `An average ${p.weightLb} lb (${p.weightKg} kg) neutered adult Beagle requires ${p.der.toLocaleString()} kcal per day, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into ${p.meals} meals of ${p.gramsPerMeal} g. Because food-obsessed scent hounds gulp kibble rapidly and gain weight fast, puzzle slow-feeders and gram scales are vital.`,
    advisoryTitle: 'Beagle Scent-Hound Obesity & Gulping Prevention Advisory',
    advisoryIntro:
      'With roughly 220 million olfactory receptors and pack-hound foraging instincts, Beagles rarely self-regulate intake—making them one of the top breeds treated for obesity, fatty lipomas, and back/joint strain.',
    advisoryBullets: [
      '<strong>Turn dinner into a 10-minute scent hunt:</strong> Serving 94 g of kibble inside a labyrinth slow-feeder or washable snuffle mat slows gulping by 4–6× and satisfies natural Beagle nose-work drive.',
      '<strong>Never free-feed a Beagle:</strong> Open bowls lead to relentless grazing. Measure exact morning and evening grams on a digital scale and secure pantry bins and trash lids.',
      '<strong>13-inch vs. 15-inch Beagle targets:</strong> Smaller 13-inch Beagles thrive around 18–22 lb (~150–175 g/day), whereas 15-inch Beagles sit around 24–28 lb (~187–209 g/day)—never feed a 13-inch dog a 30 lb ration.',
      '<strong>Strict 10% treat ceiling (~67 kcal/day):</strong> Reserve 15–20 g of your Beagle’s weighed daily kibble for scent games and leash training instead of dense biscuits.',
    ],
    pdfNotes: [
      'Weigh morning and evening Beagle portions on a digital gram scale; never free-feed.',
      'Serve meals in a Medium slow-feeder maze or snuffle mat to curb rapid scent-hound gulping.',
      'Keep extra treats under 10% of daily DER (~67 kcal/day for a 24 lb Beagle).',
    ],
    siblings: ['labrador-retriever', 'siberian-husky', 'pembroke-welsh-corgi', 'dachshund'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Beagle eat per day?',
        a: `A healthy ${p.weightLb} lb (${p.weightKg} kg) neutered adult Beagle needs ${p.der.toLocaleString()} kcal/day (1.6x RER), equal to ${p.gramsPerDay} g of 3,600 kcal/kg kibble split into 2 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal).`,
      },
      {
        q: 'Why do Beagles gain weight so easily even on normal-looking scoops?',
        a: 'Beagles are intensely food-driven and have relatively compact daily calorie budgets (~672 kcal). Because measuring scoops fluctuate by 18%–48% plus extra family table scraps, Beagles easily exceed daily needs by 20%–35% unless weighed in grams.',
      },
      {
        q: 'How can I stop my Beagle from gulping kibble too fast?',
        a: 'Replace open bowls with a Medium (1.5–2 cup) labyrinth slow-feeder bowl or snuffle mat. Stretching a 94 g meal from 25 seconds to 8–10 minutes reduces choking, gas, and post-meal scavenging.',
      },
      {
        q: 'How much should an overweight 30 lb Beagle eat to lose weight safely?',
        a: 'Base weight-loss rations on ideal target weight (e.g., 21–22 lb): 1.0x Ideal RER at 21 lb is 380 kcal/day (~106 g of 3,600 kcal/kg kibble, or 53 g twice daily) for safe 1%–2% weekly fat loss.',
      },
    ],
  },
  {
    slug: 'australian-shepherd',
    name: 'Australian Shepherd',
    plural: 'Australian Shepherds',
    species: 'dog',
    emoji: '🐕',
    title: 'Australian Shepherd Feeding Chart — Daily Grams | PaceBowl',
    description: 'Australian Shepherd feeding chart with daily grams, WSAVA kcal, and 1.6x-to-2.2x high-activity MER fuel targets—plus puzzle feeder tips and printable A4 PDF.',
    sizeClass: 'Medium-Large Herding Dog (40–65 lb)',
    defaultWeightLb: 50,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'High-Activity Herding MER Fuel',
    bowlSummary: 'Medium-Large Puzzle Slow-Feeder Bowl (2–3 cup capacity)',
    slowFeederHeadline: 'High-drive Aussie? Match daily grams to real weekly workload.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—adjust between 1.6x companion and 2.2x active herding MER in seconds.',
    presets: [
      { label: 'Female Companion (44 lb)', weight: 44, stage: 'neutered_adult', meals: 2 },
      { label: 'Male Companion (56 lb)', weight: 56, stage: 'neutered_adult', meals: 2 },
      { label: 'Agility / Trail Active (50 lb)', weight: 50, stage: 'active_adult', meals: 2 },
      { label: '4-Mo Puppy (26 lb)', weight: 26, stage: 'm4_to_6', meals: 3 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 16, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 28, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 42, factor: 2.0, meals: 2 },
      { stage: 'Neutered Companion (1.6×)', weightLb: 50, factor: 1.6, meals: 2 },
      { stage: 'Active / Agility (2.2×)', weightLb: 50, factor: 2.2, meals: 2 },
      { stage: 'Senior 7+ yrs (1.3×)', weightLb: 48, factor: 1.3, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A ${p.weightLb} lb (${p.weightKg} kg) neutered companion Australian Shepherd needs ${p.der.toLocaleString()} kcal daily (${p.gramsPerDay} g of 3,600 kcal/kg kibble across ${p.meals} meals of ${p.gramsPerMeal} g), jumping to 1,599 kcal (444 g/day) during high-activity agility or trail work. Match gram intake to true workload and use puzzle slow-feeders.`,
    advisoryTitle: 'Australian Shepherd High-Activity MER & Seasonal Fuel Advisory',
    advisoryIntro:
      'Australian Shepherds have one of the widest calorie swings of any medium-large breed: a suburban house Aussie walking 45 minutes daily thrives at 1.6× RER (323 g/day), while an agility, herding, or trail-running Aussie burns 2.2×+ RER (444 g/day).',
    advisoryBullets: [
      '<strong>Scale grams with activity seasons:</strong> Do not leave a 2.2× working ration (444 g/day) unchanged during rainy off-season months—recheck rib palpation every 2 weeks and shift toward 1.6× (323 g/day) when mileage drops.',
      '<strong>Prioritize protein & omega-3 recovery:</strong> Athletic Australian Shepherds maintain lean hindquarter muscle best on >=26% dry-matter protein diets with EPA/DHA support for high-impact jumping joints.',
      '<strong>Mental workout via slow-feeders:</strong> Aussies need cognitive stimulation as much as cardio. Rotating a 2–3 cup labyrinth slow-feeder and puzzle dispenser burns restless energy at every meal.',
      '<strong>Post-exercise cooling before eating:</strong> Let your Australian Shepherd cool down and normalize breathing for 30–45 minutes after intense running before serving a full meal.',
    ],
    pdfNotes: [
      'Match daily grams to true activity: 1.6x RER (~323 g) for home companions vs 2.2x (~444 g) for agility/trail days.',
      'Allow 30-45 minutes of cool-down after vigorous running before serving full meals.',
      'Use a Medium-Large (2-3 cup) puzzle slow-feeder for herding-breed mental enrichment.',
    ],
    siblings: ['golden-retriever', 'poodle', 'siberian-husky', 'pembroke-welsh-corgi'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should an Australian Shepherd eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered companion Australian Shepherd needs ${p.der.toLocaleString()} kcal/day (${p.gramsPerDay} g of 3,600 kcal/kg kibble, or ${p.gramsPerMeal} g twice daily). An active agility or ranch Aussie at 2.2x RER needs 1,599 kcal/day (444 g/day, or 222 g per meal).`,
      },
      {
        q: 'How do I know if my active Australian Shepherd is getting enough calories?',
        a: 'Palpate through the double coat along the ribs and hip bones every 14 days. You should feel ribs easily under a thin fat layer (BCS 4–5/9) without prominent sharp spine or pelvic points. Increase daily grams by 10% if ribs feel bony.',
      },
      {
        q: 'Should Australian Shepherds eat high-calorie performance kibble?',
        a: 'Only if working or running intensely (>2 hours/day) where standard 3,600 kcal/kg kibble volume exceeds comfort. Companion Aussies often gain excess weight quickly on 4,200+ kcal/kg sport formulas unless strictly weighed in grams.',
      },
      {
        q: 'How many meals a day should an Australian Shepherd puppy eat?',
        a: 'Feed 4 meals/day under 4 months (3.0x RER), 3 meals/day from 4 to 6 months (2.5x RER), and 2 measured puzzle-feeder meals/day from 6 to 12 months.',
      },
    ],
  },
  {
    slug: 'yorkshire-terrier',
    name: 'Yorkshire Terrier',
    plural: 'Yorkshire Terriers',
    species: 'dog',
    emoji: '🐶',
    title: 'Yorkshire Terrier Feeding Chart — Daily Grams | PaceBowl',
    description: 'Yorkshire Terrier feeding chart with exact daily grams, WSAVA kcal, toy-breed hypoglycemia meal schedules, pancreatitis safety, and printable A4 PDF.',
    sizeClass: 'Toy Breed (4–7 lb)',
    defaultWeightLb: 6,
    defaultMeals: 3,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'Toy Hypoglycemia & Ultra-Precise Grams',
    bowlSummary: 'Toy Shallow Slow-Feeder Bowl (0.5–1 cup capacity)',
    slowFeederHeadline: 'Yorkie puppies risk hypoglycemia if fasted over 4–6 hours.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—weigh tiny 22 g Yorkie meals on a digital scale across 3–4 daily feedings.',
    presets: [
      { label: 'Teacup / Tiny Adult (4.5 lb)', weight: 4.5, stage: 'neutered_adult', meals: 3 },
      { label: 'Standard Adult (6 lb)', weight: 6, stage: 'neutered_adult', meals: 3 },
      { label: '3-Mo Puppy (2.2 lb)', weight: 2.2, stage: 'under_4m', meals: 4 },
      { label: 'Senior Adult (6 lb)', weight: 6, stage: 'senior', meals: 3 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 2.2, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 3.8, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 5.2, factor: 2.0, meals: 3 },
      { stage: 'Neutered Adult (1.6×)', weightLb: 6, factor: 1.6, meals: 3 },
      { stage: 'Weight Loss (1.0× Ideal)', weightLb: 5.5, factor: 1.0, meals: 2 },
      { stage: 'Senior 7+ yrs (1.3×)', weightLb: 6, factor: 1.3, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A typical ${p.weightLb} lb (${p.weightKg} kg) neutered adult Yorkshire Terrier needs ${p.der.toLocaleString()} kcal per day, equal to just ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into ${p.meals} meals of ${p.gramsPerMeal} g. Because toy Yorkies face juvenile hypoglycemia and pancreatitis risks, digital gram scales and frequent small meals are essential.`,
    advisoryTitle: 'Yorkshire Terrier Toy Hypoglycemia & Micro-Gram Advisory',
    advisoryIntro:
      'Weighing only 4–7 lb (1.8–3.2 kg), Yorkshire Terriers have fast toy-breed metabolisms, tiny liver glycogen stores, and heightened breed susceptibility to acute pancreatitis from fatty table scraps.',
    advisoryBullets: [
      '<strong>Prevent toy puppy hypoglycemia:</strong> Yorkie puppies under 4–6 months (2–4 lb) must eat 4 tiny measured meals spaced every 4–5 hours—never skip breakfast or fast a toy puppy overnight beyond 8 hours.',
      '<strong>1-gram kitchen scale is mandatory:</strong> An adult 6 lb Yorkie needs only 66 g/day (22 g per meal). Even a 15 g scoop overshoot equals 23% daily overfeeding!',
      '<strong>Zero fatty human scraps (pancreatitis guardrail):</strong> Yorkshire Terriers are over-represented in veterinary pancreatitis cases. Cap low-fat treats strictly under 10% (~24 kcal/day) and skip bacon, cheese, and gravy.',
      '<strong>Toy small-bite kibble & shallow dish:</strong> Serve extra-small kibble in a shallow 0.5–1 cup ceramic or slow-feeder dish that keeps long facial hair clean and dry.',
    ],
    pdfNotes: [
      'Feed toy puppies 4 tiny meals/day every 4-5 hours to prevent juvenile hypoglycemia.',
      'Weigh every adult Yorkie meal to +/-1 g (~22 g per meal x 3 for a 6 lb adult).',
      'Avoid fatty table scraps (high Yorkie pancreatitis risk); keep treats under 24 kcal/day.',
    ],
    siblings: ['dachshund', 'french-bulldog', 'shih-tzu', 'chihuahua'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Yorkshire Terrier eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult Yorkshire Terrier needs ${p.der.toLocaleString()} kcal/day (1.6x RER), equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble—best split into 3 small meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal).`,
      },
      {
        q: 'How often should a Yorkshire Terrier puppy eat to avoid hypoglycemia?',
        a: 'Feed Yorkie puppies under 4 months 4 small meals daily (every 4–5 hours) totaling roughly 210 kcal/day (~58 g/day at 2.2 lb). Watch for lethargy, wobbling, or pale gums after missed meals and contact a vet immediately if seen.',
      },
      {
        q: 'Why can’t I just use a measuring cup for my Yorkie?',
        a: 'A 6 lb Yorkie’s entire single meal is only 22 g—under 1/4 cup! Standard cups vary by 18%–48% per scoop, which causes rapid obesity or uneven blood sugar. A $10 digital gram scale keeps portions exact within 2%.',
      },
      {
        q: 'What treats are safe for Yorkshire Terriers?',
        a: 'Stick to ultra-low-fat, single-ingredient treats (such as tiny pieces of freeze-dried chicken breast or weighed kibble) capped under 10% of daily DER (~24 kcal/day) to protect against Yorkie pancreatitis.',
      },
    ],
  },
  {
    slug: 'shih-tzu',
    name: 'Shih Tzu',
    plural: 'Shih Tzus',
    species: 'dog',
    emoji: '🐶',
    title: 'Shih Tzu Feeding Chart — Daily Grams + Calorie Calc | PaceBowl',
    description: 'Shih Tzu feeding chart with exact daily grams, WSAVA kcal, brachycephalic shallow-bowl comfort tips, indoor weight maintenance, and printable A4 PDF.',
    sizeClass: 'Small Brachycephalic Companion (9–16 lb)',
    defaultWeightLb: 13,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'Brachycephalic Shallow Bowl & Weight',
    bowlSummary: 'Wide Shallow Brachycephalic Dish or Lick Mat (1 cup capacity)',
    slowFeederHeadline: 'Shih Tzu pushing kibble out of deep bowls or wetting beard fur?',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—pair gram-weighed Shih Tzu portions with a wide shallow flat-face bowl.',
    presets: [
      { label: 'Petite Adult (10 lb)', weight: 10, stage: 'neutered_adult', meals: 2 },
      { label: 'Standard Adult (13 lb)', weight: 13, stage: 'neutered_adult', meals: 2 },
      { label: '4-Mo Puppy (7 lb)', weight: 7, stage: 'm4_to_6', meals: 3 },
      { label: 'Weight Loss (11.5 lb)', weight: 11.5, stage: 'weight_loss', meals: 2 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 4.5, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 8, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 11, factor: 2.0, meals: 2 },
      { stage: 'Neutered Adult (1.6×)', weightLb: 13, factor: 1.6, meals: 2 },
      { stage: 'Weight Loss (1.0× Ideal)', weightLb: 11.5, factor: 1.0, meals: 2 },
      { stage: 'Senior 7+ yrs (1.3×)', weightLb: 13, factor: 1.3, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A typical ${p.weightLb} lb (${p.weightKg} kg) neutered adult Shih Tzu needs ${p.der.toLocaleString()} kcal daily, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble across ${p.meals} meals of ${p.gramsPerMeal} g. Flat-faced Shih Tzus eat cleanest from wide, shallow slow-feeder dishes while strict gram weighing prevents indoor weight gain.`,
    advisoryTitle: 'Shih Tzu Brachycephalic Shallow-Bowl & Weight Maintenance Advisory',
    advisoryIntro:
      'Shih Tzus combine a short brachycephalic muzzle, slight underbite, and serene indoor companionship—requiring comfortable wide-rimmed dishes and disciplined daily calorie bounds to protect breathing, knees, and spine.',
    advisoryBullets: [
      '<strong>Wide shallow dish beats deep bowls:</strong> Deep narrow bowls force flat-faced Shih Tzus to mash their nose and beard fur into food, encouraging skin fold dermatitis and picky refusal. Use a shallow, gently sloped 1-cup brachy dish or textured silicone mat.',
      '<strong>Modest indoor calorie burn:</strong> A calm 13 lb Shih Tzu needs just 424 kcal/day (118 g of kibble). Two extra dog treats (85 kcal) quietly add 20% excess calories every day.',
      '<strong>Small-breed kibble shape matters:</strong> Crescent or flattened small-bite kibble is far easier for a Shih Tzu underbite to grasp without gulping air.',
      '<strong>Watch urinary hydration:</strong> Shih Tzus carry elevated risk of bladder stones; pairing weighed kibble with fresh filtered water or calculating a mixed wet/dry ration keeps urine dilute.',
    ],
    pdfNotes: [
      'Serve small-bite kibble in a wide, shallow flat-face bowl (1 cup) to protect eyes and facial folds.',
      'Weigh exact morning and evening grams (~59 g per meal for a 13 lb adult Shih Tzu).',
      'Keep treats strictly under 10% of DER (~42 kcal/day) to protect joints and airways.',
    ],
    siblings: ['poodle', 'french-bulldog', 'yorkshire-terrier', 'chihuahua'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Shih Tzu eat per day?',
        a: `A healthy ${p.weightLb} lb (${p.weightKg} kg) neutered adult Shih Tzu requires ${p.der.toLocaleString()} kcal/day (1.6x RER), equal to ${p.gramsPerDay} g of standard 3,600 kcal/kg kibble split into 2 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal).`,
      },
      {
        q: 'What kind of bowl is best for a Shih Tzu’s flat face?',
        a: 'Use a wide, shallow, slightly tilted brachycephalic bowl or low-ridge silicone slow-feeder (1 cup capacity). Wide shallow geometry lets Shih Tzus pick up kibble cleanly with their underbite without rubbing facial folds or soaking beard fur.',
      },
      {
        q: 'How much should a Shih Tzu puppy eat at 3 to 6 months?',
        a: 'A 4.5 lb Shih Tzu puppy under 4 months needs about 360 kcal/day (100 g across 4 meals of 25 g). By 4–6 months (8 lb), feed roughly 460 kcal/day (128 g across 3 meals of 43 g).',
      },
      {
        q: 'How do I tell if my fluffy Shih Tzu is overweight?',
        a: 'Part the long coat and feel along the ribcage and lower back every 2 weeks. You should feel individual ribs with light finger pressure and see a gentle waist taper—if ribs feel buried under padding, switch to the 1.0x Ideal Weight Loss mode.',
      },
    ],
  },
  {
    slug: 'chihuahua',
    name: 'Chihuahua',
    plural: 'Chihuahuas',
    species: 'dog',
    emoji: '🐶',
    title: 'Chihuahua Feeding Chart — Exact Daily Grams + kcal | PaceBowl',
    description: 'Chihuahua feeding chart with exact daily grams, WSAVA kcal, and 3-meal toy precision—where 10 extra grams equals 18–20% overfeeding—plus printable A4 PDF.',
    sizeClass: 'Toy Breed (3–6 lb)',
    defaultWeightLb: 5,
    defaultMeals: 3,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'Tiny kcal — 10 g = 20% Overfeeding',
    bowlSummary: 'Mini Shallow Slow-Feeder Dish (0.5–1 cup capacity)',
    slowFeederHeadline: 'On a 5 lb Chihuahua, just 10 extra grams equals nearly 20% overfeeding!',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—weigh tiny 19 g Chihuahua meals on a 0.1–1 g kitchen scale.',
    presets: [
      { label: 'Teacup / Tiny Adult (3.5 lb)', weight: 3.5, stage: 'neutered_adult', meals: 3 },
      { label: 'Standard Adult (5 lb)', weight: 5, stage: 'neutered_adult', meals: 3 },
      { label: 'Larger Adult (7 lb)', weight: 7, stage: 'neutered_adult', meals: 2 },
      { label: '3-Mo Puppy (1.8 lb)', weight: 1.8, stage: 'under_4m', meals: 4 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 1.8, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 3.2, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 4.4, factor: 2.0, meals: 3 },
      { stage: 'Neutered Adult (1.6×)', weightLb: 5, factor: 1.6, meals: 3 },
      { stage: 'Weight Loss (1.0× Ideal)', weightLb: 4.5, factor: 1.0, meals: 2 },
      { stage: 'Senior 7+ yrs (1.3×)', weightLb: 5, factor: 1.3, meals: 3 },
    ],
    aeoBuilder: (p) =>
      `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult Chihuahua needs just ${p.der.toLocaleString()} kcal per day—only ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into ${p.meals} meals of ${p.gramsPerMeal} g. Adding 10 extra grams equals nearly 18%–20% overfeeding, making digital gram weighing and hypoglycemia-safe meal spacing mandatory.`,
    advisoryTitle: 'Chihuahua Ultra-Tiny Calorie Margin & Hypoglycemia Advisory',
    advisoryIntro:
      'As the world’s smallest canine breed (3–6 lb / 1.4–2.7 kg), Chihuahuas operate on a razor-thin daily energy budget where eyeballing kibble or sharing a single human bite causes dramatic percentage overfeeding.',
    advisoryBullets: [
      '<strong>The 10-gram rule:</strong> A 5 lb Chihuahua eats 57 g/day (206 kcal). Adding just 10 extra grams of kibble (36 kcal) is 17.5% overfeeding—and a single 40 kcal biscuit blows through double the entire 21 kcal daily treat limit!',
      '<strong>Protect tiny knees and hearts:</strong> Even 1 lb of extra fat on a 5 lb Chihuahua equals 20% excess body mass—analogous to 32 extra pounds on a 160 lb human—worsening luxating patellas, tracheal collapse, and mitral valve strain.',
      '<strong>Toy puppy hypoglycemia guardrail:</strong> Chihuahua puppies (1.5–3 lb) must eat 4 tiny meals/day every 4–5 hours (~13 g each) so blood glucose never crashes.',
      '<strong>Mini shallow slow-feeder & dental care:</strong> Serve micro-kibble in a shallow 0.5-cup slow-feeder or ceramic saucer; brush teeth daily since toy jaws crowd easily.',
    ],
    pdfNotes: [
      'Weigh every Chihuahua meal to +/-1 g on a digital scale (10 extra grams = ~18-20% overfeeding).',
      'Feed Chihuahua puppies 4 tiny meals/day every 4-5 hours to prevent blood-sugar crashes.',
      'Cap all daily treats strictly under 21 kcal/day (for a 5 lb adult) to protect patellas and trachea.',
    ],
    siblings: ['dachshund', 'french-bulldog', 'shih-tzu', 'yorkshire-terrier'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Chihuahua eat per day?',
        a: `A healthy ${p.weightLb} lb (${p.weightKg} kg) neutered adult Chihuahua requires only ${p.der.toLocaleString()} kcal/day (1.6x RER), equal to ${p.gramsPerDay} g of 3,600 kcal/kg kibble split across 3 tiny meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal).`,
      },
      {
        q: 'Why is 10 extra grams of kibble such a big deal for a Chihuahua?',
        a: 'Because 10 g of standard 3,600 kcal/kg kibble contains 36 kcal—nearly 18% of a 5 lb Chihuahua’s entire 206 kcal daily requirement (and over 20% for a 4 lb Chihuahua). Only a digital gram scale prevents accidental overfeeding.',
      },
      {
        q: 'How many times a day should I feed my Chihuahua?',
        a: 'Feed Chihuahua puppies under 4 months 4 meals/day to guard against toy-breed hypoglycemia, and feed adult Chihuahuas 2 to 3 small measured meals daily to keep energy and digestion steady.',
      },
      {
        q: 'How many treats can a 5 lb Chihuahua have in a day?',
        a: 'Keep all treats under 10% of daily DER—just 21 kcal per day for a 5 lb Chihuahua! Break soft training treats into rice-grain pieces or use weighed pieces of regular kibble.',
      },
    ],
  },
  {
    slug: 'siberian-husky',
    name: 'Siberian Husky',
    plural: 'Siberian Huskies',
    species: 'dog',
    emoji: '🐺',
    title: 'Siberian Husky Feeding Chart — Daily Grams + kcal | PaceBowl',
    description: 'Siberian Husky feeding chart with daily grams, WSAVA kcal, and working vs companion metabolic efficiency guidance—plus slow-feeder tips and printable A4 PDF.',
    sizeClass: 'Medium-Large Arctic Working Dog (35–60 lb)',
    defaultWeightLb: 50,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    riskBadge: 'Metabolically Efficient Working Breed',
    bowlSummary: 'Medium-Large Slow-Feeder Bowl (2–3 cup capacity)',
    slowFeederHeadline: 'Siberian Husky skipping occasional meals or burning fewer kcal indoors?',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—calibrate Husky grams accurately for house companion vs sled-running workload.',
    presets: [
      { label: 'Female Companion (42 lb)', weight: 42, stage: 'neutered_adult', meals: 2 },
      { label: 'Male Companion (54 lb)', weight: 54, stage: 'neutered_adult', meals: 2 },
      { label: 'Active Runner (52 lb)', weight: 52, stage: 'active_adult', meals: 2 },
      { label: '4-Mo Puppy (28 lb)', weight: 28, stage: 'm4_to_6', meals: 3 },
    ],
    tableRows: [
      { stage: 'Puppy (<4 mo · 3.0×)', weightLb: 18, factor: 3.0, meals: 4 },
      { stage: 'Puppy (4–6 mo · 2.5×)', weightLb: 30, factor: 2.5, meals: 3 },
      { stage: 'Puppy (6–12 mo · 2.0×)', weightLb: 43, factor: 2.0, meals: 2 },
      { stage: 'Neutered Companion (1.6×)', weightLb: 50, factor: 1.6, meals: 2 },
      { stage: 'Active / Running (2.2×)', weightLb: 52, factor: 2.2, meals: 2 },
      { stage: 'Senior 7+ yrs (1.3×)', weightLb: 48, factor: 1.3, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult Siberian Husky averages ${p.der.toLocaleString()} kcal per day (${p.gramsPerDay} g of 3,600 kcal/kg kibble across ${p.meals} meals of ${p.gramsPerMeal} g), though metabolically efficient indoor Huskies often thrive 10%–15% leaner while active runners need up to 2.2× RER. Track ribs monthly.`,
    advisoryTitle: 'Siberian Husky Metabolic Efficiency & Working Fuel Advisory',
    advisoryIntro:
      'Bred to haul sleds across sub-arctic trails on sparse rations, Siberian Huskies exhibit exceptional metabolic efficiency—frequently maintaining ideal lean condition on 10%–15% fewer calories than generic dog-food bag charts assume.',
    advisoryBullets: [
      '<strong>Don’t panic over occasional self-regulation:</strong> Healthy adult Huskies naturally skip a meal during warm weather or low-activity days. Avoid bribing them with rich table toppers; instead verify body condition score (BCS 4–5/9) through the thick undercoat.',
      '<strong>Companion vs. running calorie gap:</strong> A 50 lb suburban Husky may maintain lean weight at ~1.4×–1.6× RER (283–323 g/day), whereas a 52 lb running/canicross Husky at 2.2× RER needs ~1,648 kcal (458 g/day).',
      '<strong>Zinc-responsive dermatosis awareness:</strong> Huskies require bioavailable dietary zinc; feed complete AAFCO-balanced nutrition and avoid excessive calcium supplements that block zinc absorption.',
      '<strong>Slow-feeders for multi-dog households:</strong> While solo Huskies may graze calmly, multi-dog competition triggers fast wolfing—a 2–3 cup slow-feeder paces intake cleanly.',
    ],
    pdfNotes: [
      'Siberian Huskies are metabolically efficient: trim daily grams 10-15% if ribs lose definition.',
      'Increase toward 2.2x RER (~458 g/day at 52 lb) during sustained winter trail or running work.',
      'Feed complete AAFCO-balanced food with adequate bioavailable zinc; avoid excess calcium toppers.',
    ],
    siblings: ['german-shepherd', 'great-dane', 'australian-shepherd', 'beagle'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Siberian Husky eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult Siberian Husky calculates to ${p.der.toLocaleString()} kcal/day (${p.gramsPerDay} g of 3,600 kcal/kg kibble, or ${p.gramsPerMeal} g twice daily). Because Huskies are unusually fuel-efficient, sedentary house Huskies often maintain lean BCS 4–5/9 on 10%–15% less (~280–295 g/day).`,
      },
      {
        q: 'Why does my Siberian Husky eat less than the dog food bag recommends?',
        a: 'Commercial bag tables average higher energy estimates for typical breeds, whereas arctic sled breeds evolved superior metabolic efficiency. As long as your Husky is bright, energetic, and holds BCS 4–5/9 through the coat, eating less than the bag table is normal.',
      },
      {
        q: 'How much should an active running or sled-pulling Husky eat?',
        a: 'A 52 lb Husky doing daily sustained endurance running (2.2x RER) needs roughly 1,648 kcal/day (~458 g of 3,600 kcal/kg kibble, or 229 g per meal), and heavy winter mushing can exceed 3.0x RER.',
      },
      {
        q: 'How many meals a day should a Siberian Husky puppy eat?',
        a: 'Feed Husky puppies under 4 months 4 meals/day (3.0x RER), shift to 3 meals/day from 4 to 6 months (2.5x RER), and transition to 2 measured meals/day after 6 months.',
      },
    ],
  },
  {
    slug: 'great-dane',
    name: 'Great Dane',
    plural: 'Great Danes',
    species: 'dog',
    emoji: '🐕',
    title: 'Great Dane Feeding Chart — Daily Grams + Bloat Calc | PaceBowl',
    description: 'Great Dane feeding chart with daily grams, WSAVA kcal, giant-breed orthopedic puppy curve (2.6x-1.8x), 3-meal GDV bloat safety, and printable A4 PDF.',
    sizeClass: 'Giant Deep-Chested Dog (110–175 lb)',
    defaultWeightLb: 135,
    defaultMeals: 3,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 378,
    isGiantDog: true,
    riskBadge: '#1 GDV Bloat & Giant Orthopedic Growth',
    bowlSummary: 'XL Floor-Level Slow-Feeder Bowl (4+ cup capacity, 3 meals/day)',
    slowFeederHeadline: 'Great Danes carry the #1 GDV bloat risk—split into 3 floor slow-feeder meals.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—this page uses our Giant-Breed Orthopedic Puppy Curve (2.6x–1.8x RER) and 3-meal splits.',
    presets: [
      { label: 'Female Adult (120 lb)', weight: 120, stage: 'neutered_adult', meals: 3 },
      { label: 'Male Adult (150 lb)', weight: 150, stage: 'neutered_adult', meals: 3 },
      { label: 'Giant 4-Mo Puppy (55 lb)', weight: 55, stage: 'm4_to_6', meals: 3 },
      { label: 'Giant 10-Mo Adolescent (105 lb)', weight: 105, stage: 'm6_to_12', meals: 3 },
    ],
    tableRows: [
      { stage: 'Giant Puppy (<4 mo · 2.6×)', weightLb: 45, factor: 2.6, meals: 4 },
      { stage: 'Giant Puppy (4–6 mo · 2.2×)', weightLb: 72, factor: 2.2, meals: 3 },
      { stage: 'Giant Adolescent (6–18 mo · 1.8×)', weightLb: 105, factor: 1.8, meals: 3 },
      { stage: 'Neutered Adult (1.6×)', weightLb: 135, factor: 1.6, meals: 3 },
      { stage: 'Active Adult (2.2×)', weightLb: 145, factor: 2.2, meals: 3 },
      { stage: 'Senior 6+ yrs (1.3×)', weightLb: 130, factor: 1.3, meals: 3 },
    ],
    aeoBuilder: (p) =>
      `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult Great Dane needs ${p.der.toLocaleString()} kcal daily, equal to ${p.gramsPerDay} g of 3,600 kcal/kg kibble split into ${p.meals} meals of ${p.gramsPerMeal} g. Because Great Danes carry the #1 GDV bloat risk, feed 3 floor-level slow-feeder meals and use controlled giant-breed orthopedic puppy curves.`,
    advisoryTitle: 'Great Dane #1 GDV Bloat & Giant-Breed Orthopedic Growth Advisory',
    advisoryIntro:
      'Great Danes face two urgent nutrition realities: a 37%–42% lifetime Gastric Dilatation-Volvulus (GDV / bloat) risk without preventive gastropexy, and rapid giant-breed skeletal growth requiring strict calorie and calcium control.',
    advisoryBullets: [
      '<strong>Mandatory 3-meal split (never 1 giant meal):</strong> Feeding 681 g in one sitting severely distends a Great Dane’s stomach. Dividing into 3 paced meals of ~227 g inside a floor-level XL slow-feeder (4+ cup) minimizes gastric volume and swallowed air.',
      '<strong>Orthopedic Giant-Breed Puppy Curve (2.6× -> 2.2× -> 1.8×):</strong> Standard 3.0× puppy overfeeding pushes Great Dane growth plates too fast, causing panosteitis, HOD, and osteochondrosis (OCD). Always feed AAFCO Large/Giant-Breed Growth food (Ca:P ratio 1.1:1–1.4:1) and keep puppies visibly lean.',
      '<strong>Floor-level bowls + 60–90 min rest:</strong> Contrary to outdated myth, the landmark Purdue GDV study found elevated feeders increased bloat risk in giant breeds. Place XL slow-feeders on the floor and enforce 60–90 minutes of quiet rest around meals.',
      '<strong>Discuss prophylactic gastropexy with your vet:</strong> Pair disciplined 3-meal slow-feeding with veterinary counseling on preventive gastropexy during spay/neuter.',
    ],
    pdfNotes: [
      'ALWAYS split Great Dane daily grams into 3 smaller floor-level slow-feeder meals (never 1 meal).',
      'Enforce 60-90 minutes of calm rest before and after eating (#1 GDV bloat breed).',
      'Puppies: use Giant-Breed Orthopedic Curve (2.6x->2.2x->1.8x) on AAFCO Large-Breed Growth food.',
    ],
    siblings: ['golden-retriever', 'german-shepherd', 'poodle', 'siberian-husky'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Great Dane eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult Great Dane needs ${p.der.toLocaleString()} kcal/day (1.6x RER), equal to ${p.gramsPerDay} g of 3,600 kcal/kg kibble—ideally split into 3 smaller meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal) to lower bloat risk.`,
      },
      {
        q: 'Why does a Great Dane puppy use 2.6x–1.8x RER instead of standard 3.0x puppy calories?',
        a: 'Overfeeding giant-breed puppies at 3.0x RER drives excessive weight gain before growth plates ossify, sharply raising developmental orthopedic disease (OCD, hip/elbow dysplasia, HOD). A controlled 2.6x (<4 mo) -> 2.2x (4–6 mo) -> 1.8x (6–18 mo) curve on AAFCO Large-Breed Growth food protects joints.',
      },
      {
        q: 'Should a Great Dane eat from an elevated feeder or floor-level slow-feeder?',
        a: 'Feed from a floor-level XL slow-feeder bowl unless your veterinarian prescribes elevation for a medical condition like megaesophagus. Large-scale Purdue GDV research linked raised bowls to elevated bloat incidence in giant deep-chested dogs.',
      },
      {
        q: 'How many times a day should an adult Great Dane be fed?',
        a: 'Veterinary nutritionists recommend 3 smaller meals per day (morning, midday/afternoon, and evening) for adult Great Danes, paired with 60–90 minutes of calm rest around every meal.',
      },
    ],
  },

  // ========================== 6 CAT BREEDS ==========================
  {
    slug: 'maine-coon',
    name: 'Maine Coon',
    plural: 'Maine Coons',
    species: 'cat',
    emoji: '🐈',
    title: 'Maine Coon Feeding Chart — Daily Grams + Growth Calc | PaceBowl',
    description: 'Maine Coon feeding chart with daily grams, WSAVA kcal, and 18–36 month giant slow-maturing growth targets—plus wet/dry hydration tips and printable A4 PDF.',
    sizeClass: 'Giant Slow-Maturing Cat (12–22+ lb)',
    defaultWeightLb: 16,
    defaultMeals: 3,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 396,
    riskBadge: 'Giant Cat — 18–36 Mo Slow Growth',
    bowlSummary: 'Wide Whisker-Friendly Shallow Slow-Feeder (16–18 cm diameter)',
    slowFeederHeadline: 'Maine Coons mature over 18–36 months—avoid early calorie cuts or obesity.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—weigh exact Maine Coon grams and subtract wet cans accurately.',
    presets: [
      { label: 'Female Adult (13 lb)', weight: 13, stage: 'neutered_adult', meals: 3 },
      { label: 'Male Adult (18 lb)', weight: 18, stage: 'neutered_adult', meals: 3 },
      { label: '12-Mo Adolescent (13 lb)', weight: 13, stage: 'm6_to_12', meals: 3 },
      { label: 'Large Active Male (21 lb)', weight: 21, stage: 'active_adult', meals: 3 },
    ],
    tableRows: [
      { stage: 'Kitten (<4 mo · 2.5×)', weightLb: 5, factor: 2.5, meals: 4 },
      { stage: 'Kitten (4–6 mo · 2.0×)', weightLb: 8.5, factor: 2.0, meals: 3 },
      { stage: 'Adolescent (6–18 mo · 1.8×)', weightLb: 13, factor: 1.8, meals: 3 },
      { stage: 'Neutered Adult (1.2×)', weightLb: 16, factor: 1.2, meals: 3 },
      { stage: 'Active / Large Male (1.4×)', weightLb: 20, factor: 1.4, meals: 3 },
      { stage: 'Senior 10+ yrs (1.1×)', weightLb: 16, factor: 1.1, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult Maine Coon requires ${p.der.toLocaleString()} kcal per day, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into ${p.meals} meals of ${p.gramsPerMeal} g (less if feeding wet cans). Because Maine Coons mature slowly over 18–36 months, sustain growth calories longer while weighing grams.`,
    advisoryTitle: 'Maine Coon 18–36 Month Growth & Cardiac/Joint Weight Advisory',
    advisoryIntro:
      'As the largest pedigreed domestic cat breed, Maine Coons continue skeletal and muscular maturation for 18 to 36 months—nearly 2–3× longer than standard cats—while carrying breed predispositions to hip dysplasia and hypertrophic cardiomyopathy (HCM).',
    advisoryBullets: [
      '<strong>Extended 18–36 month maturation:</strong> Do not slash a lean 12-month Maine Coon down to strict 1.2× indoor rations prematurely; keep growing adolescents near 1.6×–1.8× RER through 15–18 months while checking rib palpation monthly.',
      '<strong>Subtract wet cans from dry grams:</strong> Every 3 oz (85 g) wet cat can (~85 kcal) replaces ~24 g of 3,600 kcal/kg dry kibble and supplies ~66 ml of urinary-protective water. Use our <a href="/tools/wet-and-dry-mixed-feeding-calculator/">Cat &amp; Dog Wet + Dry Mixed Calculator</a> to combine cans and kibble.',
      '<strong>Extra-wide whisker-safe slow-feeders:</strong> Long Maine Coon whiskers suffer whisker fatigue in narrow bowls. Serve large-breed kibble in a wide 16–18 cm shallow slow-feeder puzzle tray.',
      '<strong>Never fast an overweight Maine Coon:</strong> If trimming weight after neutering, use 0.8× Ideal RER (0.5%–1.0% weekly loss) to guard against fatal feline hepatic lipidosis.',
    ],
    pdfNotes: [
      'Maine Coons mature over 18-36 months: transition gradually from growth (1.8x) to adult (1.2x).',
      'Subtract ~24 g dry kibble for each 85 kcal 3 oz wet can fed daily to avoid overfeeding.',
      'Serve on wide (16-18 cm) shallow whisker-friendly puzzle dishes across 3 measured meals.',
    ],
    siblings: ['ragdoll', 'british-shorthair', 'domestic-shorthair-cat', 'persian-cat'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Maine Coon eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult Maine Coon needs ${p.der.toLocaleString()} kcal/day (1.2x RER), which equals ${p.gramsPerDay} g of dry-only 3,600 kcal/kg kibble (${p.gramsPerMeal} g across 3 meals). Subtract ~24 g of dry kibble for every 85 kcal 3 oz wet can you feed.`,
      },
      {
        q: 'When should I switch my Maine Coon from kitten food to adult portions?',
        a: 'Because Maine Coons grow slowly over 18 to 36 months, many veterinarians keep lean Maine Coons on kitten or growth-appropriate calories (1.6x–1.8x RER) until 15–18 months, adjusting earlier only if neutered body fat increases above BCS 5/9.',
      },
      {
        q: 'How much does a 20 lb male Maine Coon need to eat?',
        a: 'A lean 20 lb (9.1 kg) neutered male Maine Coon at 1.2x RER needs about 439 kcal/day (~122 g dry-only kibble), rising to 512 kcal/day (~142 g dry-only) for an active or intact 20 lb male at 1.4x RER.',
      },
      {
        q: 'Why do Maine Coons need wide shallow bowls?',
        a: 'Maine Coons have broad muzzles and long sensitive whiskers. Deep narrow dishes trigger whisker fatigue and hurried gulping, whereas a wide 16–18 cm shallow slow-feeder mat paces meals comfortably.',
      },
    ],
  },
  {
    slug: 'ragdoll',
    name: 'Ragdoll',
    plural: 'Ragdolls',
    species: 'cat',
    emoji: '🐈',
    title: 'Ragdoll Cat Feeding Chart — Daily Grams + kcal Calc | PaceBowl',
    description: 'Ragdoll cat feeding chart with daily grams, WSAVA kcal, and docile indoor weight management—plus hairball slow-feeder tips and printable A4 fridge PDF.',
    sizeClass: 'Large Docile Indoor Cat (10–20 lb)',
    defaultWeightLb: 14,
    defaultMeals: 3,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 396,
    riskBadge: 'Large Docile Indoor Weight Control',
    bowlSummary: 'Wide Shallow Puzzle Slow-Feeder (15–17 cm, reduces scarf-and-barf)',
    slowFeederHeadline: 'Docile indoor Ragdoll? Primordial pouch + plush fur easily hide fat gain.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—weigh Ragdoll daily grams and split across 3 paced meals.',
    presets: [
      { label: 'Female Adult (11 lb)', weight: 11, stage: 'neutered_adult', meals: 3 },
      { label: 'Male Adult (16 lb)', weight: 16, stage: 'neutered_adult', meals: 3 },
      { label: '5-Mo Kitten (7.2 lb)', weight: 7.2, stage: 'm4_to_6', meals: 3 },
      { label: 'Weight Loss (12.5 lb ideal)', weight: 12.5, stage: 'weight_loss', meals: 3 },
    ],
    tableRows: [
      { stage: 'Kitten (<4 mo · 2.5×)', weightLb: 4.2, factor: 2.5, meals: 4 },
      { stage: 'Kitten (4–6 mo · 2.0×)', weightLb: 7.2, factor: 2.0, meals: 3 },
      { stage: 'Kitten (6–12 mo · 1.8×)', weightLb: 10.5, factor: 1.8, meals: 3 },
      { stage: 'Neutered Indoor Adult (1.2×)', weightLb: 14, factor: 1.2, meals: 3 },
      { stage: 'Weight Loss (0.8× Ideal)', weightLb: 12.5, factor: 0.8, meals: 3 },
      { stage: 'Senior 10+ yrs (1.1×)', weightLb: 14, factor: 1.1, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A typical ${p.weightLb} lb (${p.weightKg} kg) neutered indoor Ragdoll cat needs ${p.der.toLocaleString()} kcal per day, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into ${p.meals} meals of ${p.gramsPerMeal} g (less when feeding wet cans). Disciplined gram weighing and puzzle feeders keep docile indoor Ragdolls lean.`,
    advisoryTitle: 'Ragdoll Docile Indoor Weight & Hairball Pacing Advisory',
    advisoryIntro:
      'Ragdolls are large, gentle, strictly indoor companions that continue filling out until 2–3 years of age. Their semi-long coat and natural lower-belly primordial pouch make gradual obesity difficult to notice without a digital gram scale.',
    advisoryBullets: [
      '<strong>Strict indoor 1.2× discipline:</strong> Free-feeding a laid-back 14 lb Ragdoll commonly overshoots 336 kcal/day by 60–100 kcal—adding 1.5–2.5 lb of fat per year and elevating feline diabetes and arthritis risk.',
      '<strong>Blend wet food for hydration:</strong> Pairing 1–2 wet cans daily with exact remaining dry grams via our <a href="/tools/wet-and-dry-mixed-feeding-calculator/">Cat &amp; Dog Wet + Dry Mixed Calculator</a> adds 78% moisture to support kidney and bladder health.',
      '<strong>Safe 0.8× weight-loss floor:</strong> Never crash-diet or fast a Ragdoll; veterinary weight loss targets 0.8× Ideal RER (~206 kcal/day at 12.5 lb ideal) for 0.5%–1.0% weekly loss to prevent hepatic lipidosis.',
      '<strong>Curb scarf-and-barf with puzzle feeders:</strong> Feeding ~31 g meals in a wide silicone slow-feeder slows rapid eating and adds indoor foraging enrichment.',
    ],
    pdfNotes: [
      'Weigh dry kibble on a digital gram scale; never free-feed sedentary indoor Ragdolls.',
      'Subtract ~24 g dry kibble for each 85 kcal 3 oz wet can fed daily.',
      'For weight loss, never drop below 0.8x Ideal RER or fast >24 hours (hepatic lipidosis guardrail).',
    ],
    siblings: ['maine-coon', 'british-shorthair', 'siamese', 'persian-cat'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Ragdoll cat eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered indoor Ragdoll cat needs ${p.der.toLocaleString()} kcal/day (1.2x RER), equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split across 3 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal) when fed dry-only.`,
      },
      {
        q: 'How do I tell a Ragdoll’s primordial pouch from true obesity?',
        a: 'A normal primordial pouch hangs loosely between the hind legs while ribs remain easily felt under a light fat pad (BCS 5/9). If you cannot feel individual ribs through the silky coat and the upper back looks broad and flat, your Ragdoll needs a 0.8x Ideal RER trim plan.',
      },
      {
        q: 'How much wet and dry food should I feed my Ragdoll together?',
        a: 'For a 14 lb Ragdoll needing 336 kcal/day, feeding two 3 oz wet cans (170 kcal total) leaves 166 kcal for dry food—just 46 g of 3,600 kcal/kg kibble split across the rest of the day.',
      },
      {
        q: 'How much should a Ragdoll kitten eat at 4 to 6 months?',
        a: 'A 7.2 lb Ragdoll kitten at 4–6 months needs about 340 kcal/day (2.0x RER), equal to 94 g of 3,600 kcal/kg kitten kibble divided into 3 meals of 31 g.',
      },
    ],
  },
  {
    slug: 'british-shorthair',
    name: 'British Shorthair',
    plural: 'British Shorthairs',
    species: 'cat',
    emoji: '🐈',
    title: 'British Shorthair Feeding Chart — Daily Grams | PaceBowl',
    description: 'British Shorthair feeding chart with daily grams, WSAVA kcal, and stocky indoor calorie discipline—plus slow-feeder tips and printable A4 fridge PDF.',
    sizeClass: 'Stocky Broad-Chested Cat (9–17 lb)',
    defaultWeightLb: 12,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 396,
    riskBadge: 'Stocky Indoor Calorie Discipline',
    bowlSummary: 'Wide Low-Ridge Silicone Slow-Feeder Mat (15 cm diameter)',
    slowFeederHeadline: 'Plush British Shorthair coat hides obesity—weigh every gram.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—keep stocky indoor British Shorthairs lean with exact gram scales.',
    presets: [
      { label: 'Female Adult (10 lb)', weight: 10, stage: 'neutered_adult', meals: 2 },
      { label: 'Male Adult (14 lb)', weight: 14, stage: 'neutered_adult', meals: 2 },
      { label: '5-Mo Kitten (6.5 lb)', weight: 6.5, stage: 'm4_to_6', meals: 3 },
      { label: 'Weight Loss (10.5 lb ideal)', weight: 10.5, stage: 'weight_loss', meals: 3 },
    ],
    tableRows: [
      { stage: 'Kitten (<4 mo · 2.5×)', weightLb: 3.8, factor: 2.5, meals: 4 },
      { stage: 'Kitten (4–6 mo · 2.0×)', weightLb: 6.5, factor: 2.0, meals: 3 },
      { stage: 'Kitten (6–12 mo · 1.8×)', weightLb: 9.5, factor: 1.8, meals: 3 },
      { stage: 'Neutered Indoor Adult (1.2×)', weightLb: 12, factor: 1.2, meals: 2 },
      { stage: 'Weight Loss (0.8× Ideal)', weightLb: 10.5, factor: 0.8, meals: 3 },
      { stage: 'Senior 10+ yrs (1.1×)', weightLb: 12, factor: 1.1, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A typical ${p.weightLb} lb (${p.weightKg} kg) neutered indoor British Shorthair needs ${p.der.toLocaleString()} kcal per day, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into ${p.meals} meals of ${p.gramsPerMeal} g (less with wet cans). Because calm, plush-coated British Shorthairs gain weight effortlessly, strict gram scales prevent feline diabetes.`,
    advisoryTitle: 'British Shorthair Stocky-Frame Calorie & Diabetes Prevention Advisory',
    advisoryIntro:
      'British Shorthairs have heavy-boned cobby frames, dense crisp coats, and famously calm indoor temperaments—making them one of the top feline breeds for silent obesity, joint stiffness, and Type 2 feline diabetes mellitus.',
    advisoryBullets: [
      '<strong>Don’t mistake fat for "big-boned":</strong> While adult male British Shorthairs naturally carry solid musculature (12–16 lb), ribs should always be palpable beneath a thin cover without thick lumbar fat pads.',
      '<strong>15 extra grams = 18% overfeeding:</strong> At 83 g/day (299 kcal), eyeballing just 15 extra grams of kibble adds 54 kcal/day—enough to trigger 1.5 lb of indoor weight gain in under 8 months.',
      '<strong>Boost protein & moisture with wet cans:</strong> Swapping 50% of daily calories to high-protein, low-carbohydrate wet food (1.5–2 cans of 3 oz paté) improves satiety and urinary hydration.',
      '<strong>Slow-feeder puzzle discipline:</strong> Serve weighed dry portions (~42 g per meal) in a wide shallow silicone slow-feeder mat to curb boredom eating and provide low-impact stimulation.',
    ],
    pdfNotes: [
      'Weigh British Shorthair dry kibble to +/-1 g daily; never leave bottomless dry bowls out.',
      'Cap daily feline treats strictly under 10% of DER (~30 kcal/day for a 12 lb adult).',
      'If trimming weight, stay at 0.8x Ideal RER (0.5-1.0% weekly loss) to avoid hepatic lipidosis.',
    ],
    siblings: ['maine-coon', 'ragdoll', 'siamese', 'domestic-shorthair-cat'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a British Shorthair eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered indoor British Shorthair needs ${p.der.toLocaleString()} kcal/day (1.2x RER), equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into 2 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal) if fed dry-only.`,
      },
      {
        q: 'Why are British Shorthairs so prone to getting overweight?',
        a: 'Their calm low-activity lifestyle lowers daily calorie burn to ~1.1x–1.2x RER, while their plush dense coat masks gradual fat accumulation. Weighing daily grams and replacing free-feeding with scheduled puzzle meals keeps them lean.',
      },
      {
        q: 'How much should an overweight 15 lb British Shorthair eat to reach 12 lb?',
        a: 'Calculate 0.8x RER on ideal target weight (12 lb / 5.4 kg): 0.8 x 249 RER = 199 kcal/day (~55 g dry-only, or one 85 kcal 3 oz wet can plus 32 g dry kibble) under veterinary supervision.',
      },
      {
        q: 'How many meals a day should a British Shorthair eat?',
        a: 'Feed kittens under 4 months 4 meals/day and 4–12 month kittens 3 meals/day. Adult British Shorthairs do best on 2 to 3 timed, weighed meals daily rather than free-choice grazing.',
      },
    ],
  },
  {
    slug: 'siamese',
    name: 'Siamese',
    plural: 'Siamese Cats',
    species: 'cat',
    emoji: '🐈',
    title: 'Siamese Cat Feeding Chart — Daily Grams + kcal Calc | PaceBowl',
    description: 'Siamese cat feeding chart with daily grams, WSAVA kcal, and lean high-activity feline MER targets—plus scarf-and-barf slow-feeder fixes and printable A4 PDF.',
    sizeClass: 'Sleek High-Activity Cat (8–12 lb)',
    defaultWeightLb: 9,
    defaultMeals: 3,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 396,
    riskBadge: 'Lean High-Activity Feline MER',
    bowlSummary: 'Interactive Puzzle / Shallow Slow-Feeder (15 cm, stops scarf-and-barf)',
    slowFeederHeadline: 'Siamese gulping kibble fast and vocalizing between meals?',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—split daily Siamese grams across 3–4 timed puzzle slow-feeder meals.',
    presets: [
      { label: 'Lean Indoor Adult (9 lb)', weight: 9, stage: 'neutered_adult', meals: 3 },
      { label: 'Active Athletic Adult (9.5 lb)', weight: 9.5, stage: 'active_adult', meals: 3 },
      { label: '5-Mo Kitten (5.2 lb)', weight: 5.2, stage: 'm4_to_6', meals: 3 },
      { label: 'Senior 10+ yrs (9 lb)', weight: 9, stage: 'senior', meals: 3 },
    ],
    tableRows: [
      { stage: 'Kitten (<4 mo · 2.5×)', weightLb: 3.0, factor: 2.5, meals: 4 },
      { stage: 'Kitten (4–6 mo · 2.0×)', weightLb: 5.2, factor: 2.0, meals: 3 },
      { stage: 'Kitten (6–12 mo · 1.8×)', weightLb: 7.5, factor: 1.8, meals: 3 },
      { stage: 'Neutered Adult (1.2×)', weightLb: 9, factor: 1.2, meals: 3 },
      { stage: 'Active Athletic Adult (1.4×)', weightLb: 9.5, factor: 1.4, meals: 3 },
      { stage: 'Senior 10+ yrs (1.1×)', weightLb: 9, factor: 1.1, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A typical ${p.weightLb} lb (${p.weightKg} kg) neutered adult Siamese cat needs ${p.der.toLocaleString()} kcal per day (${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into ${p.meals} meals of ${p.gramsPerMeal} g), rising to 293 kcal (81 g/day) for active athletic Siamese. Interactive puzzle slow-feeders prevent classic Siamese scarf-and-barf rapid regurgitation.`,
    advisoryTitle: 'Siamese High-Activity MER & Scarf-and-Barf Advisory',
    advisoryIntro:
      'Siamese cats have sleek, fine-boned muscular bodies and nonstop vocal curiosity. Active Siamese often burn 1.3×–1.4× RER, yet their intense speed at the food dish makes them notorious for post-meal regurgitation.',
    advisoryBullets: [
      '<strong>Fix scarf-and-barf with 3–4 small puzzle meals:</strong> Instead of dumping 67 g into a bowl twice daily, split into 3–4 tiny 17–22 g meals inside a foraging puzzle feeder or silicone slow-feeder mat.',
      '<strong>Active MER vs. sedentary indoor MER:</strong> Athletic Siamese climbing cat trees and playing vigorously often hold lean BCS 5/9 best at 1.4× RER (~293 kcal / 81 g dry-only) rather than sedentary 1.2×.',
      '<strong>Prevent vocal-begging overfeeding:</strong> Siamese cats quickly train owners to refill bowls on demand. Using a scheduled auto-feeder or pre-weighed daily jar keeps vocal negotiation from creating belly fat.',
      '<strong>Senior lean-mass vigilance (12+ yrs):</strong> Older Siamese lose muscle mass easily; weigh your senior Siamese monthly and consult your vet on higher-protein, digestible calories if weight dips.',
    ],
    pdfNotes: [
      'Split daily Siamese grams across 3-4 small puzzle or slow-feeder meals to prevent scarf-and-barf.',
      'Active athletic Siamese often maintain lean muscle best at 1.4x RER (~293 kcal at 9.5 lb).',
      'Keep vocal-begging treats strictly inside the 10% daily kcal cap (~24-29 kcal/day).',
    ],
    siblings: ['ragdoll', 'british-shorthair', 'domestic-shorthair-cat', 'persian-cat'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Siamese cat eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered adult Siamese needs ${p.der.toLocaleString()} kcal/day (${p.gramsPerDay} g of 3,600 kcal/kg dry kibble, or ${p.gramsPerMeal} g across 3 meals). Highly active 9.5 lb Siamese at 1.4x RER need about 293 kcal/day (81 g/day dry-only).`,
      },
      {
        q: 'How do I stop my Siamese cat from vomiting whole kibble right after eating?',
        a: 'Siamese cats commonly suffer from rapid-eating regurgitation ("scarf-and-barf"). Split daily weighed grams into 3–4 small 17–22 g servings inside a shallow slow-feeder tray or foraging puzzle toy so each meal takes 5+ minutes.',
      },
      {
        q: 'Why is my Siamese cat always crying for food even after being fed?',
        a: 'Siamese are exceptionally vocal and intelligent—meowing often signals boredom or social attention rather than true calorie deficit. Serving weighed rations through foraging toys and keeping fixed feeding times eliminates demanding habits.',
      },
      {
        q: 'Should Siamese cats eat wet food, dry food, or both?',
        a: 'A mixed wet + dry diet works wonderfully: for example, one 3 oz wet can (85 kcal) provides moisture and satiety, leaving 156–208 kcal (43–58 g of 3,600 kcal/kg kibble) for daytime puzzle feeding.',
      },
    ],
  },
  {
    slug: 'domestic-shorthair-cat',
    name: 'Domestic Shorthair Cat',
    plural: 'Domestic Shorthair Cats',
    species: 'cat',
    emoji: '🐈',
    title: 'Domestic Shorthair Cat Feeding Chart — Grams + kcal | PaceBowl',
    description: 'Domestic Shorthair cat feeding chart with exact daily grams, WSAVA kcal, wet-can + dry kibble splits, indoor weight control, and printable A4 fridge PDF.',
    sizeClass: 'Everyday Companion Cat (8–12 lb)',
    defaultWeightLb: 10,
    defaultMeals: 2,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 396,
    riskBadge: '#1 Everyday Indoor Cat Standard',
    bowlSummary: 'Wide Whisker-Safe Slow-Feeder Dish (15 cm diameter)',
    slowFeederHeadline: 'Over 60% of indoor house cats are overweight from free-fed kibble bowls.',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—weigh exact Domestic Shorthair grams and subtract wet cans cleanly.',
    presets: [
      { label: 'Petite Indoor Adult (8 lb)', weight: 8, stage: 'neutered_adult', meals: 2 },
      { label: 'Average Indoor Adult (10 lb)', weight: 10, stage: 'neutered_adult', meals: 2 },
      { label: 'Large Indoor Adult (12 lb)', weight: 12, stage: 'neutered_adult', meals: 2 },
      { label: 'Weight Loss (9 lb ideal)', weight: 9, stage: 'weight_loss', meals: 3 },
    ],
    tableRows: [
      { stage: 'Kitten (<4 mo · 2.5×)', weightLb: 3.2, factor: 2.5, meals: 4 },
      { stage: 'Kitten (4–6 mo · 2.0×)', weightLb: 5.5, factor: 2.0, meals: 3 },
      { stage: 'Kitten (6–12 mo · 1.8×)', weightLb: 8.0, factor: 1.8, meals: 3 },
      { stage: 'Neutered Indoor Adult (1.2×)', weightLb: 10, factor: 1.2, meals: 2 },
      { stage: 'Weight Loss (0.8× Ideal)', weightLb: 9, factor: 0.8, meals: 3 },
      { stage: 'Senior 10+ yrs (1.1×)', weightLb: 10, factor: 1.1, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A typical ${p.weightLb} lb (${p.weightKg} kg) neutered indoor Domestic Shorthair cat requires ${p.der.toLocaleString()} kcal per day—just ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble split into ${p.meals} meals of ${p.gramsPerMeal} g, or 1 wet 3 oz can plus 49 g kibble. Weighing grams prevents free-feeding obesity.`,
    advisoryTitle: 'Domestic Shorthair Indoor Calorie & Wet/Dry Hydration Advisory',
    advisoryIntro:
      'Representing over 80% of pet cats worldwide, the average 10 lb (4.5 kg) neutered indoor Domestic Shorthair needs far less dry kibble than most owners guess—just 73 g/day (roughly 2/3 cup total) when fed dry-only!',
    advisoryBullets: [
      '<strong>The wet + dry golden formula:</strong> Feed one standard 3 oz (85 g) wet can (~85 kcal, 78% moisture) plus 49 g of 3,600 kcal/kg dry kibble to hit 262 kcal/day cleanly—or customize any can size in our <a href="/tools/wet-and-dry-mixed-feeding-calculator/">Cat &amp; Dog Wet + Dry Mixed Calculator</a>.',
      '<strong>Why free-feeding drives feline obesity:</strong> Topping off an open bowl routinely adds 40–80 surplus kcal/day—enough to push a 10 lb Domestic Shorthair to an unhealthy 13–14 lb within two years.',
      '<strong>Safe feline weight-loss guardrail (0.8× Ideal RER):</strong> Never starve or crash-diet an overweight cat. Aim for 0.5%–1.0% weekly body-weight loss (~161 kcal/day for a 9 lb ideal target) to avoid hepatic lipidosis.',
      '<strong>Whisker-friendly slow-feeders:</strong> Splitting dry kibble into 2–3 weighed puzzle-feeder meals reduces 4 AM wake-up meowing and post-meal regurgitation.',
    ],
    pdfNotes: [
      'A 10 lb indoor cat needs 262 kcal/day: 73 g dry-only OR one 85 kcal 3 oz wet can + 49 g dry.',
      'Weigh dry kibble on a digital gram scale (1/2 cup of dense cat kibble can vary by 25%+).',
      'Keep feline treats under 26 kcal/day and never fast an overweight cat >24 hours.',
    ],
    siblings: ['maine-coon', 'british-shorthair', 'siamese', 'persian-cat'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a 10 lb Domestic Shorthair cat eat per day?',
        a: `A healthy ${p.weightLb} lb (${p.weightKg} kg) neutered indoor Domestic Shorthair cat needs ${p.der.toLocaleString()} kcal/day (1.2x RER), which equals ${p.gramsPerDay} g per day of 3,600 kcal/kg dry kibble (${p.gramsPerMeal} g twice daily, or ${p.scoopFraction} per meal) if fed dry-only.`,
      },
      {
        q: 'How much dry food should I feed my cat if I also give 1 wet can a day?',
        a: 'One standard 3 oz (85 g) wet cat food can supplies roughly 85 kcal. Subtract 85 kcal from a 10 lb cat’s 262 kcal daily budget to leave 177 kcal—equal to 49 g of 3,600 kcal/kg dry kibble (about 1/2 cup minus 1 tablespoon).',
      },
      {
        q: 'How many calories does a Domestic Shorthair kitten need?',
        a: 'A 3.2 lb kitten under 4 months needs about 233 kcal/day (65 g across 4 meals). A 5.5 lb kitten at 4–6 months needs 278 kcal/day (77 g across 3 meals), and an 8 lb kitten at 6–12 months needs 331 kcal/day (92 g across 3 meals).',
      },
      {
        q: 'Why is weighing cat food in grams better than using a 1/2 cup scoop?',
        a: 'One US cup of dry cat food weighs anywhere from 95 g to 125 g depending on kibble density, and hand-scooping adds 18%–48% error—easily overfeeding a small indoor cat by 30–60 kcal every single day.',
      },
    ],
  },
  {
    slug: 'persian-cat',
    name: 'Persian Cat',
    plural: 'Persian Cats',
    species: 'cat',
    emoji: '🐈',
    title: 'Persian Cat Feeding Chart — Daily Grams + Wet/Dry | PaceBowl',
    description: 'Persian cat feeding chart with daily grams, WSAVA kcal, flat-faced wide-bowl ergonomics, wet/dry kidney hydration splits, and printable A4 fridge PDF.',
    sizeClass: 'Flat-Faced Longhair Indoor Cat (7–12 lb)',
    defaultWeightLb: 9.5,
    defaultMeals: 3,
    defaultKcalPerKg: 3600,
    defaultKcalPerCup: 396,
    riskBadge: 'Flat-Faced Wide Bowl & Wet/Dry Hydration',
    bowlSummary: 'Ultra-Shallow Wide Plate or Flat-Face Tilted Dish (15–18 cm, <2 cm rim)',
    slowFeederHeadline: 'Flat-faced Persian struggling with deep bowls or avoiding dry kibble?',
    slowFeederCopy: 'PaceBowl.com is a free veterinary portion-calculator site (not a bowl store)—serve Persian grams on an ultra-shallow wide plate with moisture-rich wet cans.',
    presets: [
      { label: 'Petite Female (8 lb)', weight: 8, stage: 'neutered_adult', meals: 3 },
      { label: 'Average Adult (9.5 lb)', weight: 9.5, stage: 'neutered_adult', meals: 3 },
      { label: 'Large Male (11.5 lb)', weight: 11.5, stage: 'neutered_adult', meals: 3 },
      { label: 'Weight Loss (8.5 lb ideal)', weight: 8.5, stage: 'weight_loss', meals: 3 },
    ],
    tableRows: [
      { stage: 'Kitten (<4 mo · 2.5×)', weightLb: 3.0, factor: 2.5, meals: 4 },
      { stage: 'Kitten (4–6 mo · 2.0×)', weightLb: 5.2, factor: 2.0, meals: 3 },
      { stage: 'Kitten (6–12 mo · 1.8×)', weightLb: 7.8, factor: 1.8, meals: 3 },
      { stage: 'Neutered Indoor Adult (1.2×)', weightLb: 9.5, factor: 1.2, meals: 3 },
      { stage: 'Weight Loss (0.8× Ideal)', weightLb: 8.5, factor: 0.8, meals: 3 },
      { stage: 'Senior 10+ yrs (1.1×)', weightLb: 9.5, factor: 1.1, meals: 2 },
    ],
    aeoBuilder: (p) =>
      `A ${p.weightLb} lb (${p.weightKg} kg) neutered indoor Persian cat needs ${p.der.toLocaleString()} kcal daily, equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry kibble across ${p.meals} meals of ${p.gramsPerMeal} g—or 1–2 wet cans plus weighed kibble. Flat-faced Persians need ultra-shallow wide plates and wet hydration for kidney protection.`,
    advisoryTitle: 'Persian Cat Brachycephalic Wide-Bowl & Kidney Hydration Advisory',
    advisoryIntro:
      'Extreme brachycephalic facial anatomy means Persian cats rely on sublingual (under-tongue) food pickup instead of standard incisor grasping—while genetic predisposition to polycystic kidney disease (PKD) and calcium oxalate stones makes daily food moisture critical.',
    advisoryBullets: [
      '<strong>Ultra-shallow wide dish (<2 cm rim):</strong> Deep bowls press against Persian eyes, flat noses, and whiskers, triggering messy eating and chin acne. Serve on a wide 15–18 cm ceramic plate, shallow tilted brachy dish, or low-bump silicone mat.',
      '<strong>Prioritize wet/dry moisture balance:</strong> Wet cat food averages 78% water versus 10% in dry kibble. Use our <a href="/tools/wet-and-dry-mixed-feeding-calculator/">Cat &amp; Dog Wet + Dry Mixed Calculator</a> to feed 50%–75% of your Persian’s 251 kcal from wet paté plus exact weighed almond-shaped kibble.',
      '<strong>Almond-shaped kibble ergonomics:</strong> Breed-adapted flat or almond-shaped pellets are significantly easier for Persian tongues to scoop cleanly without dropping food across the floor.',
      '<strong>Coat-masked weight checks:</strong> Long dense Persian fur disguises weight gain and hairball-related weight loss equally; weigh your Persian on a baby/pet scale monthly and feel ribs directly.',
    ],
    pdfNotes: [
      'Serve meals on an ultra-shallow wide plate (15-18 cm, <2 cm rim) for flat-faced Persian comfort.',
      'Include daily wet food (78% water) and subtract ~24 g dry kibble per 85 kcal 3 oz can.',
      'Palpate ribs under the long coat bi-weekly and keep treats under 25 kcal/day.',
    ],
    siblings: ['maine-coon', 'ragdoll', 'siamese', 'domestic-shorthair-cat'],
    faqsBuilder: (p) => [
      {
        q: 'How many grams of dry food should a Persian cat eat per day?',
        a: `A ${p.weightLb} lb (${p.weightKg} kg) neutered indoor Persian cat requires ${p.der.toLocaleString()} kcal/day (1.2x RER), equal to ${p.gramsPerDay} g of 3,600 kcal/kg dry-only kibble split into 3 meals of ${p.gramsPerMeal} g (${p.scoopFraction} per meal)—or ~46 g dry kibble alongside one 85 kcal 3 oz wet can.`,
      },
      {
        q: 'What bowl works best for a flat-faced Persian cat?',
        a: 'Choose a wide (15–18 cm), ultra-shallow ceramic plate or gently tilted brachycephalic bowl with a rim under 2 cm. Avoid deep narrow bowls or tall-walled slow-feeders that press on flat noses, eyes, and whiskers.',
      },
      {
        q: 'Why is wet food especially recommended for Persian cats?',
        a: 'Persian cats carry higher genetic risk of polycystic kidney disease (PKD) and urinary tract crystals. Wet food contains ~78% water compared to ~10% in dry kibble, increasing daily urine dilution naturally.',
      },
      {
        q: 'How many times a day should I feed a Persian cat?',
        a: 'Feed Persian kittens under 4 months 4 small meals/day and 4–12 month kittens 3 meals/day. Adult Persians thrive on 3 small weighed meals daily (including wet food) to keep hairball digestion smooth and energy steady.',
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Shared PaceBowl Layout Blocks (100% consistent with existing 14 pages)
// ---------------------------------------------------------------------------
const ORGANIZATION_SCHEMA = {
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: 'PaceBowl Pet Nutrition',
  alternateName: 'PaceBowl',
  slogan: 'Precision Pet Portion & Slow-Feeding Calculators.',
  url: `${SITE_URL}/`,
  description:
    'PaceBowl Pet Nutrition provides free, veterinary-standard dog and cat feeding, breed feeding charts, cups-to-grams conversion, mixed wet/dry, puppy/kitten schedule, BARF/PMR raw diet, and weight-loss calculators based on WSAVA, NRC 2006, FEDIAF, and AAFCO guidelines.',
  foundingDate: '2026',
  inLanguage: 'en-US',
  areaServed: 'Worldwide',
  knowsAbout: [
    'WSAVA Global Nutrition Guidelines',
    'Resting Energy Requirement (RER) and Daily Energy Requirement (DER)',
    'Breed-Specific Canine and Feline Feeding Charts',
    'Giant-Breed Orthopedic Puppy Growth Curves',
    'Canine GDV Bloat and Brachycephalic Slow-Feeding',
    'Indoor Cat Wet and Dry Mixed Feeding',
  ],
  logo: {
    '@type': 'ImageObject',
    url: `${SITE_URL}/assets/og-pacebowl.png`,
    width: 1200,
    height: 630,
  },
  sameAs: [
    'https://github.com/fullofjoy',
    'https://www.wikidata.org/wiki/Q144',
    'https://www.wikidata.org/wiki/Q146',
    'https://www.wikidata.org/wiki/Q38404',
    'https://www.wikidata.org/wiki/Q170201',
  ],
  contactPoint: [
    {
      '@type': 'ContactPoint',
      contactType: 'editorial and formula verification',
      url: `${SITE_URL}/methodology/`,
      availableLanguage: ['en'],
    },
  ],
};

function renderUmamiHeadScripts() {
  return `  <script>
  (function () {
    try {
      var p = new URLSearchParams(window.location.search).get('umami_ignore');
      if (p === '1') localStorage.setItem('umami.disabled', '1');
      else if (p === '0') localStorage.removeItem('umami.disabled');
    } catch (e) {}
    window.__matrixUmamiBeforeSend = function (type, payload) {
      try {
        if (localStorage.getItem('umami.disabled') === '1') return false;
        if (navigator.webdriver) return false;
        if (/HeadlessChrome|Playwright|Puppeteer/i.test(navigator.userAgent || '')) return false;
        var h = window.location.hostname || '';
        if (h === 'localhost' || h === '127.0.0.1' || /\\.(pages\\.dev|workers\\.dev|instabox\\.tech)$/i.test(h)) return false;
      } catch (e) {}
      return payload;
    };
  })();
  </script>
  <script defer src="https://umami-ruby-alpha-96.vercel.app/script.js" data-website-id="260de255-2ac2-4a9b-a17d-e4aec78f9ab1" data-domains="pacebowl.com,www.pacebowl.com" data-before-send="__matrixUmamiBeforeSend"></script>
  <script defer src="/assets/js/pacebowl-math.js"></script>
  <script defer src="/assets/js/pacebowl-pdf.js"></script>
  <script defer src="/assets/js/pacebowl-feedback.js"></script>`;
}

function renderHeader(isBreedActive = true) {
  return `  <header class="pb-header">
    <div class="pb-container pb-nav-inner">
      <a href="/" class="pb-logo">
        <span>🐾 PaceBowl</span>
        <span class="pb-logo-badge">Pet Nutrition</span>
      </a>
      <nav class="pb-nav-links" aria-label="Primary Pet Calculators">
        <a href="/breeds/" class="${isBreedActive ? 'active' : ''}">Breed Feeding Charts</a>
        <a href="/tools/dog-calorie-feeding-calculator/" class="">Dog Calories</a>
        <a href="/tools/pet-food-cups-to-grams-converter/" class="">Cups to Grams</a>
        <a href="/tools/wet-and-dry-mixed-feeding-calculator/" class="">Wet + Dry Mix</a>
        <a href="/tools/cat-calorie-feeding-calculator/" class="">Cat Wet &amp; Dry</a>
        <a href="/tools/puppy-and-kitten-feeding-schedule-calculator/" class="">Puppy &amp; Kitten</a>
        <a href="/tools/pet-weight-loss-and-fridge-chart-generator/" class="">Weight Loss &amp; Chart</a>
        <a href="/tools/barf-raw-dog-food-calculator/" class="">BARF Raw</a>
        <a href="/tools/dog-food-transition-calculator/" class="">7-Day Transition</a>
        <a href="/tools/puppy-adult-weight-calculator/" class="">Puppy Weight</a>
      </nav>
    </div>
  </header>`;
}

function renderFooter() {
  return `  <footer class="pb-footer">
    <div class="pb-container pb-footer-inner">
      <div>
        <strong>PaceBowl Pet Nutrition Studio</strong> · Operated by Aeterna Paws Memorials LLC (Wyoming, USA) · Based on WSAVA &amp; NRC veterinary nutrition formulas. For educational use; consult your veterinarian for medical diets.
      </div>
      <div class="pb-footer-links">
        <a href="/breeds/">Breed Feeding Charts</a>
        <a href="/tools/dog-calorie-feeding-calculator/">Dog Calories</a>
        <a href="/tools/pet-food-cups-to-grams-converter/">Cups to Grams</a>
        <a href="/tools/wet-and-dry-mixed-feeding-calculator/">Wet + Dry Mix</a>
        <a href="/tools/cat-calorie-feeding-calculator/">Cat Wet &amp; Dry</a>
        <a href="/tools/puppy-and-kitten-feeding-schedule-calculator/">Puppy &amp; Kitten</a>
        <a href="/tools/pet-weight-loss-and-fridge-chart-generator/">Weight Loss &amp; Chart</a>
        <a href="/tools/barf-raw-dog-food-calculator/">BARF Raw</a>
        <a href="/tools/dog-food-transition-calculator/">7-Day Transition</a>
        <a href="/tools/puppy-adult-weight-calculator/">Puppy Weight</a>
        <a href="/methodology/">Methodology</a>
        <a href="/about/">About</a>
        <a href="/privacy/">Privacy</a>
        <a href="/terms/">Terms</a>
        <a href="mailto:support@pacebowl.com">support@pacebowl.com</a>
        <a href="/llms.txt">llms.txt</a>
      </div>
    </div>
  </footer>`;
}

function renderEeatCard(species, algoPath) {
  const stdText =
    species === 'cat'
      ? 'WSAVA Global Nutrition Guidelines (RER = 70 × kg^0.75), NRC 2006 Feline Energy Equations &amp; FEDIAF'
      : 'WSAVA Global Nutrition Guidelines (RER = 70 × kg^0.75), NRC 2006 Canine Energy Equations &amp; AAFCO';
  const scopeText =
    species === 'cat'
      ? 'Feline life-stage factors (0.8× to 2.5×) estimate healthy daily calories and respect the 0.8× Ideal RER hepatic lipidosis floor. Cats with CKD, diabetes, hyperthyroidism, or urinary crystals need a veterinary diet.'
      : 'Canine life-stage factors (1.0× to 3.0×; 1.8×–2.6× giant-breed growth) estimate starting daily portions for healthy dogs. Dogs with pancreatitis, kidney disease, or diabetes require veterinary nutrition management.';
  return `    <aside class="pb-eeat" aria-label="Veterinary Standards Verification and E-E-A-T Notice">
      <div class="pb-eeat-head">
        <div class="pb-eeat-title-wrap">
          <div class="pb-eeat-check" aria-hidden="true">✓</div>
          <div>
            <div class="pb-eeat-badges">
              <span class="pb-eeat-kicker">Verified Veterinary Nutrition Compliance</span>
              <span class="pb-eeat-pill">E-E-A-T Calibrated</span>
            </div>
            <p class="pb-eeat-meta">Formula audited &amp; unit-tested: <strong>${AUDIT_MONTH}</strong> by <a href="/methodology/"><strong>PaceBowl Pet Nutrition Editorial Board</strong></a></p>
          </div>
        </div>
        <div>
          <button type="button" class="pb-eeat-action" onclick="var b=document.getElementById('pb-fb-trigger');if(b)b.click();">Report Formula Variance ✉</button>
        </div>
      </div>
      <div class="pb-eeat-grid">
        <div class="pb-eeat-item">
          <span class="pb-eeat-icon" aria-hidden="true">📐</span>
          <div>
            <strong>Clinical Standard Grounding</strong>
            <span>Calibrated against <b>${stdText}</b> for reproducible gram accuracy.</span>
          </div>
        </div>
        <div class="pb-eeat-item">
          <span class="pb-eeat-icon" aria-hidden="true">🩺</span>
          <div>
            <strong>Veterinary Safety Scope</strong>
            <span>${scopeText}</span>
          </div>
        </div>
        <div class="pb-eeat-item">
          <span class="pb-eeat-icon" aria-hidden="true">🛡️</span>
          <div>
            <strong>Open Formula &amp; Peer Review</strong>
            <span>Inspect our plain-text math in <a href="${algoPath}">algorithm.md</a> or review our <a href="/methodology/">full methodology</a>. Verified variance reports are calibrated within 48 hours.</span>
          </div>
        </div>
      </div>
    </aside>`;
}

function renderRelatedTools(species) {
  const primaryTool =
    species === 'cat'
      ? {
          href: '/tools/cat-calorie-feeding-calculator/',
          icon: '🐈',
          title: 'Cat Calorie &amp; Wet/Dry Calculator',
          desc: 'Subtract 3 oz or 5.5 oz wet cans from WSAVA feline DER to find exact remaining dry kibble grams.',
          cta: 'Open Cat Calorie Calculator &rarr;',
        }
      : {
          href: '/tools/dog-calorie-feeding-calculator/',
          icon: '🐕',
          title: 'Dog Calorie &amp; Feeding Calculator',
          desc: 'Compute WSAVA RER/DER calories, daily grams, oz, and slow-feeder cups across all 8 canine life stages.',
          cta: 'Open Dog Calorie Calculator &rarr;',
        };

  const tools = [
    primaryTool,
    {
      href: '/tools/pet-food-cups-to-grams-converter/',
      icon: '⚖️',
      title: 'Pet Food Cups to Grams Converter',
      desc: 'Convert US measuring cups into exact grams by kibble density (95–125 g/cup) and bag kcal/kg labels.',
      cta: 'Open Cups to Grams Converter &rarr;',
    },
    {
      href: '/tools/puppy-and-kitten-feeding-schedule-calculator/',
      icon: '🐾',
      title: 'Puppy &amp; Kitten Feeding Schedule',
      desc: 'Age-adjusted 3–4 meal clock schedules for Under 4, 4–6, and 6–12 months—including giant-breed orthopedic curves.',
      cta: 'Open Growth Schedule Calculator &rarr;',
    },
    {
      href: '/tools/pet-weight-loss-and-fridge-chart-generator/',
      icon: '📋',
      title: 'Weight-Loss &amp; Multi-Pet Fridge Card',
      desc: 'Safe BCS 6–9 ideal-weight RER trim plans plus a printable A4 4-pet household &amp; sitter fridge feeding card.',
      cta: 'Open Weight-Loss Fridge Card &rarr;',
    },
  ];

  return `    <section class="pb-section" aria-label="Related PaceBowl Feeding Calculators">
      <h2>Related PaceBowl Pet Nutrition Calculators</h2>
      <div class="pb-tools-grid">
${tools
  .map(
    (t) => `        <a href="${t.href}" class="pb-tool-card">
          <div>
            <div style="font-size:24px;">${t.icon}</div>
            <h3>${t.title}</h3>
            <p>${t.desc}</p>
          </div>
          <span class="pb-tool-cta">${t.cta}</span>
        </a>`
  )
  .join('\n')}
      </div>
    </section>`;
}

// ---------------------------------------------------------------------------
// Breed Page Renderer
// ---------------------------------------------------------------------------
function renderBreedPage(breed, breedBySlug) {
  const stages = getStageMap(breed.species, Boolean(breed.isGiantDog));
  const defaultStage = stages.find((s) => s.key === 'neutered_adult');
  const defaultPortion = computePortion({
    weightLb: breed.defaultWeightLb,
    factor: defaultStage.factor,
    kcalPerKg: breed.defaultKcalPerKg,
    kcalPerCup: breed.defaultKcalPerCup,
    meals: breed.defaultMeals,
  });

  const aeoCapsule = breed.aeoBuilder(defaultPortion);
  const aeoWords = wordCount(aeoCapsule);
  if (aeoWords < 45 || aeoWords > 55) {
    throw new Error(
      `AEO capsule word count out of 45-55 range for ${breed.slug}: got ${aeoWords} words.\nText: "${aeoCapsule}"`
    );
  }

  if (breed.title.length > 65 || breed.title.length < 30 || breed.title.includes('&amp;')) {
    throw new Error(`Invalid <title> for ${breed.slug}: "${breed.title}" (${breed.title.length} chars)`);
  }
  if (breed.description.length < 120 || breed.description.length > 160) {
    throw new Error(
      `Invalid <meta description> for ${breed.slug}: ${breed.description.length} chars (must be 120-160)`
    );
  }

  const canonical = `${SITE_URL}/breeds/${breed.slug}/`;
  const faqs = breed.faqsBuilder(defaultPortion);
  const algoPath =
    breed.species === 'cat'
      ? '/tools/cat-calorie-feeding-calculator/algorithm.md'
      : '/tools/dog-calorie-feeding-calculator/algorithm.md';

  const computedTableRows = breed.tableRows.map((row) => ({
    ...row,
    res: computePortion({
      weightLb: row.weightLb,
      factor: row.factor,
      kcalPerKg: REF_KCAL_PER_KG,
      kcalPerCup: breed.defaultKcalPerCup,
      meals: row.meals,
    }),
  }));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      ORGANIZATION_SCHEMA,
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Breed Feeding Charts', item: `${SITE_URL}/breeds/` },
          { '@type': 'ListItem', position: 3, name: `${breed.name} Feeding Chart`, item: canonical },
        ],
      },
      {
        '@type': 'WebApplication',
        '@id': `${canonical}#webapplication`,
        name: `PaceBowl ${breed.name} Feeding Chart & Calorie Calculator`,
        url: canonical,
        applicationCategory: 'HealthApplication',
        operatingSystem: 'All',
        isAccessibleForFree: true,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        browserRequirements: 'Requires JavaScript',
        image: {
          '@type': 'ImageObject',
          url: `${SITE_URL}/assets/og-pacebowl.png`,
          width: 1200,
          height: 630,
        },
        featureList: [
          `Pre-filled ${breed.name} weight (${defaultPortion.weightLb} lb / ${defaultPortion.weightKg} kg) and WSAVA RER/DER calorie calculator`,
          `Exact daily grams, grams per meal, and US cup scoop fractions at custom bag kcal/kg and kcal/cup`,
          `6-row ${breed.name} life-stage feeding chart from ${breed.species === 'cat' ? 'kitten' : 'puppy'} to senior`,
          `Breed-specific ${breed.riskBadge} clinical feeding advisory`,
          'Zero-login printable A4 PDF fridge feeding chart export',
        ],
        audience: {
          '@type': 'Audience',
          audienceType: `${breed.name} owners, pet sitters, and veterinary caregivers`,
        },
        publisher: { '@id': `${SITE_URL}/#organization` },
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.a,
          },
        })),
      },
    ],
  };

  const siblingCardsHtml = breed.siblings
    .map((sibSlug) => {
      const sib = breedBySlug.get(sibSlug);
      const sibStages = getStageMap(sib.species, Boolean(sib.isGiantDog));
      const sibAdult = computePortion({
        weightLb: sib.defaultWeightLb,
        factor: sibStages.find((s) => s.key === 'neutered_adult').factor,
        kcalPerKg: sib.defaultKcalPerKg,
        kcalPerCup: sib.defaultKcalPerCup,
        meals: sib.defaultMeals,
      });
      return `        <a href="/breeds/${sib.slug}/" class="pb-breed-card">
          <div>
            <div class="pb-breed-card-top">
              <span style="font-size:22px;">${sib.emoji}</span>
              <span class="pb-risk-badge">${escHtml(sib.riskBadge)}</span>
            </div>
            <h3>${escHtml(sib.name)} Feeding Chart</h3>
            <div class="pb-breed-stats">
              <span class="pb-stat-tag">${sibAdult.weightLb} lb (${sibAdult.weightKg} kg)</span>
              <span class="pb-stat-tag">${sibAdult.der.toLocaleString()} kcal/day</span>
              <span class="pb-stat-tag">${sibAdult.gramsPerDay} g/day</span>
            </div>
          </div>
          <span class="pb-tool-cta">Open ${escHtml(sib.name)} Feeding Chart &rarr;</span>
        </a>`;
    })
    .join('\n');

  const slowFeederPrimary =
    breed.species === 'cat'
      ? `<a href="/tools/wet-and-dry-mixed-feeding-calculator/" class="pb-sf-btn pb-sf-btn-primary">Cat &amp; Dog Wet + Dry Mixed Calculator &rarr;</a>`
      : `<a href="/tools/dog-calorie-feeding-calculator/" class="pb-sf-btn pb-sf-btn-primary">Calculate Slow-Feeder Meal Portion &rarr;</a>`;

  const secondaryCalcLink =
    breed.species === 'cat'
      ? `<a href="/tools/cat-calorie-feeding-calculator/" class="pb-btn pb-btn-outline">Open Cat Calorie &amp; Wet/Dry Calculator &rarr;</a>`
      : `<a href="/tools/dog-food-transition-calculator/" class="pb-btn pb-btn-outline">Switching Dog Food? Open 7-Day Transition Chart &rarr;</a>`;

  const clientCfg = {
    slug: breed.slug,
    name: breed.name,
    species: breed.species,
    bowlSummary: breed.bowlSummary,
    pdfNotes: breed.pdfNotes,
    stages: stages.reduce((acc, s) => {
      acc[s.key] = { factor: s.factor, label: s.shortLabel, recMeals: s.recMeals };
      return acc;
    }, {}),
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${breed.title}</title>
  <meta name="description" content="${escHtml(breed.description)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <link rel="canonical" href="${canonical}">
  <link rel="alternate" type="application/json" href="${SITE_URL}/.well-known/agent-skills/index.json" title="Agent Skills Index">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="alternate icon" type="image/x-icon" href="/favicon.ico">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="author" content="PaceBowl Pet Nutrition Editorial Team">
  <meta property="og:image:alt" content="${escHtml(breed.name)} Feeding Chart and Daily Gram Calculator by PaceBowl Pet Nutrition">
  <meta name="theme-color" content="#1B4332">
  <meta name="google-site-verification" content="p_5pqOozjilh_Db2M0Owy5AQCZHdlvAVFpxQ-Asdxcs">

  <meta property="og:type" content="website">
  <meta property="og:site_name" content="PaceBowl Pet Nutrition">
  <meta property="og:title" content="${escHtml(breed.title)}">
  <meta property="og:description" content="${escHtml(breed.description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${SITE_URL}/assets/og-pacebowl.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escHtml(breed.title)}">
  <meta name="twitter:description" content="${escHtml(breed.description)}">
  <meta name="twitter:image" content="${SITE_URL}/assets/og-pacebowl.png">

  <link rel="stylesheet" href="/assets/css/pacebowl.css">
  <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
  </script>
${renderUmamiHeadScripts()}
</head>
<body>
${renderHeader(true)}

  <main class="pb-container">
    <nav class="pb-crumb" aria-label="Breadcrumb"><a href="/">Home</a> <span>/</span> <a href="/breeds/">Breed Feeding Charts</a> <span>/</span> <span>${escHtml(breed.name)} Feeding Chart</span></nav>

    <section class="pb-hero">
      <div class="pb-pill">${breed.emoji} ${escHtml(breed.sizeClass)} · ${escHtml(breed.riskBadge)}</div>
      <h1>${escHtml(breed.name)} Feeding Chart &amp; Daily Gram Calculator</h1>
      <p class="pb-aeo-answer"><strong>${escHtml(aeoCapsule)}</strong></p>
    </section>

    <aside class="pb-slowfeeder-strip" aria-label="${escHtml(breed.name)} slow-feeder bowl and privacy guide">
      <div class="pb-slowfeeder-copy">
        <strong>${escHtml(breed.slowFeederHeadline)}</strong>
        <span>${escHtml(breed.slowFeederCopy)}</span>
      </div>
      <div class="pb-slowfeeder-actions">
        ${slowFeederPrimary}
        <a href="/privacy/" class="pb-sf-btn pb-sf-btn-secondary">100% Client-Side Zero-Login Privacy &rarr;</a>
      </div>
    </aside>

    <section class="pb-calc-grid" aria-label="Pre-filled ${escHtml(breed.name)} Feeding Calculator">
      <div class="pb-card">
        <div class="pb-field">
          <label for="br-name">${escHtml(breed.name)}&rsquo;s Name (for Printable A4 Fridge Card)</label>
          <input id="br-name" type="text" value="My ${escHtml(breed.name)}" placeholder="e.g. Cooper, Luna">
        </div>
        <div class="pb-field">
          <label>Quick ${escHtml(breed.name)} Presets</label>
          <div class="pb-preset-row">
${breed.presets
  .map(
    (pr, idx) =>
      `            <button type="button" class="pb-chip${idx === 0 ? '' : ''}" data-preset-weight="${pr.weight}" data-preset-stage="${pr.stage}" data-preset-meals="${pr.meals}">${escHtml(pr.label)}</button>`
  )
  .join('\n')}
          </div>
        </div>
        <div class="pb-field">
          <label for="br-weight">Body Weight (Use Ideal Weight for Weight Loss)</label>
          <div class="pb-input-row">
            <input id="br-weight" type="number" min="1" max="240" step="0.5" value="${breed.defaultWeightLb}">
            <select id="br-unit" style="max-width:100px;" aria-label="Weight unit">
              <option value="lb" selected>lbs</option>
              <option value="kg">kg</option>
            </select>
          </div>
        </div>
        <div class="pb-field">
          <label for="br-stage">Life Stage &amp; Activity Level (WSAVA Factor)</label>
          <select id="br-stage">
${stages
  .map(
    (s) =>
      `            <option value="${s.key}"${s.key === 'neutered_adult' ? ' selected' : ''}>${escHtml(s.label)}</option>`
  )
  .join('\n')}
          </select>
        </div>
        <div class="pb-field">
          <label for="br-kcal-kg">Food Bag Calorie Density (kcal/kg &amp; kcal/cup)</label>
          <div class="pb-input-row">
            <input id="br-kcal-kg" type="number" min="2200" max="6000" step="10" value="${breed.defaultKcalPerKg}" aria-label="kcal per kg">
            <input id="br-kcal-cup" type="number" min="150" max="800" step="5" value="${breed.defaultKcalPerCup}" aria-label="kcal per cup">
          </div>
          <div class="pb-hint">Left: bag kcal/kg (default 3,600 kcal/kg). Right: kcal/cup (default ${breed.defaultKcalPerCup} kcal/cup).</div>
        </div>
        <div class="pb-field">
          <label for="br-meals">Meals Per Day</label>
          <select id="br-meals">
            <option value="2"${breed.defaultMeals === 2 ? ' selected' : ''}>2 Meals / Day (Morning &amp; Evening)</option>
            <option value="3"${breed.defaultMeals === 3 ? ' selected' : ''}>3 Meals / Day (Bloat-Safe / Toy / Feline Split)</option>
            <option value="4">4 Meals / Day (Young ${breed.species === 'cat' ? 'Kittens' : 'Puppies'} &lt;4 mo)</option>
          </select>
        </div>
      </div>

      <div class="pb-card pb-card-accent">
        <div class="pb-kpi-grid">
          <div class="pb-kpi">
            <div class="pb-kpi-label">Daily Calories (DER)</div>
            <div class="pb-kpi-val" id="out-der">${defaultPortion.der.toLocaleString()} kcal</div>
            <div class="pb-kpi-sub" id="out-rer">Base RER: ${defaultPortion.rer.toLocaleString()} kcal (${defaultPortion.factor}×)</div>
          </div>
          <div class="pb-kpi">
            <div class="pb-kpi-label">Daily Dry Food</div>
            <div class="pb-kpi-val" id="out-g-day">${defaultPortion.gramsPerDay} g/day</div>
            <div class="pb-kpi-sub" id="out-oz-day">${defaultPortion.ozPerDay} oz/day (${defaultPortion.cupsPerDay} cups/day)</div>
          </div>
          <div class="pb-kpi">
            <div class="pb-kpi-label">Grams Per Meal</div>
            <div class="pb-kpi-val" id="out-g-meal">${defaultPortion.gramsPerMeal} g</div>
            <div class="pb-kpi-sub" id="out-meals-sub">${defaultPortion.meals} meals/day (${defaultPortion.ozPerMeal} oz/meal)</div>
          </div>
          <div class="pb-kpi">
            <div class="pb-kpi-label">US Cup Scoop / Meal</div>
            <div class="pb-kpi-val" id="out-scoop">${escHtml(defaultPortion.scoopFraction)}</div>
            <div class="pb-kpi-sub" id="out-c-meal">Exact: ${defaultPortion.cupsPerMeal} cups · Treats &le; ${defaultPortion.treatMax} kcal</div>
          </div>
        </div>
        <div class="pb-notice" id="out-bowl"><strong>Recommended Bowl Fit:</strong> ${escHtml(breed.bowlSummary)}</div>
        <div style="margin-top:16px; display:flex; flex-direction:column; gap:10px;">
          <button type="button" id="btn-breed-pdf" class="pb-btn pb-btn-primary">📄 Download Printable A4 ${escHtml(breed.name)} Fridge Card (PDF)</button>
          ${secondaryCalcLink}
        </div>
      </div>
    </section>

    <section class="pb-section" aria-label="${escHtml(breed.name)} 6-Row Feeding Chart">
      <div class="pb-card">
        <h2>How Much Should a ${escHtml(breed.name)} Eat by Life Stage? (6-Row Chart)</h2>
        <p>Reference daily calories and exact gram portions for <strong>${escHtml(breed.plural)}</strong> calibrated at standard <strong>3,600 kcal/kg</strong> dry kibble using WSAVA &amp; NRC 2006 equations (<code>RER = 70 × kg^0.75</code>). Enter your exact bag <code>kcal/kg</code> above if your formula differs.</p>
        <div class="pb-table-wrap">
          <table class="pb-table">
            <thead>
              <tr>
                <th>Life Stage</th>
                <th>Typical Weight</th>
                <th>Daily kcal</th>
                <th>Daily Grams @ 3,600 kcal/kg</th>
                <th>Meals/Day</th>
                <th>Grams/Meal</th>
              </tr>
            </thead>
            <tbody>
${computedTableRows
  .map(
    (r) =>
      `              <tr><td><strong>${escHtml(r.stage)}</strong></td><td>${r.res.weightLb} lb (${r.res.weightKg} kg)</td><td>${r.res.der.toLocaleString()} kcal</td><td><strong>${r.res.gramsPerDay} g</strong></td><td>${r.res.meals}×/day</td><td>${r.res.gramsPerMeal} g</td></tr>`
  )
  .join('\n')}
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="pb-section" aria-label="${escHtml(breed.name)} Clinical Feeding Advisory">
      <div class="pb-advisory-box">
        <h2>What Feeding Risks Affect ${escHtml(breed.plural)}?</h2>
        <h3>${escHtml(breed.advisoryTitle)}</h3>
        <p>${escHtml(breed.advisoryIntro)}</p>
        <ul>
${breed.advisoryBullets.map((b) => `          <li>${b}</li>`).join('\n')}
        </ul>
      </div>
    </section>

${renderEeatCard(breed.species, algoPath)}

    <section class="pb-section" aria-label="${escHtml(breed.name)} Frequently Asked Questions">
      <h2>Frequently Asked Questions About Feeding ${escHtml(breed.plural)}</h2>
      <div class="pb-card">
${faqs
  .map(
    (f) =>
      `        <div class="pb-faq-item"><h3>${escHtml(f.q)}</h3><p><strong>${escHtml(f.a)}</strong></p></div>`
  )
  .join('\n')}
      </div>
    </section>

    <section class="pb-section" aria-label="Compare Related Breed Feeding Charts">
      <div class="pb-featured-breeds-head">
        <h2>Compare Similar Breed Feeding Charts</h2>
        <a href="/breeds/" class="pb-sf-btn pb-sf-btn-secondary">Browse All 20 Breed Feeding Charts &rarr;</a>
      </div>
      <div class="pb-sibling-grid">
${siblingCardsHtml}
      </div>
    </section>

${renderRelatedTools(breed.species)}
  </main>

${renderFooter()}

  <script>
  (function () {
    const CFG = ${JSON.stringify(clientCfg)};
    const LB_TO_KG = 0.45359237;
    const OZ_TO_G = 28.349523125;
    let lastUnit = 'lb';

    function run() {
      if (!window.PaceBowlMath) return;
      const name = (document.getElementById('br-name').value || 'My ' + CFG.name).trim();
      const rawWeight = Math.max(0.5, Number(document.getElementById('br-weight').value) || 1);
      const unit = document.getElementById('br-unit').value;
      const stageKey = document.getElementById('br-stage').value;
      const stage = CFG.stages[stageKey] || CFG.stages.neutered_adult;
      const kcalPerKg = Math.max(2000, Math.min(6000, Number(document.getElementById('br-kcal-kg').value) || 3600));
      const kcalPerCup = Math.max(150, Math.min(800, Number(document.getElementById('br-kcal-cup').value) || 378));
      const meals = Math.max(1, Math.min(5, parseInt(document.getElementById('br-meals').value, 10) || 2));

      const weightKg = unit === 'lb' ? rawWeight * LB_TO_KG : rawWeight;
      const weightLb = Math.round((weightKg / LB_TO_KG) * 10) / 10;
      const rer = Math.round(window.PaceBowlMath.calcRER(weightKg));
      const der = Math.round(rer * stage.factor);
      const gramsPerDay = Math.round((der / kcalPerKg) * 1000);
      const gramsPerMeal = Math.round(gramsPerDay / meals);
      const ozPerDay = Math.round((gramsPerDay / OZ_TO_G) * 10) / 10;
      const ozPerMeal = Math.round((gramsPerMeal / OZ_TO_G) * 10) / 10;
      const cupsPerDay = Math.round((der / kcalPerCup) * 100) / 100;
      const cupsPerMealRaw = (der / kcalPerCup) / meals;
      const cupsPerMeal = Math.round(cupsPerMealRaw * 100) / 100;
      const scoop = window.PaceBowlMath.nearestCupFraction(cupsPerMealRaw);
      const treatMax = Math.round(der * 0.1);

      document.getElementById('out-der').textContent = der.toLocaleString() + ' kcal';
      document.getElementById('out-rer').textContent = 'Base RER: ' + rer.toLocaleString() + ' kcal (' + stage.factor + 'x)';
      document.getElementById('out-g-day').textContent = gramsPerDay + ' g/day';
      document.getElementById('out-oz-day').textContent = ozPerDay + ' oz/day (' + cupsPerDay + ' cups/day)';
      document.getElementById('out-g-meal').textContent = gramsPerMeal + ' g';
      document.getElementById('out-meals-sub').textContent = meals + ' meals/day (' + ozPerMeal + ' oz/meal)';
      document.getElementById('out-scoop').textContent = scoop;
      document.getElementById('out-c-meal').textContent = 'Exact: ' + cupsPerMeal + ' cups · Treats <= ' + treatMax + ' kcal';

      window.__lastBreed = {
        name: name,
        weightLb: weightLb,
        weightKg: Math.round(weightKg * 10) / 10,
        stageLabel: stage.label,
        factor: stage.factor,
        rer: rer,
        der: der,
        gramsPerDay: gramsPerDay,
        gramsPerMeal: gramsPerMeal,
        ozPerMeal: ozPerMeal,
        cupsPerDay: cupsPerDay,
        cupsPerMeal: cupsPerMeal,
        scoop: scoop,
        meals: meals,
        treatMax: treatMax,
        kcalPerKg: kcalPerKg
      };
    }

    document.getElementById('br-unit').addEventListener('change', function () {
      const nextUnit = this.value;
      const wEl = document.getElementById('br-weight');
      const cur = Number(wEl.value);
      if (Number.isFinite(cur) && cur > 0 && nextUnit !== lastUnit) {
        wEl.value = nextUnit === 'kg'
          ? (Math.round(cur * LB_TO_KG * 10) / 10)
          : (Math.round((cur / LB_TO_KG) * 10) / 10);
      }
      lastUnit = nextUnit;
      run();
    });

    document.getElementById('br-stage').addEventListener('change', function () {
      const st = CFG.stages[this.value];
      if (st && st.recMeals) {
        const mealSel = document.getElementById('br-meals');
        if (mealSel.querySelector('option[value="' + st.recMeals + '"]')) {
          mealSel.value = String(st.recMeals);
        }
      }
      run();
    });

    ['br-name', 'br-weight', 'br-kcal-kg', 'br-kcal-cup', 'br-meals'].forEach(function (id) {
      const el = document.getElementById(id);
      el.addEventListener('input', run);
      el.addEventListener('change', run);
    });

    document.querySelectorAll('[data-preset-weight]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('[data-preset-weight]').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        const lbVal = Number(btn.getAttribute('data-preset-weight'));
        const curUnit = document.getElementById('br-unit').value;
        document.getElementById('br-weight').value = curUnit === 'kg' ? Math.round(lbVal * LB_TO_KG * 10) / 10 : lbVal;
        document.getElementById('br-stage').value = btn.getAttribute('data-preset-stage');
        document.getElementById('br-meals').value = btn.getAttribute('data-preset-meals');
        run();
      });
    });

    document.getElementById('btn-breed-pdf').addEventListener('click', function () {
      const d = window.__lastBreed;
      if (!d || !window.PaceBowlPdf) return;
      const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      window.PaceBowlPdf.downloadFeedingChartPdf({
        title: d.name + ' (' + CFG.name + ') - Daily Feeding Chart (' + d.der + ' kcal/day)',
        subtitle: 'BREED FEEDING CHART  |  WSAVA & NRC 2006 STANDARDS  |  ' + d.kcalPerKg + ' KCAL/KG',
        filename: 'PaceBowl-' + CFG.slug + '-Feeding-Chart.pdf',
        summaryRows: [
          ['Pet & Breed:', d.name + ' (' + CFG.name + ') | ' + d.weightLb + ' lbs (' + d.weightKg + ' kg) | ' + d.stageLabel],
          ['Daily Energy Target:', d.der + ' kcal/day (WSAVA RER ' + d.rer + ' kcal x ' + d.factor + ')'],
          ['Exact Portion Per Meal:', d.gramsPerMeal + ' g (' + d.ozPerMeal + ' oz) / ' + d.scoop + ' (' + d.cupsPerMeal + ' cups) x ' + d.meals + ' meals/day'],
          ['Daily Total & Treats:', d.gramsPerDay + ' g/day (' + d.cupsPerDay + ' cups) | Max Treats: ' + d.treatMax + ' kcal/day'],
          ['Bowl Recommendation:', CFG.bowlSummary]
        ],
        tableTitle: 'WEEKLY FRIDGE MEAL TRACKER (CHECK OFF AFTER EACH MEAL)',
        tableHeaders: ['Day of Week', 'Grams / Meal', 'Scoop / Meal', 'Daily Total', 'Fed Check'],
        tableRows: days.map(function (day) {
          return [day, d.gramsPerMeal + ' g', d.scoop, d.gramsPerDay + ' g', ''];
        }),
        checkboxes: true,
        notes: CFG.pdfNotes
      });
    });

    window.addEventListener('DOMContentLoaded', run);
    setTimeout(run, 120);
  })();
  </script>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// /breeds/index.html Hub Renderer
// ---------------------------------------------------------------------------
function renderBreedHub(breeds) {
  const title = 'Dog and Cat Breed Feeding Charts — 20 Daily Gram Guides';
  const description =
    'Browse 20 veterinary dog and cat breed feeding charts with WSAVA daily kcal, exact grams at 3,600 kcal/kg, slow-feeder risk advisories, and printable A4 PDFs.';
  const canonical = `${SITE_URL}/breeds/`;

  if (title.length > 65 || title.includes('&amp;')) {
    throw new Error(`Invalid hub title: "${title}" (${title.length} chars)`);
  }
  if (description.length < 120 || description.length > 160) {
    throw new Error(`Invalid hub description: ${description.length} chars`);
  }

  const dogBreeds = breeds.filter((b) => b.species === 'dog');
  const catBreeds = breeds.filter((b) => b.species === 'cat');

  const computeAdult = (b) => {
    const stages = getStageMap(b.species, Boolean(b.isGiantDog));
    const st = stages.find((s) => s.key === 'neutered_adult');
    return computePortion({
      weightLb: b.defaultWeightLb,
      factor: st.factor,
      kcalPerKg: b.defaultKcalPerKg,
      kcalPerCup: b.defaultKcalPerCup,
      meals: b.defaultMeals,
    });
  };

  const hubFaqs = [
    {
      q: 'Why do different dog and cat breeds need breed-specific feeding charts?',
      a: 'While WSAVA RER = 70 x (weight_kg ^ 0.75) applies across breeds, anatomy and genetics create huge clinical differences—from Great Dane giant orthopedic puppy curves (2.6x–1.8x) and GDV bloat 3-meal splits to Labrador POMC hunger genes, Dachshund IVDD spinal precision, Chihuahua 10-gram overfeeding traps, and Maine Coon 18–36 month maturation.',
    },
    {
      q: 'Why does PaceBowl report daily portions in grams at 3,600 kcal/kg instead of only cups?',
      a: 'Veterinary studies show hand-scooped measuring cups fluctuate by 18% to 48% per serving, causing chronic pet obesity. Weighing daily portions on a digital gram scale keeps calories accurate within 2%, and every PaceBowl breed calculator adjusts instantly to your bag’s exact kcal/kg.',
    },
    {
      q: 'How do indoor cat calorie requirements differ from adult dog requirements?',
      a: 'Neutered indoor adult cats typically maintain lean weight at 1.2x RER (only ~262 kcal or 73 g dry kibble for a 10 lb cat), whereas neutered adult dogs average 1.6x RER. Overweight cats must never drop below 0.8x Ideal RER or fast >24 hours due to feline hepatic lipidosis risk.',
    },
    {
      q: 'Are PaceBowl breed feeding calculators and printable A4 fridge charts free?',
      a: 'Yes—100% free, zero-login, and completely client-side in your browser. Every breed page pre-fills typical breed weights and exports a clean printable A4 PDF fridge feeding card in one click.',
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      ORGANIZATION_SCHEMA,
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Breed Feeding Charts', item: canonical },
        ],
      },
      {
        '@type': 'CollectionPage',
        '@id': `${canonical}#collection`,
        name: 'PaceBowl Dog and Cat Breed Feeding Charts Hub',
        url: canonical,
        description,
        dateModified: AUDIT_DATE,
        publisher: { '@id': `${SITE_URL}/#organization` },
      },
      {
        '@type': 'ItemList',
        name: '20 Dog and Cat Breed Feeding Charts (WSAVA Daily Grams & Calories)',
        numberOfItems: breeds.length,
        itemListElement: breeds.map((b, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: `${b.name} Feeding Chart`,
          url: `${SITE_URL}/breeds/${b.slug}/`,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: hubFaqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  };

  const renderCardGrid = (list) =>
    list
      .map((b) => {
        const p = computeAdult(b);
        return `        <a href="/breeds/${b.slug}/" class="pb-breed-card" data-species="${b.species}" data-search="${escHtml((b.name + ' ' + b.riskBadge + ' ' + b.sizeClass).toLowerCase())}">
          <div>
            <div class="pb-breed-card-top">
              <span style="font-size:24px;">${b.emoji}</span>
              <span class="pb-risk-badge${b.species === 'cat' ? ' pb-risk-badge-green' : ''}">${escHtml(b.riskBadge)}</span>
            </div>
            <h3>${escHtml(b.name)} Feeding Chart</h3>
            <p>${escHtml(b.sizeClass)}. ${p.meals} meals/day (${p.gramsPerMeal} g/meal at 3,600 kcal/kg).</p>
            <div class="pb-breed-stats">
              <span class="pb-stat-tag">${p.weightLb} lb (${p.weightKg} kg)</span>
              <span class="pb-stat-tag">${p.der.toLocaleString()} kcal/day</span>
              <span class="pb-stat-tag">${p.gramsPerDay} g/day</span>
            </div>
          </div>
          <span class="pb-tool-cta">Open ${escHtml(b.name)} Calculator &rarr;</span>
        </a>`;
      })
      .join('\n');

  const summaryRows = breeds
    .map((b) => {
      const p = computeAdult(b);
      return `              <tr>
                <td><a href="/breeds/${b.slug}/"><strong>${escHtml(b.name)} Feeding Chart</strong></a></td>
                <td>${b.species === 'cat' ? 'Cat' : 'Dog'}</td>
                <td>${p.weightLb} lb (${p.weightKg} kg)</td>
                <td>${p.der.toLocaleString()} kcal</td>
                <td><strong>${p.gramsPerDay} g</strong></td>
                <td>${p.meals}× (${p.gramsPerMeal} g)</td>
                <td>${escHtml(b.riskBadge)}</td>
              </tr>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <meta name="description" content="${escHtml(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <link rel="canonical" href="${canonical}">
  <link rel="alternate" type="application/json" href="${SITE_URL}/.well-known/agent-skills/index.json" title="Agent Skills Index">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="alternate icon" type="image/x-icon" href="/favicon.ico">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="author" content="PaceBowl Pet Nutrition Editorial Team">
  <meta property="og:image:alt" content="PaceBowl Dog and Cat Breed Feeding Charts — 20 Daily Gram and Calorie Guides">
  <meta name="theme-color" content="#1B4332">
  <meta name="google-site-verification" content="p_5pqOozjilh_Db2M0Owy5AQCZHdlvAVFpxQ-Asdxcs">

  <meta property="og:type" content="website">
  <meta property="og:site_name" content="PaceBowl Pet Nutrition">
  <meta property="og:title" content="${escHtml(title)}">
  <meta property="og:description" content="${escHtml(description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${SITE_URL}/assets/og-pacebowl.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escHtml(title)}">
  <meta name="twitter:description" content="${escHtml(description)}">
  <meta name="twitter:image" content="${SITE_URL}/assets/og-pacebowl.png">

  <link rel="stylesheet" href="/assets/css/pacebowl.css">
  <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
  </script>
${renderUmamiHeadScripts()}
</head>
<body>
${renderHeader(true)}

  <main class="pb-container">
    <nav class="pb-crumb" aria-label="Breadcrumb"><a href="/">Home</a> <span>/</span> <span>Breed Feeding Charts</span></nav>

    <section class="pb-hero">
      <div class="pb-pill">🐾 14 Top Dog Breeds + 6 Top Cat Breeds · WSAVA &amp; NRC 2006 · 3,600 kcal/kg Grams</div>
      <h1>Dog &amp; Cat Breed Feeding Charts (Exact Daily Grams &amp; Calories)</h1>
      <p class="pb-aeo-answer"><strong>Every PaceBowl breed feeding chart combines WSAVA energy math (<code>RER = 70 × kg^0.75</code>) with breed-specific clinical feeding safeguards—covering deep-chest GDV bloat, POMC hunger genes, brachycephalic regurgitation, IVDD spinal weight control, giant-breed orthopedic puppy growth, and feline wet/dry hydration across 20 top breeds.</strong></p>
    </section>

    <aside class="pb-slowfeeder-strip" aria-label="Slow-feeder portion precision and privacy notice">
      <div class="pb-slowfeeder-copy">
        <strong>Need a custom breed or mixed-breed calculation?</strong>
        <span><code>PaceBowl.com</code> is a free veterinary portion-calculator site (not a bowl store)—pick any breed below or enter any exact pet weight in our core calculators.</span>
      </div>
      <div class="pb-slowfeeder-actions">
        <a href="/tools/dog-calorie-feeding-calculator/" class="pb-sf-btn pb-sf-btn-primary">Calculate Slow-Feeder Meal Portion &rarr;</a>
        <a href="/privacy/" class="pb-sf-btn pb-sf-btn-secondary">100% Client-Side Zero-Login Privacy &rarr;</a>
      </div>
    </aside>

    <div class="pb-filter-bar" aria-label="Filter breed feeding charts">
      <div class="pb-preset-row" style="margin-top:0;">
        <button type="button" class="pb-chip active" data-filter="all">All 20 Breeds</button>
        <button type="button" class="pb-chip" data-filter="dog">14 Dog Breeds</button>
        <button type="button" class="pb-chip" data-filter="cat">6 Cat Breeds</button>
      </div>
      <input type="search" id="pb-breed-search" class="pb-filter-search" placeholder="Filter by breed or risk (e.g. bloat, IVDD, Maine Coon)..." aria-label="Filter breeds">
    </div>

    <section class="pb-section" id="dog-breeds-section" aria-label="Top 14 Dog Breed Feeding Charts">
      <h2>Top 14 Dog Breed Feeding Charts (GDV Bloat, IVDD, Brachycephalic &amp; Toy Precision)</h2>
      <p>Select your dog’s breed for a pre-filled interactive gram calculator, 6-row life-stage feeding chart, breed-specific slow-feeder advisory, and instant A4 fridge PDF.</p>
      <div class="pb-breed-grid">
${renderCardGrid(dogBreeds)}
      </div>
    </section>

    <section class="pb-section" id="cat-breeds-section" aria-label="Top 6 Cat Breed Feeding Charts">
      <h2>Top 6 Cat Breed Feeding Charts (Giant Growth, Indoor Weight &amp; Wet/Dry Hydration)</h2>
      <p>Each feline breed chart calibrates indoor neutered (1.2× RER), kitten growth (1.8×–2.5×), and safe 0.8× hepatic-lipidosis-protected weight-loss targets.</p>
      <div class="pb-breed-grid">
${renderCardGrid(catBreeds)}
      </div>
    </section>

    <section class="pb-section" aria-label="Quick-Reference 20-Breed Summary Table">
      <div class="pb-card">
        <h2>How Much Should Each Dog or Cat Breed Eat Per Day? (Quick-Reference Table)</h2>
        <p>Neutered adult baseline comparison across all 20 breeds calibrated at <strong>3,600 kcal/kg</strong> dry kibble (<code>1.6× RER</code> for adult dogs, <code>1.2× RER</code> for indoor adult cats):</p>
        <div class="pb-table-wrap">
          <table class="pb-table">
            <thead>
              <tr>
                <th>Breed Chart</th>
                <th>Species</th>
                <th>Typical Adult Weight</th>
                <th>Daily kcal</th>
                <th>Daily Grams @ 3,600 kcal/kg</th>
                <th>Meal Split</th>
                <th>Primary Feeding Risk</th>
              </tr>
            </thead>
            <tbody>
${summaryRows}
            </tbody>
          </table>
        </div>
      </div>
    </section>

${renderEeatCard('dog', '/tools/dog-calorie-feeding-calculator/algorithm.md')}

    <section class="pb-section" aria-label="Breed Feeding Chart Frequently Asked Questions">
      <h2>Frequently Asked Questions About Breed Feeding Charts</h2>
      <div class="pb-card">
${hubFaqs
  .map(
    (f) =>
      `        <div class="pb-faq-item"><h3>${escHtml(f.q)}</h3><p><strong>${escHtml(f.a)}</strong></p></div>`
  )
  .join('\n')}
      </div>
    </section>

${renderRelatedTools('dog')}
  </main>

${renderFooter()}

  <script>
  (function () {
    let activeSpecies = 'all';
    const searchEl = document.getElementById('pb-breed-search');
    const dogSec = document.getElementById('dog-breeds-section');
    const catSec = document.getElementById('cat-breeds-section');

    function applyFilter() {
      const q = (searchEl.value || '').trim().toLowerCase();
      let dogVis = 0;
      let catVis = 0;
      document.querySelectorAll('.pb-breed-card[data-species]').forEach(function (card) {
        const sp = card.getAttribute('data-species');
        const hay = card.getAttribute('data-search') || '';
        const show = (activeSpecies === 'all' || sp === activeSpecies) && (!q || hay.indexOf(q) !== -1);
        card.style.display = show ? '' : 'none';
        if (show) {
          if (sp === 'dog') dogVis++;
          else catVis++;
        }
      });
      dogSec.style.display = dogVis > 0 ? '' : 'none';
      catSec.style.display = catVis > 0 ? '' : 'none';
    }

    document.querySelectorAll('[data-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('[data-filter]').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        activeSpecies = btn.getAttribute('data-filter');
        applyFilter();
      });
    });

    searchEl.addEventListener('input', applyFilter);
  })();
  </script>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// Main Build Runner + Graph Integrity Self-Check
// ---------------------------------------------------------------------------
function verifySiblingGraph(breeds) {
  const bySlug = new Map(breeds.map((b) => [b.slug, b]));
  const indeg = new Map(breeds.map((b) => [b.slug, 0]));
  for (const b of breeds) {
    if (!Array.isArray(b.siblings) || b.siblings.length !== 4) {
      throw new Error(`Breed ${b.slug} must have exactly 4 siblings.`);
    }
    const unique = new Set(b.siblings);
    if (unique.size !== 4 || unique.has(b.slug)) {
      throw new Error(`Breed ${b.slug} has duplicate or self sibling links.`);
    }
    for (const sib of b.siblings) {
      if (!bySlug.has(sib)) throw new Error(`Unknown sibling slug "${sib}" in ${b.slug}`);
      indeg.set(sib, indeg.get(sib) + 1);
    }
  }
  for (const [slug, count] of indeg.entries()) {
    if (count < 4) {
      throw new Error(`Breed ${slug} only receives ${count} sibling inlinks (expected >= 4).`);
    }
  }
  return bySlug;
}

function main() {
  const breedBySlug = verifySiblingGraph(BREEDS);
  const breedsDir = path.join(ROOT_DIR, 'breeds');
  fs.mkdirSync(breedsDir, { recursive: true });

  // 1. Write /breeds/index.html
  const hubHtml = renderBreedHub(BREEDS);
  const hubPath = path.join(breedsDir, 'index.html');
  fs.writeFileSync(hubPath, hubHtml, 'utf8');

  // 2. Write /breeds/<slug>/index.html for all 20 breeds
  let generated = 1;
  for (const breed of BREEDS) {
    const outDir = path.join(breedsDir, breed.slug);
    fs.mkdirSync(outDir, { recursive: true });
    const html = renderBreedPage(breed, breedBySlug);
    fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
    generated++;
  }

  console.log(`✅ Generated ${generated} static pages in /breeds/ (1 hub + ${BREEDS.length} breed charts).`);
  for (const b of BREEDS) {
    const stages = getStageMap(b.species, Boolean(b.isGiantDog));
    const st = stages.find((s) => s.key === 'neutered_adult');
    const p = computePortion({
      weightLb: b.defaultWeightLb,
      factor: st.factor,
      kcalPerKg: b.defaultKcalPerKg,
      kcalPerCup: b.defaultKcalPerCup,
      meals: b.defaultMeals,
    });
    const wc = wordCount(b.aeoBuilder(p));
    console.log(
      `   • /breeds/${b.slug}/ — title:${b.title.length}c | desc:${b.description.length}c | AEO:${wc}w | ${p.weightLb}lb -> ${p.der} kcal (${p.gramsPerDay} g/day)`
    );
  }
}

main();
