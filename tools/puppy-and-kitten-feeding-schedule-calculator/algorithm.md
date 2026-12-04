# Puppy & Kitten Age-Adjusted Feeding Schedule Calculator — Algorithm

Plain-text mathematical specification for `https://pacebowl.com/tools/puppy-and-kitten-feeding-schedule-calculator/`.

## Clinical Standards
Calibrated against **NRC (2006) Growth Energy Equations**, **FEDIAF Growth Multipliers**, and **WSAVA Pediatric Feeding Guidelines** (including controlled orthopedic energy curves for giant-breed puppies >95 lb adult weight).

## Core Equations
```
weight_kg         = weight_lb * 0.45359237
RER               = round(70 * (weight_kg ^ 0.75))
MER               = round(RER * growth_stage_factor)
daily_grams       = round((MER / kcal_per_kg) * 1000)
daily_cups        = MER / kcal_per_cup
grams_per_meal    = round(daily_grams / meals_per_day)
cups_per_meal     = daily_cups / meals_per_day
```

## Age-Adjusted Growth Multipliers & Meal Frequency
- **Standard Puppy**:
  - Under 4 months: `3.0x RER` across `4 meals/day`
  - 4 to 6 months: `2.5x RER` across `3 meals/day`
  - 6 to 12 months: `2.0x RER` across `2–3 meals/day`
- **Giant-Breed Puppy (Orthopedic Guardrail, 95+ lb Expected Adult)**:
  - Under 4 months: `2.6x RER` across `4 meals/day`
  - 4 to 6 months: `2.2x RER` across `3 meals/day`
  - 6 to 12+ months: `1.8x RER` across `3 meals/day`
- **Growing Kitten**:
  - Under 4 months: `2.5x RER` across `4 meals/day`
  - 4 to 6 months: `2.0x RER` across `3 meals/day`
  - 6 to 12 months: `1.8x RER` across `2–3 meals/day`
