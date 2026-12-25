/**
 * LogiQ-Taaluma Plan Configuration
 * Defines the three subscription tiers and their feature gates.
 */

export const PLANS = {
  starter: {
    id: 'starter',
    name: 'Enrol 300',
    label: 'KES 2,500/term',
    price: 2500,
    pricePeriod: 'per term',
    color: '#1B6B3A',
    bg: '#E8F5EE',
    icon: '🟢',
    maxStudents: 300,
    maxStaff: Infinity,
    maxStreams: Infinity,
    features: [
      'Up to 300 Students',
    ],
    excluded: [],
  },
  professional: {
    id: 'professional',
    name: 'Enrol 600',
    label: 'KES 3,500/term',
    price: 3500,
    pricePeriod: 'per term',
    color: '#1A5F9C',
    bg: '#EBF3FB',
    icon: '🔵',
    maxStudents: 600,
    maxStaff: Infinity,
    maxStreams: Infinity,
    features: [
      '301 to 600 Students',
    ],
    excluded: [],
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enrol Max',
    label: 'KES 5,000/term',
    price: 5000,
    pricePeriod: 'per term',
    color: '#D4AF37',
    bg: '#F5EEF8',
    icon: '🟣',
    maxStudents: Infinity,
    maxStaff: Infinity,
    maxStreams: Infinity,
    features: [
      '601+ Students',
    ],
    excluded: [],
  },
};

/** What a school pays for a year: KES 35 for each of the first 300 learners, then KES 20 each. */
export const yearlyCost = (learners) => (learners <= 300 ? learners * 35 : 300 * 35 + (learners - 300) * 20);

/** Ordered list of plan tiers (lowest to highest) */
export const PLAN_ORDER = ['starter', 'professional', 'enterprise'];

/**
 * Check if the current plan meets or exceeds the required plan.
 * @param {string} currentPlan
 * @param {string} requiredPlan
 * @returns {boolean}
 */
export function planMeetsRequirement(currentPlan, requiredPlan) {
  const currentIdx = PLAN_ORDER.indexOf(currentPlan);
  const requiredIdx = PLAN_ORDER.indexOf(requiredPlan);
  return currentIdx >= requiredIdx;
}

/**
 * Get limits for a plan.
 * @param {string} planId
 * @returns {object} { maxStudents, maxStaff, maxStreams }
 */
export function getPlanLimits(planId) {
  const plan = PLANS[planId] || PLANS.starter;
  return {
    maxStudents: plan.maxStudents,
    maxStaff: plan.maxStaff,
    maxStreams: plan.maxStreams,
  };
}
