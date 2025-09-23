// app/dashboard/feedback/reportGenerator.ts
import { BackendReport, DetailedReport, UnifiedFeedbackData } from "@/features/facial-analysis/types";

export const generateUnifiedFeedbackReport = (
  backend: BackendReport,
  detailed: DetailedReport,
  selectedGoals: string[],
  scenarioId: string
): UnifiedFeedbackData => {

  const positivityScore = Math.round(backend.scores?.positivity ?? 0);
  const steadinessScore = Math.round(backend.scores?.steadiness ?? 0);
  const expressivenessScore = Math.round(backend.scores?.expressiveness ?? 0);

  const weights: { [key: string]: { positivity: number, steadiness: number, expressiveness: number } } = {
    interview: { positivity: 0.3, steadiness: 0.5, expressiveness: 0.2 },
    pitch:     { positivity: 0.5, steadiness: 0.2, expressiveness: 0.3 },
    academic:  { positivity: 0.1, steadiness: 0.6, expressiveness: 0.3 },
    general:   { positivity: 0.4, steadiness: 0.4, expressiveness: 0.2 },
  };
  const scenarioWeights = weights[scenarioId] || weights.general;

  const overallScore = Math.round(
    positivityScore * scenarioWeights.positivity +
    steadinessScore * scenarioWeights.steadiness +
    expressivenessScore * scenarioWeights.expressiveness
  );

  const keyInsights = [
    `Your scenario-weighted performance score was ${overallScore}%.`,
    `Your primary detected emotion was '${backend.insights?.dominantEmotion ?? "neutral"}' with ${Math.round(backend.aggregates.meanConfidence * 100)}% AI confidence.`,
    `You used ${detailed.nodCount} affirmative head nods during the session.`,
    `Your positivity score was ${positivityScore}%, reflecting your use of positive expressions like smiling.`
  ];
   if (detailed.yawnCount > 0) {
    const yawnText = detailed.yawnCount === 1 ? "1 yawn" : `${detailed.yawnCount} yawns`;
    keyInsights.push(`The AI detected ${yawnText}, which can signal fatigue or disinterest to an audience.`);
  }

  const actionItems: UnifiedFeedbackData['actionItems'] = [];

  if (steadinessScore < 60) {
    actionItems.push({
      priority: "high",
      task: "Practice maintaining a composed expression under pressure. Try recording just your opening statement while focusing on relaxing your brow and jaw."
    });
  }
  if (backend.insights?.gaps.some(gap => gap.includes("anger"))) {
    actionItems.push({
      priority: "high",
      task: "Identify moments of tension. Watch the key moments where 'angry' expressions were detected and practice delivering those lines with a more neutral tone."
    });
  }

  if (positivityScore < 50) {
    actionItems.push({
      priority: "medium",
      task: "Incorporate more positive expressions. Practice smiling briefly at the beginning and end of your talk to build better rapport."
    });
  }
  if (expressivenessScore < 65) {
    actionItems.push({
      priority: "medium",
      task: "Increase your facial expressiveness. Try practicing in front of a mirror and exaggerating your expressions to match your key points."
    });
  }
  if (detailed.gazePercent && detailed.gazePercent < 70) {
      actionItems.push({
          priority: "medium",
          task: "Improve your camera eye contact. Place a sticky note next to your webcam as a reminder to look at the lens, not the screen."
      });
  }

  type LowPriorityCtx = {
  scenarioId: string;
  positivityScore: number;
  expressivenessScore: number;
  gazePercent?: number;
  nodCount?: number;
  dominantEmotion?: string;
  yawnCount?: number;
};

const getLowPriorityDrill = ({
  scenarioId,
  positivityScore,
  expressivenessScore,
  gazePercent,
  nodCount = 0,
  dominantEmotion = "neutral",
  yawnCount = 0,
}: LowPriorityCtx): string => {
  const gp = Math.round(gazePercent ?? 0);

  // Scenario-specific, actionable drills that require no playback or key-moment UI.
  switch (scenarioId) {
    case "interview":
      if (gp && gp < 70) {
        return `Do a 60-second opener drill: state your name + role, then answer “Why this role?” while keeping your eyes on the webcam for the main sentence (target ~70% camera gaze; current ~${gp}%).`;
      }
      if (positivityScore < 55) {
        return `Run a “smile sandwich” drill: 3–5s soft smile before the first sentence and a 2–3s soft smile after the last sentence in your opener. Keep it symmetric and light.`;
      }
      return `Try a “calm brow” drill: deliver your first two answers while relaxing jaw and forehead; if tension creeps in, pause one beat, inhale, and continue.`;

    case "pitch":
      if (expressivenessScore < 70) {
        return `Mark three claim lines on a sticky note and perform a 90-second pitch run: add a light brow lift + micro-smile on each claim and look at the lens for the core clause.`;
      }
      return `Do the “ask emphasis” drill: practice your ask once with a clear pause before and after the ask, holding lens gaze during the ask sentence.`;

    case "academic":
      if (gp && gp < 60) {
        return `Run a “definition sentence” drill: say one key definition and one result while holding a steady lens gaze for the full sentence (target ~60% camera gaze; current ~${gp}%).`;
      }
      return `Try the “figure callout” drill: when naming a variable/result, slightly open the mouth on the term and lift brows briefly to make emphasis clearer.`;

    case "remote":
      if (gp && gp < 75) {
        return `Do a webcam-anchor drill: place a small dot near the lens and deliver a 45-second status update while keeping eyes on that dot for the important clause (target ~75% camera gaze; current ~${gp}%).`;
      }
      if (nodCount < 2) {
        return `Practice active-listening reps: for 60 seconds, alternate 5s “listening” with 5s “speaking.” During listening, add tiny nods (2–3/min) and a micro-smile.`;
      }
      return `Open with a warmth primer: 3–5s soft smile + name check, then first sentence. This boosts presence on small video tiles.`;

    default:
      if (yawnCount > 0 || dominantEmotion === "sad") {
        return `Energy reset drill: one deep inhale, sit tall, then a 30-second delivery with slightly higher facial energy (light brow lift + gentle smile on key phrase).`;
      }
      return `One-line retake drill: choose a single sentence and deliver it three times—first neutral, second with a light smile, third with brow lift—then keep the version that feels most natural.`;
  }
};

  actionItems.push({
  priority: "low",
  task: getLowPriorityDrill({
    scenarioId,
    positivityScore,
    expressivenessScore,
    gazePercent: detailed.gazePercent,
    nodCount: detailed.nodCount,
    dominantEmotion: backend.insights?.dominantEmotion,
    yawnCount: detailed.yawnCount,
  }),
});

  if (actionItems.length === 0) {
    actionItems.push({
      priority: "medium",
      task: "Excellent session! For your next practice, try a different scenario to challenge yourself in a new context."
    });
  }

  return {
    overallScore,
    positivityScore,
    steadinessScore,
    expressivenessScore,
    date: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    session: "Your Latest Practice Session",
    duration: `${Math.floor(backend.durationSec / 60).toString().padStart(2, '0')}:${Math.round(backend.durationSec % 60).toString().padStart(2, '0')}`,
    keyInsights,
    actionItems: actionItems.slice(0, 3), // Return the top 3 most relevant action items
  };
};