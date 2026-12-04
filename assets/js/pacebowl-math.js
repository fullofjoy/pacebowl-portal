/**
 * PaceBowl — Veterinary-Standard Pet Feeding & Diet Portion Math Engine
 * Based on WSAVA (World Small Animal Veterinary Association) & NRC guidelines:
 *   RER (Resting Energy Requirement) = 70 * (weight_kg ^ 0.75)
 *   DER (Daily Energy Requirement)   = RER * life_stage_factor
 */
(function (root) {
  'use strict';

  const LB_TO_KG = 0.45359237;
  const OZ_TO_G = 28.349523125;

  function toKg(weight, unit) {
    const w = Number(weight);
    if (!Number.isFinite(w) || w <= 0) return 0;
    return unit === 'lb' ? w * LB_TO_KG : w;
  }

  function toLb(kg) {
    return kg / LB_TO_KG;
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  /** WSAVA Resting Energy Requirement (kcal/day) */
  function calcRER(weightKg) {
    if (!Number.isFinite(weightKg) || weightKg <= 0) return 0;
    return 70 * Math.pow(weightKg, 0.75);
  }

  /** 1. Dog Calorie & Daily Feeding Calculator */
  const DOG_FACTORS = {
    neutered_adult: { factor: 1.6, label: 'Neutered / Spayed Adult' },
    intact_adult: { factor: 1.8, label: 'Intact Adult' },
    weight_loss: { factor: 1.0, label: 'Weight Loss (Overweight)' },
    weight_gain: { factor: 1.4, label: 'Weight Gain / Underweight' },
    active_working: { factor: 2.2, label: 'Active / Working Dog' },
    puppy_young: { factor: 3.0, label: 'Puppy (Under 4 Months)' },
    puppy_older: { factor: 2.0, label: 'Puppy (4 to 12 Months)' },
    senior: { factor: 1.3, label: 'Senior / Low Activity (7+ yrs)' },
  };

  function calcDogFeeding(opts) {
    const weightKg = toKg(opts.weight, opts.unit || 'lb');
    const stage = DOG_FACTORS[opts.stage] || DOG_FACTORS.neutered_adult;
    const kcalPerCup = Math.max(150, Math.min(800, Number(opts.kcalPerCup) || 360));
    const kcalPerKg = Math.max(2000, Math.min(6000, Number(opts.kcalPerKg) || 3550));
    const meals = Math.max(1, Math.min(4, parseInt(opts.meals, 10) || 2));

    const rer = calcRER(weightKg);
    const der = rer * stage.factor;
    const cupsPerDay = der / kcalPerCup;
    const gramsPerDay = (der / kcalPerKg) * 1000;
    const ozPerDay = gramsPerDay / OZ_TO_G;

    let bowlRec = 'Small Slow-Feeder Bowl (1–1.5 cup capacity)';
    if (cupsPerDay / meals > 2.0) bowlRec = 'Large / XL Slow-Feeder Bowl (3–4 cup capacity)';
    else if (cupsPerDay / meals > 0.85) bowlRec = 'Medium Slow-Feeder Bowl (2 cup capacity)';

    return {
      weightKg: round2(weightKg),
      weightLb: round1(toLb(weightKg)),
      stageLabel: stage.label,
      factor: stage.factor,
      rer: Math.round(rer),
      der: Math.round(der),
      cupsPerDay: round2(cupsPerDay),
      cupsPerMeal: round2(cupsPerDay / meals),
      gramsPerDay: Math.round(gramsPerDay),
      gramsPerMeal: Math.round(gramsPerDay / meals),
      ozPerDay: round1(ozPerDay),
      ozPerMeal: round1(ozPerDay / meals),
      meals,
      bowlRec,
    };
  }

  /** 2. BARF / PMR Raw Dog Food Calculator */
  const RAW_MODELS = {
    barf: {
      label: 'BARF (70/10/5/5/7/2/1)',
      ratios: [
        { key: 'muscle', label: 'Muscle Meat', pct: 70 },
        { key: 'bone', label: 'Raw Meaty Bone (RMB)', pct: 10 },
        { key: 'liver', label: 'Liver (Secreting Organ)', pct: 5 },
        { key: 'organ', label: 'Other Secreting Organ (Kidney/Spleen)', pct: 5 },
        { key: 'veggies', label: 'Leafy & Low-Glycemic Veggies', pct: 7 },
        { key: 'seeds', label: 'Seeds, Nuts & Omega Oils', pct: 2 },
        { key: 'fruit', label: 'Low-Sugar Berries / Fruit', pct: 1 },
      ],
    },
    pmr: {
      label: 'PMR — Prey Model Raw (80/10/5/5)',
      ratios: [
        { key: 'muscle', label: 'Muscle Meat', pct: 80 },
        { key: 'bone', label: 'Raw Meaty Bone (RMB)', pct: 10 },
        { key: 'liver', label: 'Liver', pct: 5 },
        { key: 'organ', label: 'Other Secreting Organ', pct: 5 },
      ],
    },
  };

  function calcRawDogFood(opts) {
    const weightKg = toKg(opts.weight, opts.unit || 'lb');
    const bodyPct = Math.max(1.5, Math.min(10.0, Number(opts.bodyPct) || 2.5));
    const prepDays = Math.max(1, Math.min(60, parseInt(opts.prepDays, 10) || 14));
    const model = RAW_MODELS[opts.model] || RAW_MODELS.barf;

    const dailyGrams = weightKg * 1000 * (bodyPct / 100);
    const dailyOz = dailyGrams / OZ_TO_G;
    const batchGrams = dailyGrams * prepDays;
    const batchLbs = (batchGrams / 1000) / LB_TO_KG;

    const breakdown = model.ratios.map((r) => {
      const gDay = dailyGrams * (r.pct / 100);
      const gBatch = batchGrams * (r.pct / 100);
      return {
        key: r.key,
        label: r.label,
        pct: r.pct,
        dailyGrams: Math.round(gDay),
        dailyOz: round1(gDay / OZ_TO_G),
        batchGrams: Math.round(gBatch),
        batchLbs: round2((gBatch / 1000) / LB_TO_KG),
      };
    });

    return {
      weightKg: round2(weightKg),
      weightLb: round1(toLb(weightKg)),
      modelLabel: model.label,
      bodyPct,
      prepDays,
      dailyGrams: Math.round(dailyGrams),
      dailyOz: round1(dailyOz),
      batchKg: round2(batchGrams / 1000),
      batchLbs: round2(batchLbs),
      breakdown,
    };
  }

  /** 3. Dog Food Transition Calculator (7 / 10 / 14 Day Schedule with Calorie Matching) */
  function calcFoodTransition(opts) {
    const oldDailyGrams = Math.max(20, Number(opts.oldDailyGrams) || 240);
    const oldKcalPerCup = Math.max(150, Number(opts.oldKcalPerCup) || 360);
    const newKcalPerCup = Math.max(150, Number(opts.newKcalPerCup) || 380);
    const oldDailyCups = Number(opts.oldDailyCups) > 0 ? Number(opts.oldDailyCups) : oldDailyGrams / 105;
    const days = [7, 10, 14].includes(Number(opts.days)) ? Number(opts.days) : 7;

    // Preserve exact daily calories when switching between different calorie-density kibbles
    const targetDailyKcal = oldDailyCups * oldKcalPerCup;
    const newFullDailyCups = targetDailyKcal / newKcalPerCup;
    const newFullDailyGrams = oldDailyGrams * (oldKcalPerCup / newKcalPerCup);

    const schedules = {
      7: [25, 25, 50, 50, 75, 75, 100],
      10: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
      14: [10, 10, 25, 25, 40, 40, 50, 50, 75, 75, 90, 90, 100, 100],
    };

    const steps = schedules[days].map((newPct, idx) => {
      const oldPct = 100 - newPct;
      return {
        day: idx + 1,
        oldPct,
        newPct,
        oldGrams: Math.round(oldDailyGrams * (oldPct / 100)),
        newGrams: Math.round(newFullDailyGrams * (newPct / 100)),
        oldCups: round2(oldDailyCups * (oldPct / 100)),
        newCups: round2(newFullDailyCups * (newPct / 100)),
      };
    });

    return {
      days,
      targetDailyKcal: Math.round(targetDailyKcal),
      oldDailyGrams: Math.round(oldDailyGrams),
      newFullDailyGrams: Math.round(newFullDailyGrams),
      oldDailyCups: round2(oldDailyCups),
      newFullDailyCups: round2(newFullDailyCups),
      steps,
    };
  }

  /** 4. Cat Calorie & Mixed Wet/Dry Feeding Calculator */
  const CAT_FACTORS = {
    indoor_neutered: { factor: 1.2, label: 'Indoor Neutered / Spayed Adult' },
    intact_adult: { factor: 1.4, label: 'Intact Adult Cat' },
    weight_loss: { factor: 0.8, label: 'Weight Loss (Overweight Cat)' },
    active_outdoor: { factor: 1.6, label: 'Active / Outdoor Cat' },
    kitten: { factor: 2.5, label: 'Growing Kitten (Under 12 Months)' },
    senior: { factor: 1.1, label: 'Senior Cat (10+ Years)' },
  };

  function calcCatFeeding(opts) {
    const weightKg = toKg(opts.weight, opts.unit || 'lb');
    const stage = CAT_FACTORS[opts.stage] || CAT_FACTORS.indoor_neutered;
    const wetCansPerDay = Math.max(0, Math.min(6, Number(opts.wetCansPerDay) || 0));
    const kcalPerWetCan = Math.max(30, Math.min(300, Number(opts.kcalPerWetCan) || 85));
    const dryKcalPerCup = Math.max(200, Math.min(700, Number(opts.dryKcalPerCup) || 400));
    const dryKcalPerKg = Math.max(2500, Math.min(5500, Number(opts.dryKcalPerKg) || 3800));

    // Round RER first, then DER: downstream values (remaining kcal, dry g/cups)
    // must derive from the rounded chain so live output matches the static
    // table / worked example / FAQ (10 lb: RER 218 -> DER 262, 47 g, 0.44 cup).
    const rer = Math.round(calcRER(weightKg));
    const der = Math.round(rer * stage.factor);
    const wetKcal = wetCansPerDay * kcalPerWetCan;
    const remainingDryKcal = Math.max(0, der - wetKcal);
    const dryCupsPerDay = remainingDryKcal / dryKcalPerCup;
    const dryGramsPerDay = (remainingDryKcal / dryKcalPerKg) * 1000;
    const overfedWarning = wetKcal > der * 1.05;

    return {
      weightKg: round2(weightKg),
      weightLb: round1(toLb(weightKg)),
      stageLabel: stage.label,
      factor: stage.factor,
      rer: Math.round(rer),
      der: Math.round(der),
      wetCansPerDay,
      wetKcal: Math.round(wetKcal),
      remainingDryKcal: Math.round(remainingDryKcal),
      dryCupsPerDay: round2(dryCupsPerDay),
      dryGramsPerDay: Math.round(dryGramsPerDay),
      overfedWarning,
    };
  }

  /** 5. Puppy Adult Weight Predictor (Breed-Size Growth Curves) */
  const BREED_MATURITY_WEEKS = {
    toy: { label: 'Toy Breed (< 12 lbs)', matureWeeks: 36, peakMultiplierAt16w: 1.65 },
    small: { label: 'Small Breed (12–25 lbs)', matureWeeks: 42, peakMultiplierAt16w: 1.85 },
    medium: { label: 'Medium Breed (25–55 lbs)', matureWeeks: 52, peakMultiplierAt16w: 2.0 },
    large: { label: 'Large Breed (55–95 lbs)', matureWeeks: 68, peakMultiplierAt16w: 2.35 },
    giant: { label: 'Giant Breed (95+ lbs)', matureWeeks: 84, peakMultiplierAt16w: 2.65 },
  };

  function calcPuppyAdultWeight(opts) {
    const currentKg = toKg(opts.weight, opts.unit || 'lb');
    const ageWeeks = Math.max(6, Math.min(72, Number(opts.ageWeeks) || 16));
    const sizeInfo = BREED_MATURITY_WEEKS[opts.breedSize] || BREED_MATURITY_WEEKS.medium;

    // Smooth logistic/power growth fraction by breed maturity window
    const progressRatio = Math.min(0.98, Math.pow(ageWeeks / sizeInfo.matureWeeks, 0.72));
    const estAdultKg = currentKg / Math.max(0.15, progressRatio);
    const estAdultLb = toLb(estAdultKg);
    const lowLb = Math.max(toLb(currentKg), estAdultLb * 0.92);
    const highLb = estAdultLb * 1.08;

    const milestones = [12, 16, 24, 36, 52].map((w) => {
      const frac = Math.min(1.0, Math.pow(w / sizeInfo.matureWeeks, 0.72));
      const kg = estAdultKg * frac;
      return {
        weeks: w,
        pctAdult: Math.round(frac * 100),
        weightLb: round1(toLb(kg)),
        weightKg: round1(kg),
      };
    });

    let adultBowl = 'Medium Slow-Feeder Bowl (2 cups)';
    if (estAdultLb < 20) adultBowl = 'Small Slow-Feeder Bowl (1 cup)';
    else if (estAdultLb > 55) adultBowl = 'Large / XL Slow-Feeder Bowl (3–4 cups)';

    return {
      currentLb: round1(toLb(currentKg)),
      currentKg: round2(currentKg),
      ageWeeks,
      breedLabel: sizeInfo.label,
      pctGrown: Math.round(progressRatio * 100),
      estAdultLb: round1(estAdultLb),
      estAdultKg: round1(estAdultKg),
      rangeLb: `${round1(lowLb)} – ${round1(highLb)} lbs`,
      rangeKg: `${round1(lowLb * LB_TO_KG)} – ${round1(highLb * LB_TO_KG)} kg`,
      adultBowl,
      milestones,
    };
  }

  /** 6. Pet Food Cups <-> Grams Converter + Bag Label kcal/kg Daily Meal Calculator */
  const KIBBLE_DENSITY_PRESETS = {
    cat_standard: { label: 'Standard Dry Cat Kibble (~110g/cup)', gramsPerCup: 110, kcalPerCup: 400, kcalPerKg: 3636 },
    low_density: { label: 'Low-Density Airy Kibble (~95g/cup)', gramsPerCup: 95, kcalPerCup: 335, kcalPerKg: 3526 },
    high_protein: { label: 'High-Protein Dense Cat/Dog Kibble (~125g/cup)', gramsPerCup: 125, kcalPerCup: 475, kcalPerKg: 3800 },
    dog_standard: { label: 'Standard Adult Dog Kibble (~105g/cup)', gramsPerCup: 105, kcalPerCup: 370, kcalPerKg: 3524 },
    freeze_dried: { label: 'Freeze-Dried Raw Nuggets (~55g/cup)', gramsPerCup: 55, kcalPerCup: 245, kcalPerKg: 4455 },
    bag_custom: { label: 'Derive Exact g/cup from Bag Label (kcal/cup ÷ kcal/kg)', gramsPerCup: 0, kcalPerCup: 380, kcalPerKg: 3600 },
  };

  const UNIFIED_STAGE_FACTORS = {
    cat_indoor: { factor: 1.2, species: 'Cat', label: 'Indoor Spayed / Neutered Cat (1.2× RER)' },
    cat_weight_loss: { factor: 0.8, species: 'Cat', label: 'Overweight Cat Weight Loss (0.8× RER)' },
    cat_active: { factor: 1.4, species: 'Cat', label: 'Intact / Active Adult Cat (1.4× RER)' },
    cat_senior: { factor: 1.1, species: 'Cat', label: 'Senior Cat 10+ Years (1.1× RER)' },
    cat_kitten: { factor: 2.5, species: 'Cat', label: 'Growing Kitten (2.5× RER)' },
    dog_neutered: { factor: 1.6, species: 'Dog', label: 'Neutered / Spayed Adult Dog (1.6× RER)' },
    dog_intact: { factor: 1.8, species: 'Dog', label: 'Intact Adult Dog (1.8× RER)' },
    dog_weight_loss: { factor: 1.0, species: 'Dog', label: 'Overweight Dog Weight Loss (1.0× RER)' },
    dog_senior: { factor: 1.3, species: 'Dog', label: 'Senior Dog 7+ Years (1.3× RER)' },
    dog_active: { factor: 2.2, species: 'Dog', label: 'Active / Working Dog (2.2× RER)' },
  };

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

  function calcCupsToGrams(opts) {
    const presetKey = opts.preset && KIBBLE_DENSITY_PRESETS[opts.preset] ? opts.preset : 'cat_standard';
    const preset = KIBBLE_DENSITY_PRESETS[presetKey];
    const kcalPerKg = Math.max(2000, Math.min(6500, Number(opts.kcalPerKg) || preset.kcalPerKg));
    const bagOnlyKcalKg = Boolean(opts.bagOnlyKcalKg);
    let gramsPerCup = preset.gramsPerCup > 0 ? preset.gramsPerCup : Math.round(((Number(opts.kcalPerCup) || 380) / kcalPerKg) * 1000);
    let kcalPerCup = bagOnlyKcalKg
      ? Math.round((kcalPerKg * gramsPerCup) / 1000)
      : Math.max(120, Math.min(800, Number(opts.kcalPerCup) || preset.kcalPerCup));
    if (!bagOnlyKcalKg && presetKey === 'bag_custom') {
      gramsPerCup = Math.max(35, Math.min(200, Math.round((kcalPerCup / kcalPerKg) * 1000)));
    } else if (!bagOnlyKcalKg && opts.deriveFromBag) {
      gramsPerCup = Math.max(35, Math.min(200, Math.round((kcalPerCup / kcalPerKg) * 1000)));
    }

    const direction = opts.direction === 'g_to_cups' ? 'g_to_cups' : 'cups_to_g';
    let convCups = Math.max(0.05, Math.min(20, Number(opts.cups) || 1));
    let convGrams = Math.round(convCups * gramsPerCup);
    if (direction === 'g_to_cups') {
      convGrams = Math.max(5, Math.min(3000, Number(opts.grams) || 110));
      convCups = convGrams / gramsPerCup;
    }
    const convOz = convGrams / OZ_TO_G;
    const convKcal = Math.round((convGrams / 1000) * kcalPerKg);

    const weightKg = toKg(opts.weight || 10, opts.unit || 'lb');
    const stage = UNIFIED_STAGE_FACTORS[opts.stage] || UNIFIED_STAGE_FACTORS.cat_indoor;
    const meals = Math.max(1, Math.min(6, parseInt(opts.meals, 10) || 2));
    const rer = Math.round(calcRER(weightKg));
    const mer = Math.round(rer * stage.factor);
    const dailyGrams = Math.round((mer / kcalPerKg) * 1000);
    const dailyCups = mer / kcalPerCup;
    const gramsPerMeal = Math.round(dailyGrams / meals);
    const cupsPerMeal = dailyCups / meals;

    return {
      presetLabel: preset.label,
      gramsPerCup: Math.round(gramsPerCup),
      ozPerCup: round1(gramsPerCup / OZ_TO_G),
      kcalPerCup: Math.round(kcalPerCup),
      kcalPerKg: Math.round(kcalPerKg),
      kcalPer100g: Math.round(kcalPerKg / 10),
      convCups: round2(convCups),
      convGrams: Math.round(convGrams),
      convOz: round1(convOz),
      convKcal,
      weightKg: round2(weightKg),
      weightLb: round1(toLb(weightKg)),
      stageLabel: stage.label,
      species: stage.species,
      factor: stage.factor,
      rer,
      mer,
      meals,
      dailyGrams,
      gramsPerMeal,
      dailyCups: round2(dailyCups),
      cupsPerMeal: round2(cupsPerMeal),
      scoopLabel: nearestCupFraction(cupsPerMeal),
    };
  }

  /** 7. Cat & Dog Wet + Dry Mixed Feeding Calculator */
  const WET_CAN_PRESETS = {
    can_3oz: { label: '3 oz / 85g Cat Can (~85 kcal)', grams: 85, oz: 3.0, kcal: 85 },
    pouch_2_8oz: { label: '2.8 oz / 80g Gravy Pouch (~68 kcal)', grams: 80, oz: 2.8, kcal: 68 },
    can_5_5oz: { label: '5.5 oz / 156g Cat or Small Dog Can (~165 kcal)', grams: 156, oz: 5.5, kcal: 165 },
    tub_10oz: { label: '10 oz / 283g Wet Tub (~290 kcal)', grams: 283, oz: 10.0, kcal: 290 },
    can_13oz: { label: '13 oz / 370g Dog Loaf Can (~385 kcal)', grams: 370, oz: 13.0, kcal: 385 },
    custom: { label: 'Custom Wet Can / Pouch Label', grams: 85, oz: 3.0, kcal: 85 },
  };

  function calcMixedWetDry(opts) {
    const weightKg = toKg(opts.weight || 10, opts.unit || 'lb');
    const stage = UNIFIED_STAGE_FACTORS[opts.stage] || UNIFIED_STAGE_FACTORS.cat_indoor;
    const canPreset = WET_CAN_PRESETS[opts.canPreset] || WET_CAN_PRESETS.can_3oz;
    const canGrams = Math.max(25, Math.min(1000, Number(opts.canGrams) || canPreset.grams));
    const kcalPerCan = Math.max(20, Math.min(1200, Number(opts.kcalPerCan) || canPreset.kcal));
    const dryKcalPer100g = Math.max(250, Math.min(550, Number(opts.dryKcalPer100g) || 380));
    const dryKcalPerKg = dryKcalPer100g * 10;
    const dryKcalPerCup = Math.max(180, Math.min(750, Number(opts.dryKcalPerCup) || 400));
    const meals = Math.max(1, Math.min(6, parseInt(opts.meals, 10) || 2));

    const rer = Math.round(calcRER(weightKg));
    const mer = Math.round(rer * stage.factor);

    const mode = opts.mode === 'fixed_cans' ? 'fixed_cans' : 'pct_split';
    let wetKcal = 0;
    let wetCans = 0;
    let wetPctActual = 50;

    if (mode === 'fixed_cans') {
      wetCans = Math.max(0, Math.min(10, Number(opts.fixedCans) || 1));
      wetKcal = wetCans * kcalPerCan;
      wetPctActual = mer > 0 ? Math.min(100, Math.round((wetKcal / mer) * 100)) : 0;
    } else {
      const rawPct = Number(opts.wetPct);
      const splitWetPct = Math.max(0, Math.min(100, Number.isFinite(rawPct) ? rawPct : 50));
      wetPctActual = Math.round(splitWetPct);
      wetKcal = mer * (splitWetPct / 100);
      wetCans = kcalPerCan > 0 ? wetKcal / kcalPerCan : 0;
    }

    const overfedWarning = wetKcal > mer * 1.03;
    const dryKcal = Math.max(0, mer - wetKcal);
    const wetGramsDay = wetCans * canGrams;
    const wetOzDay = wetGramsDay / OZ_TO_G;
    const dryGramsDay = (dryKcal / dryKcalPerKg) * 1000;
    const dryOzDay = dryGramsDay / OZ_TO_G;
    const dryCupsDay = dryKcal / dryKcalPerCup;
    const moistureMl = Math.round(wetGramsDay * 0.78 + dryGramsDay * 0.10);

    return {
      weightKg: round2(weightKg),
      weightLb: round1(toLb(weightKg)),
      species: stage.species,
      stageLabel: stage.label,
      factor: stage.factor,
      rer,
      mer,
      mode,
      wetPctActual,
      dryPctActual: Math.max(0, 100 - wetPctActual),
      canGrams: Math.round(canGrams),
      canOz: round1(canGrams / OZ_TO_G),
      kcalPerCan: Math.round(kcalPerCan),
      wetCansDay: round2(wetCans),
      wetKcal: Math.round(wetKcal),
      wetGramsDay: Math.round(wetGramsDay),
      wetOzDay: round1(wetOzDay),
      wetGramsMeal: Math.round(wetGramsDay / meals),
      dryKcal: Math.round(dryKcal),
      dryGramsDay: Math.round(dryGramsDay),
      dryOzDay: round1(dryOzDay),
      dryCupsDay: round2(dryCupsDay),
      dryGramsMeal: Math.round(dryGramsDay / meals),
      dryCupsMeal: round2(dryCupsDay / meals),
      meals,
      moistureMl,
      overfedWarning,
    };
  }

  /** 8. Puppy & Kitten Age-Adjusted Feeding Schedule Calculator */
  const GROWTH_CURVES = {
    puppy_standard: {
      species: 'Puppy',
      label: 'Standard Puppy (Toy / Small / Medium / Large)',
      stages: {
        under_4m: { label: 'Under 4 Months (8–16 Weeks)', factor: 3.0, recMeals: 4, clock: '7:00 AM · 11:30 AM · 4:00 PM · 8:30 PM' },
        m4_to_6: { label: '4 to 6 Months (17–26 Weeks)', factor: 2.5, recMeals: 3, clock: '7:30 AM · 1:00 PM · 6:30 PM' },
        m6_to_12: { label: '6 to 12 Months (27–52 Weeks)', factor: 2.0, recMeals: 2, clock: '7:30 AM · 6:00 PM' },
      },
      adultFactor: 1.6,
    },
    puppy_giant: {
      species: 'Giant-Breed Puppy',
      label: 'Giant-Breed Puppy Orthopedic Safe Curve (95+ lb Adult)',
      stages: {
        under_4m: { label: 'Under 4 Months (Giant Controlled Growth)', factor: 2.6, recMeals: 4, clock: '7:00 AM · 11:30 AM · 4:00 PM · 8:30 PM' },
        m4_to_6: { label: '4 to 6 Months (Giant Skeletal Guard)', factor: 2.2, recMeals: 3, clock: '7:30 AM · 1:00 PM · 6:30 PM' },
        m6_to_12: { label: '6 to 12+ Months (Giant Adolescent)', factor: 1.8, recMeals: 3, clock: '7:30 AM · 1:00 PM · 6:30 PM' },
      },
      adultFactor: 1.6,
    },
    kitten_standard: {
      species: 'Kitten',
      label: 'Growing Kitten (Weaning to 12 Months)',
      stages: {
        under_4m: { label: 'Under 4 Months (Weaning–16 Weeks)', factor: 2.5, recMeals: 4, clock: '7:30 AM · 12:00 PM · 4:30 PM · 9:00 PM' },
        m4_to_6: { label: '4 to 6 Months (17–26 Weeks)', factor: 2.0, recMeals: 3, clock: '7:30 AM · 1:30 PM · 7:30 PM' },
        m6_to_12: { label: '6 to 12 Months (27–52 Weeks)', factor: 1.8, recMeals: 2, clock: '7:30 AM · 6:30 PM' },
      },
      adultFactor: 1.2,
    },
  };

  function calcGrowthSchedule(opts) {
    const curveKey = opts.curve && GROWTH_CURVES[opts.curve] ? opts.curve : 'puppy_standard';
    const curve = GROWTH_CURVES[curveKey];
    const ageBand = curve.stages[opts.ageBand] ? opts.ageBand : 'm4_to_6';
    const activeStage = curve.stages[ageBand];
    const weightKg = toKg(opts.weight || 15, opts.unit || 'lb');
    const kcalPerKg = Math.max(2500, Math.min(6000, Number(opts.kcalPerKg) || 3700));
    const kcalPerCup = Math.max(200, Math.min(750, Number(opts.kcalPerCup) || 385));
    const meals = opts.meals ? Math.max(2, Math.min(5, parseInt(opts.meals, 10))) : activeStage.recMeals;

    const rer = Math.round(calcRER(weightKg));
    const mer = Math.round(rer * activeStage.factor);
    const dailyGrams = Math.round((mer / kcalPerKg) * 1000);
    const dailyCups = mer / kcalPerCup;
    const gramsPerMeal = Math.round(dailyGrams / meals);
    const cupsPerMeal = dailyCups / meals;

    const stageRoadmap = Object.keys(curve.stages).map((k) => {
      const st = curve.stages[k];
      const stMer = Math.round(rer * st.factor);
      const stGrams = Math.round((stMer / kcalPerKg) * 1000);
      return {
        key: k,
        isCurrent: k === ageBand,
        stageName: st.label,
        factor: st.factor,
        mer: stMer,
        meals: st.recMeals,
        dailyGrams: stGrams,
        gramsPerMeal: Math.round(stGrams / st.recMeals),
        cupsPerMeal: round2(stMer / kcalPerCup / st.recMeals),
      };
    });

    const adultMer = Math.round(rer * curve.adultFactor);
    const adultGrams = Math.round((adultMer / kcalPerKg) * 1000);
    stageRoadmap.push({
      key: 'adult_transition',
      isCurrent: false,
      stageName: 'Adult Maintenance Transition (12+ mo)',
      factor: curve.adultFactor,
      mer: adultMer,
      meals: 2,
      dailyGrams: adultGrams,
      gramsPerMeal: Math.round(adultGrams / 2),
      cupsPerMeal: round2(adultMer / kcalPerCup / 2),
    });

    return {
      curveLabel: curve.label,
      species: curve.species,
      stageLabel: activeStage.label,
      factor: activeStage.factor,
      recMeals: activeStage.recMeals,
      meals,
      clock: activeStage.clock,
      weightKg: round2(weightKg),
      weightLb: round1(toLb(weightKg)),
      rer,
      mer,
      dailyGrams,
      gramsPerMeal,
      dailyCups: round2(dailyCups),
      cupsPerMeal: round2(cupsPerMeal),
      stageRoadmap,
    };
  }

  /** 9. Overweight / Senior Safe Weight-Loss Calorie Calculator */
  const WEIGHT_LOSS_MODES = {
    dog_loss_10: { species: 'Dog', factor: 1.0, label: 'Overweight Dog Safe Weight Loss (1.0× Ideal RER)', wkMinPct: 1.0, wkMaxPct: 2.0 },
    cat_loss_08: { species: 'Cat', factor: 0.8, label: 'Overweight Cat Safe Weight Loss (0.8× Ideal RER)', wkMinPct: 0.5, wkMaxPct: 1.0 },
    dog_senior_12: { species: 'Dog', factor: 1.2, label: 'Senior Dog Low-Impact Mobility Trim (1.2× Ideal RER)', wkMinPct: 0.5, wkMaxPct: 1.0 },
    cat_senior_11: { species: 'Cat', factor: 1.1, label: 'Senior Cat Low-Burden Precision Maintenance (1.1× Ideal RER)', wkMinPct: 0, wkMaxPct: 0.5 },
    dog_stubborn_08: { species: 'Dog', factor: 0.8, label: 'Sedentary / Vet-Supervised Dog Trim (0.8× Ideal RER)', wkMinPct: 1.0, wkMaxPct: 2.0 },
  };

  const BCS_OVERWEIGHT_RATIO = {
    5: 1.0,
    6: 1.10,
    7: 1.20,
    8: 1.30,
    9: 1.40,
  };

  function calcWeightLossPlan(opts) {
    const mode = WEIGHT_LOSS_MODES[opts.mode] || WEIGHT_LOSS_MODES.dog_loss_10;
    const unit = opts.unit === 'kg' ? 'kg' : 'lb';
    const currentKg = toKg(opts.currentWeight || 60, unit);
    const bcs = [5, 6, 7, 8, 9].includes(Number(opts.bcs)) ? Number(opts.bcs) : 7;
    const customIdeal = Number(opts.customIdealWeight) > 0 ? toKg(opts.customIdealWeight, unit) : 0;
    const idealKg = customIdeal > 0 ? Math.min(currentKg, customIdeal) : currentKg / BCS_OVERWEIGHT_RATIO[bcs];

    const kcalPerKg = Math.max(2200, Math.min(5500, Number(opts.kcalPerKg) || 3400));
    const kcalPerCup = Math.max(180, Math.min(700, Number(opts.kcalPerCup) || 350));
    const meals = Math.max(2, Math.min(5, parseInt(opts.meals, 10) || 2));

    const idealRer = Math.round(calcRER(idealKg));
    const targetKcal = Math.round(idealRer * mode.factor);
    const dailyGrams = Math.round((targetKcal / kcalPerKg) * 1000);
    const dailyCups = targetKcal / kcalPerCup;
    const excessKg = Math.max(0, currentKg - idealKg);

    const minLossKgWk = currentKg * (mode.wkMinPct / 100);
    const maxLossKgWk = currentKg * (mode.wkMaxPct / 100);
    const estWeeksLow = maxLossKgWk > 0 && excessKg > 0.05 ? Math.max(1, Math.round(excessKg / maxLossKgWk)) : 0;
    const estWeeksHigh = minLossKgWk > 0 && excessKg > 0.05 ? Math.max(estWeeksLow, Math.round(excessKg / minLossKgWk)) : 0;

    return {
      species: mode.species,
      modeLabel: mode.label,
      factor: mode.factor,
      bcs,
      currentKg: round2(currentKg),
      currentLb: round1(toLb(currentKg)),
      idealKg: round2(idealKg),
      idealLb: round1(toLb(idealKg)),
      excessKg: round2(excessKg),
      excessLb: round1(toLb(excessKg)),
      idealRer,
      targetKcal,
      treatCapKcal: Math.round(targetKcal * 0.10),
      meals,
      dailyGrams,
      gramsPerMeal: Math.round(dailyGrams / meals),
      dailyCups: round2(dailyCups),
      cupsPerMeal: round2(dailyCups / meals),
      wkMinPct: mode.wkMinPct,
      wkMaxPct: mode.wkMaxPct,
      wkMinLb: round2(toLb(minLossKgWk)),
      wkMaxLb: round2(toLb(maxLossKgWk)),
      wkMinGrams: Math.round(minLossKgWk * 1000),
      wkMaxGrams: Math.round(maxLossKgWk * 1000),
      estWeeksLow,
      estWeeksHigh,
    };
  }

  const api = {
    calcRER,
    calcDogFeeding,
    calcRawDogFood,
    calcFoodTransition,
    calcCatFeeding,
    calcPuppyAdultWeight,
    calcCupsToGrams,
    calcMixedWetDry,
    calcGrowthSchedule,
    calcWeightLossPlan,
    nearestCupFraction,
    DOG_FACTORS,
    RAW_MODELS,
    CAT_FACTORS,
    BREED_MATURITY_WEEKS,
    KIBBLE_DENSITY_PRESETS,
    UNIFIED_STAGE_FACTORS,
    WET_CAN_PRESETS,
    GROWTH_CURVES,
    WEIGHT_LOSS_MODES,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.PaceBowlMath = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
