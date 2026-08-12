const {
    withFontSizePreference: withFontSizePreference,
  } = require("../../services/with-font-size-preference"),
  {
    SUPPORTED_FEELINGS: SUPPORTED_FEELINGS,
    selectFeeling: selectFeeling,
  } = require("../../domain/companion-state"),
  {
    buildPetTaskView: buildPetTaskView,
    derivePetRewards: derivePetRewards,
    selectPetReply: selectPetReply,
  } = require("../../domain/pet-companion"),
  {
    derivePetRoomItems: derivePetRoomItems,
  } = require("../../domain/pet-room"),
  {
    buildCalendarItems: buildCalendarItems,
    buildPetScheduleItems: buildPetScheduleItems,
  } = require("../../domain/calendar-item-view"),
  {
    deriveFeelingPresentation: deriveFeelingPresentation,
    selectNegativeEncouragementReply: selectNegativeEncouragementReply,
    shouldShowNegativeEncouragement: shouldShowNegativeEncouragement,
  } = require("../../domain/pet-feeling-presentation"),
  { isAcceptedConsent: isAcceptedConsent } = require("../../domain/consent"),
  { EXPERIENCE_MODES: EXPERIENCE_MODES } = require("../../domain/breast-awareness"),
  {
    getJourneyRepository: getJourneyRepository,
  } = require("../../repositories/journey-repository"),
  {
    getHealthEventRepository: getHealthEventRepository,
  } = require("../../repositories/health-event-repository"),
  {
    getTreatmentReminderRepository: getTreatmentReminderRepository,
  } = require("../../repositories/treatment-reminder-repository"),
  {
    getTreatmentPlanRepository: getTreatmentPlanRepository,
  } = require("../../repositories/treatment-plan-repository"),
  {
    getPetRepository: getPetRepository,
  } = require("../../repositories/pet-repository"),
  {
    reconcileTreatmentCompletions: reconcileTreatmentCompletions,
  } = require("../../services/treatment-plan-completion"),
  {
    normalizePetInteraction: normalizePetInteraction,
    normalizePetInteractionContext: normalizePetInteractionContext,
    createPetInteractionState: createPetInteractionState,
    queuePetInteraction: queuePetInteraction,
    completePetMotion: completePetMotion,
    dismissPetInteraction: dismissPetInteraction,
    selectPetInteractionReply: selectPetInteractionReply,
  } = require("../../domain/pet-interaction"),
  {
    PET_INTERACTION_HINT_KEY: PET_INTERACTION_HINT_KEY,
  } = require("../../services/local-data-clear"),
  JOURNEY_ROUTE = "/pages/journey/journey",
  PROFILE_ROUTE = "/pages/profile/profile",
  CALENDAR_ROUTE = "/pages/treatment-calendar/treatment-calendar",
  RECORD_ROUTE = "/pages/treatment-record/treatment-record",
  PET_PROFILE_ROUTE = "/pages/pet-profile/pet-profile",
  AWARENESS_ROUTE = "/pages/breast-awareness/breast-awareness",
  AWARENESS_RECORD_ROUTE = "/subpackages/wellness/pages/center/center",
  PET_HOME_INTERACTION_TYPES = new Set([
    "tap",
    "long-press",
    "stroke",
    "item",
  ]),
  PET_REPLY_SEQUENCE_SCENE = "home-direct",
  PET_REACTIONS = {
    "tap:head": {
      motion: "gentle-nod",
      expression: "soft",
    },
    "tap:body": {
      motion: "smile",
      expression: "happy",
    },
    "tap:scarf": {
      motion: "scarf-sway",
      expression: "soft",
    },
    "long-press:body": {
      motion: "curl",
      expression: "quiet",
    },
    "stroke:body": {
      motion: "listen",
      expression: "happy",
    },
    "item:leaf-plant": {
      motion: "leaf-stretch",
      expression: "happy",
    },
    "item:warm-lamp": {
      motion: "blink",
      expression: "soft",
    },
    "item:moon-cushion": {
      motion: "curl",
      expression: "quiet",
    },
    "item:scarf-pin": {
      motion: "scarf-sway",
      expression: "happy",
    },
  };

function callWx(method, options) {
  try {
    if ("undefined" != typeof wx && "function" == typeof wx[method])
      return (wx[method](options), !0);
  } catch (error) {
    return !1;
  }
  return !1;
}

function safeResult(result, fallbackMessage) {
  return (result && !0 === result.ok) ||
    (result && result.error && "string" == typeof result.error.message)
    ? result
    : {
        ok: !1,
        error: {
          code: "REQUEST_FAILED",
          message: fallbackMessage,
        },
      };
}

async function invoke(repository, method, args, fallbackMessage) {
  try {
    if (!repository || "function" != typeof repository[method])
      throw new Error("Repository unavailable");
    return safeResult(await repository[method](...args), fallbackMessage);
  } catch (error) {
    return {
      ok: !1,
      error: {
        code: "REQUEST_FAILED",
        message: fallbackMessage,
      },
    };
  }
}

function timeBand(timestamp) {
  return new Date(timestamp).getHours() < 18 ? "morning" : "evening";
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function nextLocalDate(timestamp) {
  const date = new Date(timestamp);
  return (
    date.setDate(date.getDate() + 1),
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  );
}

function isLocalDate(value) {
  if ("string" != typeof value || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return !1;
  const [year, month, day] = value.split("-").map(Number),
    date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function normalizeAwarenessSummary(value) {
  if (!value || "object" != typeof value || Array.isArray(value)) return null;
  const expected = [
      "hasPrepareConsultation",
      "hasRecentSleep",
      "hasRecentWeight",
      "latestObservationDate",
      "observationCount",
    ],
    keys = Object.keys(value).sort();
  if (
    keys.length !== expected.length ||
    !keys.every((key, index) => key === expected[index]) ||
    !Number.isSafeInteger(value.observationCount) ||
    value.observationCount < 0 ||
    (null !== value.latestObservationDate &&
      !isLocalDate(value.latestObservationDate)) ||
    "boolean" != typeof value.hasPrepareConsultation ||
    "boolean" != typeof value.hasRecentSleep ||
    "boolean" != typeof value.hasRecentWeight
  )
    return null;
  return {
    observationCount: value.observationCount,
    latestObservationDate: value.latestObservationDate,
    hasPrepareConsultation: value.hasPrepareConsultation,
    hasRecentSleep: value.hasRecentSleep,
    hasRecentWeight: value.hasRecentWeight,
  };
}

function selectAwarenessCompanionReply(context, history = {}) {
  if (!context || "awareness" !== context.mode) return null;
  let interaction = {
    interactionType: "tap",
    hitZone: "body",
    itemId: null,
    direction: null,
  };
  if (context.hasPrepareConsultation)
    interaction = {
      interactionType: "tap",
      hitZone: "head",
      itemId: null,
      direction: null,
    };
  else if (context.hasRecentSleep)
    interaction = {
      interactionType: "long-press",
      hitZone: "body",
      itemId: null,
      direction: null,
    };
  else if (context.hasRecentWeight)
    interaction = {
      interactionType: "tap",
      hitZone: "body",
      itemId: null,
      direction: null,
    };
  else if (context.latestObservationDate)
    interaction = {
      interactionType: "stroke",
      hitZone: "body",
      itemId: null,
      direction: "right",
    };
  return selectPetInteractionReply(
    normalizePetInteractionContext({
      nickname: history.nickname,
      ...interaction,
      stageId: null,
      taskState: null,
      feelingId: null,
      timeBand: null,
      recordCount: 0,
    }),
    {
      entries: history.entries,
      now: history.now,
    },
  );
}

function unlockedDecorationMap(rewards) {
  const ids = new Set(
    rewards.filter((item) => item.unlocked).map((item) => item.id),
  );
  return {
    canGentleNod: ids.has("gentle-nod"),
    welcomeUnlocked: ids.has("gentle-welcome"),
  };
}

function unlockedInteractionItems(rewards) {
  return Array.isArray(rewards)
    ? rewards
        .filter(
          (reward) =>
            reward &&
            reward.unlocked &&
            ["decoration", "wearable"].includes(reward.kind),
        )
        .map((reward) => reward.id)
    : [];
}

function interactionId(value) {
  return (
    value &&
    [value.interactionType, value.hitZone, value.itemId, value.direction].join(
      ":",
    )
  );
}

function petReaction(interaction) {
  const contextId =
    "item" === interaction.interactionType
      ? `${interaction.interactionType}:${interaction.itemId}`
      : `${interaction.interactionType}:${interaction.hitZone}`;
  return (
    PET_REACTIONS[contextId] || {
      motion: "blink",
      expression: "soft",
    }
  );
}

function resetEncouragementSession(page) {
  page._petSessionHistoryBarrier = page._petReplyWritePromise || null;
  page._successfulPetInteractions = 0;
  page._negativeEncouragementShown = !1;
}

function encouragementReaction(page) {
  if (page.data.reducedMotion)
    return {
      motion: "breathe",
      expression: "soft",
    };
  if (page.data.canGentleNod)
    return {
      motion: "gentle-nod",
      expression: "soft",
    };
  if (page.data.welcomeUnlocked)
    return {
      motion: "welcome",
      expression: "soft",
    };
  return {
    motion: "breathe",
    expression: "soft",
  };
}

function nextPetMotionRun(page) {
  const current = Math.max(
      Number.isSafeInteger(page._petMotionSequence)
        ? page._petMotionSequence
        : 0,
      Number.isSafeInteger(page._petMotionRun) ? page._petMotionRun : 0,
      Number.isSafeInteger(page.data.motionRun) ? page.data.motionRun : 0,
    ),
    next = current + 1;
  page._petMotionSequence = next;
  return next;
}

function createPetHomeController(options = {}) {
  const journeyRepository = options.journeyRepository,
    healthRepository = options.healthRepository,
    reminderRepository = options.reminderRepository,
    treatmentPlanRepository = options.treatmentPlanRepository,
    petRepository = options.petRepository,
    reconcileCompletions =
      "function" == typeof options.reconcileTreatmentCompletions
        ? options.reconcileTreatmentCompletions
        : reconcileTreatmentCompletions,
    selectAwarenessReply =
      "function" == typeof options.selectAwarenessReply
        ? options.selectAwarenessReply
        : selectAwarenessCompanionReply,
    now = "function" == typeof options.now ? options.now : Date.now;
  return {
    async load(loadOptions = {}) {
      const journey = await invoke(
        journeyRepository,
        "getProfile",
        [],
        "暂时没能读取当前阶段，请重新加载。",
      );
      if (!journey.ok) return journey;
      if (!journey.data || !isAcceptedConsent(journey.data.consent))
        return {
          ok: !0,
          data: {
            redirectToOnboarding: !0,
          },
        };
      const mode = await invoke(
        journeyRepository,
        "getExperienceMode",
        [],
        "暂时没能读取使用方向，请重新加载。",
      );
      if (!mode.ok) return mode;
      if (!EXPERIENCE_MODES.includes(mode.data))
        return {
          ok: !1,
          error: {
            code: "INVALID_EXPERIENCE_MODE",
            message: "使用方向资料不正确，请重新加载。",
          },
        };
      if ("awareness" === mode.data) {
        const [profile, summary, history] = await Promise.all([
          invoke(
            petRepository,
            "getProfile",
            [],
            "暂时没能读取宠物资料。",
          ),
          invoke(
            petRepository,
            "getAwarenessSummary",
            [],
            "暂时没能读取日常关注摘要。",
          ),
          !1 !== loadOptions.includeWelcome
            ? invoke(
                petRepository,
                "getDialogueHistory",
                [],
                "暂时没能读取陪伴记录。",
              )
            : Promise.resolve({
                ok: !0,
                data: { entries: [], snoozedReminders: [] },
              }),
        ]);
        if (!profile.ok) return profile;
        if (!summary.ok) return summary;
        if (!history.ok) return history;
        const awarenessSummary = normalizeAwarenessSummary(summary.data);
        if (!awarenessSummary)
          return {
            ok: !1,
            error: {
              code: "INVALID_AWARENESS_SUMMARY",
              message: "日常关注摘要资料不正确，请重新加载。",
            },
          };
        let progress = await invoke(
          petRepository,
          "syncPetProgress",
          [[]],
          "宠物成长暂时没有补齐。",
        );
        if (!progress.ok) {
          const stored = await invoke(
            petRepository,
            "getProgress",
            [],
            "暂时没能读取小屋资料，请重新加载。",
          );
          if (!stored.ok)
            return {
              ok: !1,
              error: {
                code: stored.error?.code || "REQUEST_FAILED",
                message: "暂时没能读取小屋资料，请重新加载。",
              },
            };
          progress = {
            ok: !0,
            data: {
              processedEventIds: stored.data.processedEventIds,
              recordCount: stored.data.processedEventIds.length,
              level: stored.data.level,
              addedCount: 0,
              rewards: derivePetRewards(
                stored.data.processedEventIds.length,
                stored.data.level,
              ),
              syncPending: !0,
            },
          };
        }
        const processedEventIds = Array.isArray(progress.data.processedEventIds)
            ? progress.data.processedEventIds
            : [],
          recordCount =
            Number.isSafeInteger(progress.data.recordCount) &&
            progress.data.recordCount >= 0
              ? progress.data.recordCount
              : processedEventIds.length,
          level =
            Number.isSafeInteger(progress.data.level) && progress.data.level >= 1
              ? progress.data.level
              : 1,
          rewards = derivePetRewards(recordCount, level),
          roomItems = derivePetRoomItems(recordCount, level),
          currentTime = now(),
          replyContext = {
            mode: "awareness",
            ...awarenessSummary,
          };
        let reply = null;
        if (!1 !== loadOptions.includeWelcome) {
          let replyResult = null;
          try {
            replyResult = selectAwarenessReply(replyContext, {
              entries: history.data.entries,
              now: currentTime,
              nickname: profile.data.nickname,
            });
          } catch (error) {}
          replyResult?.ok && (reply = replyResult.data);
        }
        return {
          ok: !0,
          data: {
            redirectToOnboarding: !1,
            experienceMode: "awareness",
            profile: profile.data,
            stageId: null,
            recordCount: recordCount,
            level: level,
            rewards: rewards,
            roomItems: roomItems,
            tasks: [],
            reply: reply,
            syncPending: Boolean(progress.data.syncPending),
            taskWarning: "",
            awarenessSummary: awarenessSummary,
            ...unlockedDecorationMap(rewards),
          },
        };
      }
      if (!journey.data.stageId)
        return {
          ok: !0,
          data: {
            redirectToOnboarding: !0,
          },
        };
      const migration = await invoke(
        healthRepository,
        "migrateLegacyJourneyRecords",
        [],
        "旧记录迁移还没有完成，请重新加载。",
      );
      if (!migration.ok) return migration;
      const events = await invoke(
        healthRepository,
        "listHealthEvents",
        [
          {
            includeDeleted: !0,
          },
        ],
        "暂时没能读取健康记录。",
      );
      if (!events.ok) return events;
      const reminders = await invoke(
        reminderRepository,
        "listReminders",
        [],
        "暂时没能读取未来安排。",
      );
      if (!reminders.ok) return reminders;
      let plans = [],
        occurrences = [],
        taskWarning = "";
      if (treatmentPlanRepository) {
        let reconciliation;
        try {
          reconciliation = await reconcileCompletions({
            healthEvents: { listHealthEvents: async () => events },
            treatmentPlans: treatmentPlanRepository,
          });
        } catch (error) {
          reconciliation = null;
        }
        if (!reconciliation?.ok)
          taskWarning =
            reconciliation?.error?.message ||
            "治疗方案暂时没有同步，手工安排仍可查看。";
        else {
          const planResult = await invoke(
            treatmentPlanRepository,
            "listPlans",
            [{ includeInactive: !0 }],
            "治疗方案暂时没有读取到，手工安排仍可查看。",
          );
          if (planResult.ok) {
            const occurrenceResult = await invoke(
              treatmentPlanRepository,
              "listOccurrences",
              [
                {
                  today: nextLocalDate(now() - 24 * 60 * 60 * 1000),
                  includeInactive: !0,
                },
              ],
              "治疗安排暂时没有读取到，手工安排仍可查看。",
            );
            occurrenceResult.ok
              ? ((plans = planResult.data),
                (occurrences = occurrenceResult.data))
              : (taskWarning = occurrenceResult.error.message);
          } else taskWarning = planResult.error.message;
        }
      }
      const profile = await invoke(
        petRepository,
        "getProfile",
        [],
        "暂时没能读取宠物资料。",
      );
      if (!profile.ok) return profile;
      const history = await invoke(
        petRepository,
        "getDialogueHistory",
        [],
        "暂时没能读取陪伴记录。",
      );
      if (!history.ok) return history;
      let progress = await invoke(
        petRepository,
        "syncPetProgress",
        [events.data],
        "宠物成长暂时没有补齐。",
      );
      if (!progress.ok) {
        const stored = await invoke(
          petRepository,
          "getProgress",
          [],
          "暂时没能读取宠物成长。",
        );
        if (!stored.ok) return stored;
        progress = {
          ok: !0,
          data: {
            processedEventIds: stored.data.processedEventIds,
            recordCount: stored.data.processedEventIds.length,
            level: stored.data.level,
            addedCount: 0,
            rewards: derivePetRewards(stored.data.processedEventIds.length, stored.data.level),
            syncPending: !0,
          },
        };
      }
      const currentTime = now(),
        calendarItems = buildCalendarItems({
          events: events.data,
          reminders: reminders.data.map((reminder) => ({
            ...reminder,
            deletedAt: reminder.deletedAt ?? null,
          })),
          plans: plans,
          occurrences: occurrences,
          now: currentTime,
        }),
        taskInputs = buildPetScheduleItems(calendarItems).map((item) => ({
          taskId: item.itemId,
          sourceKind:
            "reminder" === item.sourceKind
              ? "manual-reminder"
              : item.sourceKind,
          sourceId: item.sourceId,
          eventType: item.eventType,
          scheduledAt: item.sortTimestamp,
          localDate: item.localDate,
          localTime: item.localTime,
          status: "active",
          taskState: item.taskState,
          labelSnapshot: item.labelSnapshot,
        })),
        tasks = buildPetTaskView(
          taskInputs,
          currentTime,
          history.data.snoozedReminders,
        ),
        rewards = derivePetRewards(progress.data.recordCount, progress.data.level),
        roomItems = derivePetRoomItems(progress.data.recordCount, progress.data.level);
      let reply = null;
      if (!1 !== loadOptions.includeWelcome) {
        const replyResult = selectPetReply(
          {
            nickname: profile.data.nickname,
            intent: tasks.length ? "today-plan" : "quiet",
            stageId: journey.data.stageId,
            eventType: tasks[0]?.eventType || null,
            taskState: tasks[0]?.taskState || null,
            feelingId: tasks.length ? null : "quiet",
            timeBand: timeBand(currentTime),
            recordCount: progress.data.recordCount,
          },
          {
            entries: history.data.entries,
            now: currentTime,
          },
        );
        replyResult.ok && (reply = replyResult.data);
      }
      return {
        ok: !0,
        data: {
          redirectToOnboarding: !1,
          experienceMode: "care-journey",
          profile: profile.data,
          stageId: journey.data.stageId,
          recordCount: progress.data.recordCount,
          level: progress.data.level,
          rewards: rewards,
          roomItems: roomItems,
          tasks: tasks,
          reply: reply,
          syncPending: Boolean(progress.data.syncPending),
          taskWarning: taskWarning,
          ...unlockedDecorationMap(rewards),
        },
      };
    },
  };
}

function createCompanionPageDefinition(options = {}) {
  const getJourney =
      "function" == typeof options.getRepository
        ? options.getRepository
        : getJourneyRepository,
    getPet =
      "function" == typeof options.getPetRepository
        ? options.getPetRepository
        : getPetRepository,
    getHealth =
      "function" == typeof options.getHealthEventRepository
        ? options.getHealthEventRepository
        : getHealthEventRepository,
    getReminders =
      "function" == typeof options.getTreatmentReminderRepository
        ? options.getTreatmentReminderRepository
        : getTreatmentReminderRepository,
    getPlans =
      "function" == typeof options.getTreatmentPlanRepository
        ? options.getTreatmentPlanRepository
        : getTreatmentPlanRepository,
    navigateFromBottomNav =
      "function" == typeof options.navigateFromBottomNav
        ? options.navigateFromBottomNav
        : () =>
            callWx("reLaunch", {
              url: JOURNEY_ROUTE,
            }),
    navigateTo =
      "function" == typeof options.navigateTo
        ? options.navigateTo
        : (value) => callWx("navigateTo", value),
    reLaunch =
      "function" == typeof options.reLaunch
        ? options.reLaunch
        : (value) => callWx("reLaunch", value),
    now = "function" == typeof options.now ? options.now : Date.now,
    selectInteractionReply =
      "function" == typeof options.selectInteractionReply
        ? options.selectInteractionReply
        : selectPetInteractionReply,
    selectEncouragementReply =
      "function" == typeof options.selectEncouragementReply
        ? options.selectEncouragementReply
        : selectNegativeEncouragementReply,
    selectAwarenessReply =
      "function" == typeof options.selectAwarenessReply
        ? options.selectAwarenessReply
        : selectAwarenessCompanionReply,
    getWxApi =
      "function" == typeof options.getWxApi
        ? options.getWxApi
        : () => ("undefined" != typeof wx ? wx : null),
    initial = selectFeeling("quiet").data;
  function hasSeenGestureHint() {
    try {
      const wxApi = getWxApi();
      return !0 === wxApi?.getStorageSync?.(PET_INTERACTION_HINT_KEY);
    } catch (error) {
      return !1;
    }
  }
  function activePetInteraction(page) {
    const state = page._petInteractionState;
    return Boolean(state && state.phase && "idle" !== state.phase);
  }
  function applyPetPose(page, patch) {
    if (activePetInteraction(page)) {
      invalidatePendingReplies(page);
      page._petInteractionState = dismissPetInteraction();
      page._petMotionRun = null;
      page._petMotionOwner = null;
    }
    if (patch.motion && "breathe" !== patch.motion) {
      const motionRun = nextPetMotionRun(page);
      page._petMotionRun = motionRun;
      page._petMotionOwner = "ordinary";
      page.setData({
        ...patch,
        motionRun: motionRun,
      });
      return;
    }
    page._petMotionRun = null;
    page._petMotionOwner = null;
    page.setData(patch);
  }
  function restorePetBase(page, patch = {}) {
    applyPetPose(page, {
      ...patch,
      motion: "breathe",
      expression: page.data.baseExpression || "neutral",
    });
  }
  function applyFeelingPresentation(page, feelingId, care, patch = {}) {
    const presentation = deriveFeelingPresentation(feelingId);
    const next = {
      ...patch,
      selectedFeelingId: feelingId,
      care: care,
      baseExpression: presentation.expression,
    };
    if (!activePetInteraction(page)) next.expression = presentation.expression;
    page.setData(next);
    return presentation;
  }
  function currentReplyRevision(page, revision) {
    return revision === (page._replyRevision || 0);
  }
  function currentReplyWork(
    page,
    revision,
    ordinaryRevision,
    interaction,
    motionRun,
  ) {
    return (
      currentReplyRevision(page, revision) &&
      (interaction
        ? Number.isSafeInteger(motionRun) && page._petMotionRun === motionRun
        : ordinaryRevision === (page._ordinaryReplyRevision || 0))
    );
  }
  function currentPublishedReplyWork(
    page,
    revision,
    ordinaryRevision,
    interaction,
  ) {
    return (
      currentReplyRevision(page, revision) &&
      (interaction || ordinaryRevision === (page._ordinaryReplyRevision || 0))
    );
  }
  function invalidateOrdinaryReplies(page) {
    page._ordinaryReplyRevision = (page._ordinaryReplyRevision || 0) + 1;
    page._replyPromise = null;
  }
  function invalidatePendingReplies(page) {
    page._replyRevision = (page._replyRevision || 0) + 1;
    page._replyPromise = null;
    page._petInteractionPromise = null;
  }
  function resetPetInteractionWithoutReply(page) {
    page._petInteractionState = dismissPetInteraction();
    restorePetBase(page, {
      reply: null,
      replyVisible: !1,
    });
  }
  function resetReplyWithoutSelection(page, interaction) {
    interaction
      ? resetPetInteractionWithoutReply(page)
      : restorePetBase(page, {
          reply: null,
          replyVisible: !1,
        });
  }
  function cancelReplySession(page) {
    invalidatePendingReplies(page);
    resetPetInteractionWithoutReply(page);
  }
  async function showReply(page, intent, extras = {}) {
    const interaction = extras.interaction,
      guard = interaction ? "_petInteractionPromise" : "_replyPromise";
    if (page[guard]) return page[guard];
    const revision = page._replyRevision || 0,
      ordinaryRevision = page._ordinaryReplyRevision || 0;
    const pending = (async () => {
      const historyBarrier = interaction
        ? page._petSessionHistoryBarrier
        : null;
      if (historyBarrier) {
        try {
          await historyBarrier;
        } catch (error) {}
        if (
          !currentReplyWork(
            page,
            revision,
            ordinaryRevision,
            interaction,
            extras.motionRun,
          )
        )
          return null;
        page._petSessionHistoryBarrier === historyBarrier &&
          (page._petSessionHistoryBarrier = null);
      }
      const awarenessMode = "awareness" === page.data.experienceMode,
        awarenessSummary = awarenessMode
          ? normalizeAwarenessSummary(page.data.awarenessSummary)
          : null;
      if (awarenessMode && !awarenessSummary) {
        resetReplyWithoutSelection(page, interaction);
        return null;
      }
      const repository = getPet(),
        useReplySequence =
          Boolean(interaction) &&
          !awarenessMode &&
          !page.data.selectedFeelingId,
        [history, replySequence] = await Promise.all([
          invoke(
            repository,
            "getDialogueHistory",
            [],
            "暂时没能读取陪伴记录。",
          ),
          useReplySequence
            ? invoke(
                repository,
                "getPetReplySequence",
                [PET_REPLY_SEQUENCE_SCENE],
                "暂时没能读取回应顺序。",
              )
            : Promise.resolve(null),
        ]);
      if (
        !currentReplyWork(
          page,
          revision,
          ordinaryRevision,
          interaction,
          extras.motionRun,
        )
      )
        return null;
      if (!history.ok) {
        resetReplyWithoutSelection(page, interaction);
        return null;
      }
      const selectionTime = now(),
        awarenessReply = awarenessMode && awarenessSummary,
        context = awarenessReply
          ? {
              mode: "awareness",
              ...awarenessSummary,
            }
          : interaction
          ? normalizePetInteractionContext({
              nickname: page.data.nickname,
              ...interaction,
              stageId: page.data.stageId,
              taskState: page.data.tasks[0]?.taskState || null,
              feelingId: page.data.selectedFeelingId,
              timeBand: timeBand(selectionTime),
              recordCount: page.data.recordCount,
            })
          : {
                nickname: page.data.nickname,
                intent: intent,
                stageId: page.data.stageId,
                eventType: extras.eventType || null,
                taskState: extras.taskState || null,
                feelingId: extras.feelingId || null,
                timeBand: timeBand(selectionTime),
                recordCount: page.data.recordCount,
              },
        selection = (() => {
          try {
            if (awarenessReply) {
              const proposedCount = interaction
                ? (Number.isSafeInteger(page._successfulPetInteractions)
                    ? page._successfulPetInteractions
                    : 0) + 1
                : null;
              return {
                result: selectAwarenessReply(context, {
                  entries: history.data.entries,
                  now: selectionTime,
                  nickname: page.data.nickname,
                }),
                proposedCount: proposedCount,
                isEncouragement: !1,
              };
            }
            if (!interaction)
              return {
                result: selectPetReply(context, {
                  entries: history.data.entries,
                  now: selectionTime,
                }),
                proposedCount: null,
                isEncouragement: !1,
              };
            const proposedCount =
                (Number.isSafeInteger(page._successfulPetInteractions)
                  ? page._successfulPetInteractions
                  : 0) + 1,
              encouragementContext = {
                nickname: page.data.nickname,
                feelingId: page.data.selectedFeelingId,
                interactionType: context.interactionType,
                timeBand: timeBand(selectionTime),
              },
              encouragementEligible = shouldShowNegativeEncouragement({
                feelingId: page.data.selectedFeelingId,
                successfulInteractionCount: proposedCount,
                sessionShown: page._negativeEncouragementShown === !0,
                dialogueHistory: history.data,
                now: selectionTime,
              });
            let encouragementResult = null;
            if (encouragementEligible)
              try {
                encouragementResult = selectEncouragementReply(
                  encouragementContext,
                  {
                    entries: history.data.entries,
                    now: selectionTime,
                  },
                );
              } catch (error) {}
            const isEncouragement = Boolean(
                encouragementResult && encouragementResult.ok,
              ),
              result = isEncouragement
                ? encouragementResult
                : selectInteractionReply(
                    {
                      ...context,
                      scene: PET_REPLY_SEQUENCE_SCENE,
                      interactionCount: proposedCount,
                    },
                    {
                      entries: history.data.entries,
                      now: selectionTime,
                      ...(useReplySequence
                        ? {
                            sequence: replySequence?.ok
                              ? replySequence.data
                              : {},
                          }
                        : {}),
                    },
                  );
            return {
              result: result,
              proposedCount: proposedCount,
              isEncouragement: isEncouragement,
            };
          } catch (error) {
            return {
              result: null,
              proposedCount: null,
              isEncouragement: !1,
            };
          }
        })(),
        result = selection.result;
      if (
        !currentReplyWork(
          page,
          revision,
          ordinaryRevision,
          interaction,
          extras.motionRun,
        )
      )
        return null;
      if (!result || !result.ok) {
        resetReplyWithoutSelection(page, interaction);
        return null;
      }
      page.setData({
        reply: result.data,
        replyVisible: !0,
        ...(interaction
          ? {
              ...(selection.isEncouragement
                ? encouragementReaction(page)
                : petReaction(interaction)),
              motionRun: Number.isSafeInteger(extras.motionRun)
                ? extras.motionRun
                : nextPetMotionRun(page),
            }
          : {}),
      });
      if (
        !currentPublishedReplyWork(
          page,
          revision,
          ordinaryRevision,
          interaction,
        )
      )
        return null;
      interaction &&
        ((page._successfulPetInteractions = selection.proposedCount),
        (page._negativeEncouragementShown =
          page._negativeEncouragementShown === !0 ||
          selection.isEncouragement));
      return {
        repository: repository,
        replyId: result.data.replyId,
        replySequence:
          useReplySequence &&
          replySequence?.ok &&
          Array.isArray(result.data.fragmentIds) &&
          "string" == typeof result.data.fragmentIds[0]
            ? {
                sceneId: PET_REPLY_SEQUENCE_SCENE,
                fragmentId: result.data.fragmentIds[0],
              }
            : null,
      };
    })();
    page[guard] = pending;
    let selected;
    try {
      selected = await pending;
      if (!selected) return;
      if (!interaction && selected) {
        if (
          !currentReplyWork(
            page,
            revision,
            ordinaryRevision,
            interaction,
            extras.motionRun,
          )
        )
          return;
        return await invoke(
          selected.repository,
          "recordReply",
          [selected.replyId],
          "这次回应暂时没有记录。",
        );
      }
    } finally {
      page[guard] === pending && (page[guard] = null);
    }
    if (!selected) return;
    const previousWrite = page._petReplyWritePromise || Promise.resolve(),
      write = previousWrite.then(async () => {
        const recorded = await invoke(
          selected.repository,
          "recordReply",
          [selected.replyId],
          "这次回应暂时没有记录。",
        );
        if (!recorded.ok || !selected.replySequence) return recorded;
        await invoke(
          selected.repository,
          "advancePetReplySequence",
          [
            selected.replySequence.sceneId,
            selected.replySequence.fragmentId,
          ],
          "这次回应顺序暂时没有记录。",
        );
        return recorded;
      });
    page._petReplyWritePromise = write;
    try {
      return await write;
    } finally {
      page._petReplyWritePromise === write &&
        (page._petReplyWritePromise = null);
    }
  }
  function showPetInteractionReply(page, interaction, motionRun) {
    const declaredRun = Number.isSafeInteger(motionRun)
      ? motionRun
      : nextPetMotionRun(page);
    page._petMotionRun = declaredRun;
    page._petMotionOwner = "interaction";
    return showReply(page, null, {
      interaction: interaction,
      motionRun: declaredRun,
    });
  }
  return {
    data: {
      viewState: "loading",
      errorMessage: "",
      nickname: "小舟",
      experienceMode: "care-journey",
      awarenessSummary: {
        observationCount: 0,
        latestObservationDate: null,
        hasPrepareConsultation: !1,
        hasRecentSleep: !1,
        hasRecentWeight: !1,
      },
      stageId: "",
      recordCount: 0,
      level: 1,
      rewards: derivePetRewards(0, 1),
      roomItems: derivePetRoomItems(0, 1),
      roomUnlockedItems: ["compact-desk", "desk-vase"],
      tasks: [],
      reply: null,
      replyVisible: !1,
      motion: "breathe",
      motionRun: 0,
      baseExpression: "neutral",
      expression: "neutral",
      reducedMotion: !1,
      canGentleNod: !1,
      welcomeUnlocked: !1,
      expandedTaskId: "",
      showFeelings: !1,
      feelings: SUPPORTED_FEELINGS,
      tenderFeelings: SUPPORTED_FEELINGS.slice(0, 4),
      steadyFeelings: SUPPORTED_FEELINGS.slice(4),
      selectedFeelingId: "",
      care: initial,
      saveNotice: "",
      syncNotice: "",
      unlockedItems: [],
      gestureHintVisible: !1,
    },
    onShow() {
      (resetEncouragementSession(this),
        this.loadPetHome(),
        this.loadSavedFeeling());
    },
    onHide() {
      this._loadToken = (this._loadToken || 0) + 1;
      cancelReplySession(this);
    },
    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1;
      cancelReplySession(this);
    },
    async loadPetHome() {
      const token = (this._loadToken || 0) + 1;
      ((this._loadToken = token),
        this.setData({
          viewState: "loading",
          errorMessage: "",
        }));
      const petRepository = getPet();
      const result = await createPetHomeController({
        journeyRepository: getJourney(),
        healthRepository: getHealth(),
        reminderRepository: getReminders(),
        treatmentPlanRepository: getPlans(),
        petRepository: petRepository,
        selectAwarenessReply: selectAwarenessReply,
        now: now,
      }).load({
        includeWelcome: !this._welcomed,
      });
      if (token !== this._loadToken) return;
      if (!result.ok)
        return void this.setData({
          viewState: "error",
          errorMessage: result.error.message,
        });
      if (result.data.redirectToOnboarding)
        return void reLaunch({
          url: "/pages/onboarding/onboarding",
        });
      result.data.reply && (this._welcomed = !0);
      this.applyPetHomeView(result.data);
      if (result.data.reply)
        await invoke(
          petRepository,
          "recordReply",
          [result.data.reply.replyId],
          "这次回应暂时没有记录。",
        );
    },
    applyPetHomeView(home) {
      const rewards = Array.isArray(home.rewards) ? home.rewards : [],
        roomItems = Array.isArray(home.roomItems)
          ? home.roomItems
          : derivePetRoomItems(
              Number.isSafeInteger(home.recordCount) &&
                home.recordCount >= 0
                ? home.recordCount
                : this.data.recordCount,
              Number.isSafeInteger(home.level) && home.level >= 1
                ? home.level
                : this.data.level,
            ),
        tasks = Array.isArray(home.tasks) ? home.tasks : [],
        profile = home.profile || {},
        experienceMode = EXPERIENCE_MODES.includes(home.experienceMode)
          ? home.experienceMode
          : EXPERIENCE_MODES.includes(this.data.experienceMode)
            ? this.data.experienceMode
            : "care-journey",
        modeChanged = experienceMode !== this.data.experienceMode;
      if (modeChanged) {
        cancelReplySession(this);
        this._modeRevision = (this._modeRevision || 0) + 1;
        this._feelingRevision = (this._feelingRevision || 0) + 1;
        this._petSessionHistoryBarrier = null;
        this._successfulPetInteractions = 0;
        this._negativeEncouragementShown = !1;
      }
      const keepInteraction =
        !modeChanged && activePetInteraction(this);
      const patch = {
        ...home,
        experienceMode: experienceMode,
        nickname: profile.nickname || this.data.nickname,
        reducedMotion: Boolean(profile.reducedMotion),
        unlockedItems: unlockedInteractionItems(rewards),
        roomItems: roomItems,
        roomUnlockedItems: roomItems
          .filter((item) => item && item.unlocked)
          .map((item) => item.id),
        gestureHintVisible: !hasSeenGestureHint(),
        reply: keepInteraction ? this.data.reply : home.reply,
        replyVisible: keepInteraction
          ? this.data.replyVisible
          : Boolean(home.reply),
        motion: keepInteraction
          ? this.data.motion
          : "care-journey" === experienceMode && tasks.length
            ? "look-task"
            : "care-journey" === experienceMode &&
                home.reply &&
                home.welcomeUnlocked
              ? "welcome"
              : "breathe",
        expression: keepInteraction
          ? this.data.expression
          : modeChanged
            ? "neutral"
            : this.data.baseExpression || "neutral",
        baseExpression: modeChanged
          ? "neutral"
          : this.data.baseExpression,
        selectedFeelingId: modeChanged
          ? ""
          : this.data.selectedFeelingId,
        care: modeChanged ? initial : this.data.care,
        showFeelings: modeChanged ? !1 : this.data.showFeelings,
        expandedTaskId: modeChanged ? "" : this.data.expandedTaskId,
        saveNotice: modeChanged ? "" : this.data.saveNotice,
        syncNotice: [
          home.syncPending
            ? "care-journey" === experienceMode
              ? "成长记录稍后会自动补齐。"
              : "小屋资料稍后会自动补齐。"
            : "",
          home.taskWarning || "",
        ]
          .filter(Boolean)
          .join(" "),
        viewState: "ready",
        errorMessage: "",
      };
      keepInteraction ? this.setData(patch) : applyPetPose(this, patch);
    },
    onRetry() {
      this.loadPetHome();
    },
    async loadSavedFeeling() {
      const revision = this._feelingRevision || 0,
        modeRevision = this._modeRevision || 0,
        experienceMode = this.data.experienceMode,
        result = await invoke(
          getJourney(),
          "getCompanionFeeling",
          [],
          "暂时没能读取最近的感受。",
        );
      if (
        revision !== (this._feelingRevision || 0) ||
        modeRevision !== (this._modeRevision || 0) ||
        experienceMode !== this.data.experienceMode ||
        !result.ok ||
        !result.data
      )
        return;
      const selected = selectFeeling(result.data.feelingId);
      selected.ok &&
        applyFeelingPresentation(this, selected.data.id, selected.data, {
          saveNotice: "",
        });
    },
    async onFeelingSelect(event) {
      const feelingId = event?.currentTarget?.dataset?.feelingId,
        result = selectFeeling(feelingId);
      if (!result.ok) return;
      this._feelingRevision = (this._feelingRevision || 0) + 1;
      const feelingRevision = this._feelingRevision,
        modeRevision = this._modeRevision || 0,
        experienceMode = this.data.experienceMode;
      const presentation = applyFeelingPresentation(
        this,
        result.data.id,
        result.data,
        { saveNotice: "" },
      );
      applyPetPose(this, {
        expression: presentation.expression,
        motion:
          "concerned" === presentation.expression
            ? "lower-head"
            : "quiet" === presentation.expression
              ? "curl"
              : "look-up",
      });
      const save = await invoke(
        getJourney(),
        "saveCompanionFeeling",
        [result.data.id],
        "这次感受暂时没有留在本机。",
      );
      if (
        feelingRevision !== (this._feelingRevision || 0) ||
        modeRevision !== (this._modeRevision || 0) ||
        experienceMode !== this.data.experienceMode
      )
        return;
      (save.ok ||
        this.setData({
          saveNotice: "这次感受暂时没有留在本机，但我仍然陪着你。",
        }),
        await showReply(this, "share-feeling", {
          feelingId: feelingId,
          eventType: "emotion",
        }));
    },
    async onIntentSelect(event) {
      const intent = event?.currentTarget?.dataset?.intent;
      if ("record-event" !== intent) {
        if ("share-feeling" !== intent)
          return "today-plan" === intent
            ? (applyPetPose(this, {
                showFeelings: !1,
                motion: "look-task",
                expression: "soft",
              }),
              void (await showReply(this, intent, this.data.tasks[0] || {})))
            : void (
                "quiet" === intent &&
                (applyPetPose(this, {
                  showFeelings: !1,
                  motion: "curl",
                  expression: "quiet",
                }),
                await showReply(this, intent, {
                  feelingId: "quiet",
                }))
              );
        applyPetPose(this, {
          showFeelings: !0,
          motion: "listen",
          expression: "soft",
        });
      } else
        navigateTo({
          url: RECORD_ROUTE,
        });
    },
    onPrepareTask(event) {
      const taskId =
        event?.currentTarget?.dataset?.taskId ||
        event?.currentTarget?.dataset?.reminderId;
      this.data.tasks.some(
        (item) => (item.taskId || item.reminderId) === taskId,
      ) &&
        applyPetPose(this, {
          expandedTaskId:
            this.data.expandedTaskId === taskId ? "" : taskId,
          motion: "look-task",
          expression: "soft",
        });
    },
    async onSnoozeTask(event) {
      const taskId =
        event?.currentTarget?.dataset?.taskId ||
        event?.currentTarget?.dataset?.reminderId;
      if (
        !this.data.tasks.some(
          (item) => (item.taskId || item.reminderId) === taskId,
        )
      )
        return;
      const modeRevision = this._modeRevision || 0,
        experienceMode = this.data.experienceMode;
      const result = await invoke(
        getPet(),
        "snoozeReminder",
        [taskId, nextLocalDate(now())],
        "暂时无法隐藏这项安排。",
      );
      if (
        modeRevision !== (this._modeRevision || 0) ||
        experienceMode !== this.data.experienceMode
      )
        return;
      if (!result.ok)
        return void this.setData({
          saveNotice: result.error.message,
        });
      const tasks = this.data.tasks.filter(
        (item) => (item.taskId || item.reminderId) !== taskId,
      );
      applyPetPose(this, {
        tasks: tasks,
        expandedTaskId: "",
        saveNotice: "已收好，明天再看。",
        motion: this.data.canGentleNod ? "gentle-nod" : "breathe",
      });
    },
    onRecordTask(event) {
      const taskId =
          event?.currentTarget?.dataset?.taskId ||
          event?.currentTarget?.dataset?.reminderId,
        task = this.data.tasks.find(
          (item) => (item.taskId || item.reminderId) === taskId,
        );
      task &&
        navigateTo({
          url:
            "treatment-plan" === task.sourceKind
              ? `${CALENDAR_ROUTE}?occurrenceId=${encodeURIComponent(task.sourceId)}`
              : `${RECORD_ROUTE}?reminderId=${encodeURIComponent(task.sourceId || taskId)}`,
        });
    },
    onPetProfile() {
      navigateTo({
        url: PET_PROFILE_ROUTE,
      });
    },
    onOpenAwarenessRecords() {
      navigateTo({
        url: AWARENESS_RECORD_ROUTE,
      });
    },
    onOpenAwarenessLibrary() {
      navigateTo({
        url: AWARENESS_ROUTE,
      });
    },
    handlePetInteraction(value) {
      const normalized = normalizePetInteraction(value);
      if (
        !normalized ||
        !PET_HOME_INTERACTION_TYPES.has(normalized.interactionType)
      )
        return;
      if (
        "item" === normalized.interactionType &&
        !this.data.unlockedItems.includes(normalized.itemId)
      )
        return;
      const current = this._petInteractionState || createPetInteractionState();
      if (
        "reacting" === current.phase &&
        interactionId(current.active) === interactionId(normalized)
      )
        return this._petInteractionPromise;
      invalidateOrdinaryReplies(this);
      const waitingForMotion =
        "reacting" === current.phase && Boolean(current.active);
      return (
        (this._petInteractionState = queuePetInteraction(current, normalized)),
        waitingForMotion
          ? this._petInteractionPromise
          : showPetInteractionReply(this, this._petInteractionState.active)
      );
    },
    onPetInteract(event) {
      return this.handlePetInteraction(event && event.detail);
    },
    async onPetMotionEnd(event) {
      const motionRun = event?.detail?.motionRun;
      if (!Number.isSafeInteger(this._petMotionRun)) return;
      if (Number.isInteger(motionRun)) {
        if (motionRun !== this._petMotionRun) return;
      }
      if ("interaction" !== this._petMotionOwner) {
        this._petMotionRun = null;
        this._petMotionOwner = null;
        return;
      }
      const completed = completePetMotion(this._petInteractionState);
      if (
        ((this._petInteractionState = completed),
        "reacting" === completed.phase && completed.active)
      ) {
        const revision = this._replyRevision || 0,
          activeId = interactionId(completed.active),
          promotedRun = nextPetMotionRun(this),
          pending = this._petInteractionPromise;
        this._petMotionRun = promotedRun;
        pending && (await pending);
        const current = this._petInteractionState;
        if (
          !currentReplyRevision(this, revision) ||
          "reacting" !== current?.phase ||
          interactionId(current.active) !== activeId ||
          this._petMotionRun !== promotedRun
        )
          return;
        return showPetInteractionReply(this, current.active, promotedRun);
      }
      if ("quiet" === completed.phase) {
        this._petMotionRun = null;
        this._petMotionOwner = null;
        return;
      }
      ((this._petInteractionState = dismissPetInteraction()),
        restorePetBase(this));
    },
    onStrokePet() {
      return this.handlePetInteraction({
        interactionType: "stroke",
        hitZone: "body",
        itemId: null,
        direction: "right",
      });
    },
    onQuietWithPet() {
      return this.handlePetInteraction({
        interactionType: "long-press",
        hitZone: "body",
        itemId: null,
        direction: null,
      });
    },
    onDismissGestureHint() {
      (this.setData({
        gestureHintVisible: !1,
      }),
        (function () {
          try {
            getWxApi()?.setStorageSync?.(PET_INTERACTION_HINT_KEY, !0);
          } catch (error) {}
        })());
    },
    onDismissReply() {
      cancelReplySession(this);
    },
    onNavSelect(event) {
      "journey" === event?.detail?.id
        ? navigateFromBottomNav()
        : "record" === event?.detail?.id
          ? callWx("reLaunch", {
              url: CALENDAR_ROUTE,
            })
          : "profile" === event?.detail?.id &&
            callWx("reLaunch", {
              url: PROFILE_ROUTE,
            });
    },
  };
}

("function" == typeof Page &&
  Page(withFontSizePreference(createCompanionPageDefinition())),
  (module.exports = {
    AWARENESS_RECORD_ROUTE: AWARENESS_RECORD_ROUTE,
    AWARENESS_ROUTE: AWARENESS_ROUTE,
    CALENDAR_ROUTE: CALENDAR_ROUTE,
    JOURNEY_ROUTE: JOURNEY_ROUTE,
    PET_PROFILE_ROUTE: PET_PROFILE_ROUTE,
    PROFILE_ROUTE: PROFILE_ROUTE,
    RECORD_ROUTE: RECORD_ROUTE,
    createCompanionPageDefinition: createCompanionPageDefinition,
    createPetHomeController: createPetHomeController,
    nextLocalDate: nextLocalDate,
    selectAwarenessCompanionReply: selectAwarenessCompanionReply,
  }));
