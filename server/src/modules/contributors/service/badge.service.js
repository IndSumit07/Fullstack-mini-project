import { logger } from "../../../utils/logger.js";

/**
 * Milestone badge catalog evaluated deterministically from user stats.
 */
export const BADGE_DEFINITIONS = [
  {
    id: "first_answer",
    label: "First Answer",
    description: "Submitted your first answer to a student query",
    tier: "bronze",
    check: (u) => (u.totalAnswers || 0) >= 1,
  },
  {
    id: "helpful_5",
    label: "Active Mentor",
    description: "Submitted 5 or more answers to the community",
    tier: "silver",
    check: (u) => (u.totalAnswers || 0) >= 5,
  },
  {
    id: "accepted_1",
    label: "Verified Solution",
    description: "Had an answer accepted into the official FAQ base",
    tier: "bronze",
    check: (u) => (u.totalAccepted || 0) >= 1,
  },
  {
    id: "accepted_5",
    label: "Trusted Advisor",
    description: "Had 5 or more answers accepted into official FAQs",
    tier: "gold",
    check: (u) => (u.totalAccepted || 0) >= 5,
  },
  {
    id: "rep_50",
    label: "Rising Star",
    description: "Earned 50+ reputation points",
    tier: "silver",
    check: (u) => (u.reputation || 0) >= 50,
  },
  {
    id: "rep_150",
    label: "Knowledge Pillar",
    description: "Earned 150+ reputation points",
    tier: "platinum",
    check: (u) => (u.reputation || 0) >= 150,
  },
  {
    id: "domain_specialist",
    label: "Multi-Domain Specialist",
    description: "Configured 2 or more areas of expertise",
    tier: "silver",
    check: (u) => Array.isArray(u.expertise) && u.expertise.length >= 2,
  },
];

/**
 * Computes all earned badges for a user while preserving existing earnedAt timestamps.
 */
export const evaluateBadges = (user) => {
  const existingMap = new Map(
    (user?.badges || []).map((badge) => [badge.id, badge]),
  );
  const nextBadges = [];
  const newlyEarned = [];

  for (const def of BADGE_DEFINITIONS) {
    const existing = existingMap.get(def.id);
    if (existing) {
      nextBadges.push(existing);
      continue;
    }

    if (def.check(user || {})) {
      const badge = {
        id: def.id,
        label: def.label,
        description: def.description,
        tier: def.tier,
        earnedAt: new Date(),
      };
      nextBadges.push(badge);
      newlyEarned.push(badge);
    }
  }

  return { badges: nextBadges, newlyEarned };
};

/**
 * Syncs newly unlocked milestone badges to the database via UserRepository.
 */
export const syncUserBadges = async (userId, userRepo) => {
  try {
    const user = await userRepo.findById(userId);
    if (!user) return { badges: [], newlyEarned: [] };

    const { badges, newlyEarned } = evaluateBadges(user);
    if (newlyEarned.length > 0) {
      await userRepo.updateById(userId, { badges });
      logger.info({
        msg: "Contributor badges unlocked",
        userId,
        badges: newlyEarned.map((b) => b.id),
      });
    }
    return { badges, newlyEarned };
  } catch (err) {
    logger.warn({ msg: "Badge sync failed", userId, err: err.message });
    return { badges: [], newlyEarned: [] };
  }
};
