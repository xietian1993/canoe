const {withFontSizePreference: withFontSizePreference} = require("../../services/with-font-size-preference"), {STAGES: STAGES} = require("../../domain/stages"), {createOnboardingState: createOnboardingState, setStep: setStep, selectExperienceMode: selectExperienceMode, selectStage: selectStage, setConsent: setConsent, canContinueToJourney: canContinueToJourney, canFinishOnboarding: canFinishOnboarding} = require("../../domain/onboarding-state"), {getJourneyRepository: getJourneyRepository} = require("../../repositories/journey-repository"), {CONSENT_VERSION: CONSENT_VERSION, isAcceptedConsent: isAcceptedConsent} = require("../../domain/consent"), {CLEAR_LOCAL_ERROR: CLEAR_LOCAL_ERROR, CLEAR_SUCCESS_NOTICE: CLEAR_SUCCESS_NOTICE, createLocalDataClearController: createLocalDataClearController, requestClearConfirmation: requestClearConfirmation, requestReLaunch: requestReLaunch} = require("../../services/local-data-clear"), JOURNEY_ROUTE = "/pages/journey/journey", AWARENESS_ROUTE = "/pages/breast-awareness/breast-awareness";

function success(e) {
    return {
        ok: !0,
        data: e
    };
}

function failure(e, t) {
    return {
        ok: !1,
        error: {
            code: e,
            message: t
        }
    };
}

function isCanonicalStageId(e) {
    return STAGES.some(t => t.id === e);
}

function profileCanEnterJourney(e) {
    return Boolean(e) && isCanonicalStageId(e.stageId) && isAcceptedConsent(e.consent);
}

function safeResult(e, t, a) {
    return e && !0 === e.ok || e && !1 === e.ok && e.error && "string" == typeof e.error.message ? e : failure(t, a);
}

async function invoke(e, t, a, i, n) {
    try {
        return e && "function" == typeof e[t] ? safeResult(await e[t](...a), i, n) : failure(i, n);
    } catch (e) {
        return failure(i, n);
    }
}

function createOnboardingController(e) {
    const t = e && e.repository, a = e && "function" == typeof e.reLaunch ? e.reLaunch : null, i = Boolean(e && e.modeSwitch);
    async function n(e) {
        return a ? await requestReLaunch(e => {
            a(e);
        }, e) ? success(null) : failure("NAVIGATION_FAILED", i ? "暂时没有切换成功，原使用方向已保留。" : "已保存你的选择，请重新打开页面继续。") : success(null);
    }
    return {
        async loadExistingProfile() {
            const e = await invoke(t, "getProfile", [], "PROFILE_READ_FAILED", "暂时没能读取你的阶段记录，请重新加载。");
            if (!e.ok) return Object.assign({}, e, {
                shouldReLaunch: !1
            });
            const a = t && "function" == typeof t.getExperienceMode ? await invoke(t, "getExperienceMode", [], "MODE_READ_FAILED", "暂时没能读取使用方向，请重新加载。") : success("care-journey");
            if (!a.ok) return Object.assign({}, a, {
                shouldReLaunch: !1
            });
            if ("awareness" === a.data && isAcceptedConsent(e.data && e.data.consent)) {
                const t = await n(AWARENESS_ROUTE);
                return t.ok ? {
                    ok: !0,
                    shouldReLaunch: !0,
                    profile: e.data
                } : Object.assign({}, t, {
                    shouldReLaunch: !1
                });
            }
            if (!profileCanEnterJourney(e.data)) return {
                ok: !0,
                shouldReLaunch: !1,
                profile: e.data
            };
            const i = await n(JOURNEY_ROUTE);
            return i.ok ? {
                ok: !0,
                shouldReLaunch: !0,
                profile: e.data
            } : Object.assign({}, i, {
                shouldReLaunch: !1
            });
        },
        async finish(e) {
            if (!canFinishOnboarding(e)) return failure("ONBOARDING_INCOMPLETE", "请先选择使用方向，并单独同意本机保存说明。");
            if (i) return "care-journey" === e.experienceMode && isCanonicalStageId(e.stageId) ? invoke(t, "switchExperienceMode", [ {
                expectedMode: "awareness",
                mode: "care-journey",
                stageId: e.stageId
            }, () => n(JOURNEY_ROUTE) ], "MODE_SWITCH_FAILED", "暂时没有切换成功，原使用方向已保留。") : failure("INVALID_STAGE", "请选择有效的当前阶段。");
            const a = await invoke(t, "saveConsent", [ {
                accepted: !0,
                version: CONSENT_VERSION
            } ], "CONSENT_SAVE_FAILED", "暂时没有保存成功，请再试一次。");
            if (!a.ok) return a;
            const o = await invoke(t, "saveExperienceMode", [ e.experienceMode ], "MODE_SAVE_FAILED", "暂时没有保存成功，请再试一次。");
            if (!o.ok) return o;
            if ("awareness" === e.experienceMode) return n(AWARENESS_ROUTE);
            const r = await invoke(t, "saveStage", [ e.stageId ], "STAGE_SAVE_FAILED", "暂时没有保存成功，请再试一次。");
            return r.ok ? n(JOURNEY_ROUTE) : r;
        }
    };
}

function createStageEditController(e) {
    const t = e && e.repository, a = e && "function" == typeof e.reLaunch ? e.reLaunch : null;
    return {
        async load() {
            const e = await invoke(t, "getProfile", [], "PROFILE_READ_FAILED", "暂时没能读取你的阶段记录，请重新加载。");
            return e.ok ? profileCanEnterJourney(e.data) ? {
                ok: !0,
                data: {
                    fallbackToOnboarding: !1,
                    stageId: e.data.stageId
                }
            } : {
                ok: !0,
                data: {
                    fallbackToOnboarding: !0
                }
            } : e;
        },
        async save(e) {
            if (!isCanonicalStageId(e)) return failure("INVALID_STAGE", "请选择有效的当前阶段。");
            const i = await invoke(t, "saveStage", [ e ], "STAGE_SAVE_FAILED", "暂时没有保存成功，请再试一次。");
            if (!i.ok) return i;
            if (!a) return success(null);
            try {
                return a({
                    url: JOURNEY_ROUTE
                }), success(null);
            } catch (e) {
                return failure("NAVIGATION_FAILED", "已保存你的选择，请重新打开页面继续。");
            }
        }
    };
}

function pageState(e) {
    return {
        onboarding: e,
        canFinish: canFinishOnboarding(e),
        canContinue: 2 !== e.step || canFinishOnboarding(e)
    };
}

function createOnboardingPageDefinition(e) {
    const t = e && "function" == typeof e.getRepository ? e.getRepository : getJourneyRepository, a = e && "function" == typeof e.reLaunch ? e.reLaunch : e => {
        if ("undefined" == typeof wx || "function" != typeof wx.reLaunch) throw new Error("Navigation unavailable");
        return wx.reLaunch(e);
    }, i = e && "function" == typeof e.confirmClearLocalData ? e.confirmClearLocalData : () => requestClearConfirmation(e => "undefined" != typeof wx && "function" == typeof wx.showModal && wx.showModal(e)), n = e && "function" == typeof e.scrollToPrivacy ? e.scrollToPrivacy : e => {
        try {
            return "undefined" != typeof wx && "function" == typeof wx.pageScrollTo && (wx.pageScrollTo(e),
            !0);
        } catch (e) {
            return !1;
        }
    };
    return {
        data: Object.assign({
            stages: STAGES,
            pageMode: "onboarding",
            inlineError: "",
            isSubmitting: !1,
            isLoadingProfile: !0,
            loadFailed: !1,
            isClearing: !1,
            clearError: "",
            clearNotice: "",
            guideStep: "",
            isGuideVisible: !1
        }, pageState(createOnboardingState())),
        async onLoad(e) {
            if (e && "edit-stage" === e.mode) return this.setData({
                pageMode: "edit-stage"
            }), void await this.loadStageEdit();
            this._isModeSwitch = Boolean(e && "choose-care" === e.mode), this._isModeSwitch ? await this.loadCareChoice() : await this.loadExistingProfile();
        },
        async loadCareChoice() {
            const e = await invoke(t(), "getProfile", [], "PROFILE_READ_FAILED", "暂时没能读取本机资料，请重新加载。");
            if (!e.ok) return void this.setData({
                isLoadingProfile: !1,
                loadFailed: !0,
                inlineError: e.error.message
            });
            const a = setStep(createOnboardingState(), 2), i = selectExperienceMode(a.data, "care-journey"), n = isAcceptedConsent(e.data && e.data.consent) ? setConsent(i.data, !0) : i.data;
            this.setData(Object.assign({
                isLoadingProfile: !1,
                loadFailed: !1,
                inlineError: ""
            }, pageState(n)));
        },
        async loadStageEdit() {
            const e = (this._loadToken || 0) + 1;
            this._loadToken = e;
            const i = await createStageEditController({
                repository: t(),
                reLaunch: a
            }).load();
            if (e !== this._loadToken) return;
            if (!i.ok) return void this.setData({
                isLoadingProfile: !1,
                loadFailed: !0,
                inlineError: i.error.message
            });
            if (i.data.fallbackToOnboarding) return void this.setData(Object.assign({
                pageMode: "onboarding",
                isLoadingProfile: !1,
                loadFailed: !1,
                inlineError: ""
            }, pageState(createOnboardingState())));
            const n = setStep(createOnboardingState(), 2), o = setConsent(n.data, !0), r = selectExperienceMode(o, "care-journey"), s = selectStage(r.data, i.data.stageId);
            this.setData(Object.assign({
                isLoadingProfile: !1,
                loadFailed: !1,
                inlineError: ""
            }, pageState(s.data)));
        },
        async loadExistingProfile() {
            const e = (this._loadToken || 0) + 1;
            this._loadToken = e;
            const i = t(), n = createOnboardingController({
                repository: i,
                reLaunch: a
            }), o = await n.loadExistingProfile();
            if (e === this._loadToken && !o.shouldReLaunch) {
                if (this._guidanceStatus = "completed", o.ok && i && "function" == typeof i.getOnboardingGuidance) {
                    const t = await invoke(i, "getOnboardingGuidance", [], "GUIDANCE_READ_FAILED", "操作引导状态暂时无法读取。");
                    if (e !== this._loadToken) return;
                    t.ok && (this._guidanceStatus = t.data.status);
                }
                this.setData({
                    isLoadingProfile: !1,
                    loadFailed: !o.ok,
                    inlineError: o.ok ? "" : o.error.message
                });
            }
        },
        onContinue() {
            if (2 === this.data.onboarding.step && !canFinishOnboarding(this.data.onboarding)) return void this.setData({
                inlineError: "请先选择使用方向，并阅读后自主勾选本机保存说明。"
            });
            const e = setStep(this.data.onboarding, this.data.onboarding.step + 1);
            if (!e.ok) return void this.setData({
                inlineError: e.error.message
            });
            const t = 2 === e.data.step && "pending" === this._guidanceStatus ? {
                guideStep: "stage",
                isGuideVisible: !0
            } : {
                guideStep: "",
                isGuideVisible: !1
            };
            this.setData(Object.assign({
                inlineError: ""
            }, t, pageState(e.data)));
        },
        onBack() {
            const e = setStep(this.data.onboarding, this.data.onboarding.step - 1);
            e.ok && this.setData(Object.assign({
                inlineError: "",
                guideStep: "",
                isGuideVisible: !1
            }, pageState(e.data)));
        },
        onStageSelect(e) {
            const t = selectStage(this.data.onboarding, e.detail.stageId);
            if (!t.ok) return void this.setData({
                inlineError: t.error.message
            });
            const a = this.data.isGuideVisible && "stage" === this.data.guideStep;
            this.setData(Object.assign({
                inlineError: "",
                guideStep: a ? "privacy" : this.data.guideStep
            }, pageState(t.data))), a && n({
                selector: "#onboarding-privacy-target",
                duration: 350
            });
        },
        onExperienceModeSelect(e) {
            const t = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.mode, a = selectExperienceMode(this.data.onboarding, t);
            if (!a.ok) return void this.setData({
                inlineError: a.error.message
            });
            const i = "care-journey" === a.data.experienceMode, o = i && this.data.isGuideVisible && "stage" === this.data.guideStep;
            this.setData(Object.assign({
                inlineError: "",
                guideStep: i ? this.data.guideStep : "privacy",
                isGuideVisible: !!i && this.data.isGuideVisible
            }, pageState(a.data))), o && n({
                selector: "#onboarding-privacy-target",
                duration: 350
            });
        },
        async onConsentChange(e) {
            const a = setConsent(this.data.onboarding, !0 === e.detail.checked), i = a.consentAccepted && this.data.isGuideVisible && "privacy" === this.data.guideStep;
            if (this.setData(Object.assign({
                inlineError: "",
                guideStep: i ? "" : this.data.guideStep,
                isGuideVisible: !i && this.data.isGuideVisible
            }, pageState(a))), i) {
                this._guidanceStatus = "completed";
                const e = t();
                e && "function" == typeof e.saveOnboardingGuidance && await invoke(e, "saveOnboardingGuidance", [ "completed" ], "GUIDANCE_WRITE_FAILED", "操作引导状态暂时无法保存。");
            }
        },
        async onSkipGuide() {
            this.setData({
                guideStep: "",
                isGuideVisible: !1
            }), this._guidanceStatus = "skipped";
            const e = t();
            e && "function" == typeof e.saveOnboardingGuidance && await invoke(e, "saveOnboardingGuidance", [ "skipped" ], "GUIDANCE_WRITE_FAILED", "操作引导状态暂时无法保存。");
        },
        onCancelStageEdit() {
            try {
                a({
                    url: JOURNEY_ROUTE
                });
            } catch (e) {
                this.setData({
                    inlineError: "暂时没有返回成功，请再试一次。"
                });
            }
        },
        async onSaveStageEdit() {
            if (this.data.isSubmitting) return;
            const e = this.data.onboarding.stageId;
            if (!isCanonicalStageId(e)) return void this.setData({
                inlineError: "请选择有效的当前阶段。"
            });
            this.setData({
                isSubmitting: !0,
                inlineError: ""
            });
            const i = await createStageEditController({
                repository: t(),
                reLaunch: a
            }).save(e);
            i.ok || this.setData({
                isSubmitting: !1,
                inlineError: i.error.message
            });
        },
        async onFinish() {
            if (this.data.isSubmitting) return;
            if (!canFinishOnboarding(this.data.onboarding)) return void this.setData({
                inlineError: "请先选择使用方向，并单独同意本机保存说明。"
            });
            this.setData({
                isSubmitting: !0,
                inlineError: ""
            });
            const e = createOnboardingController({
                repository: t(),
                reLaunch: a,
                modeSwitch: !0 === this._isModeSwitch
            }), i = await e.finish(this.data.onboarding);
            i.ok || this.setData({
                isSubmitting: !1,
                inlineError: i.error.message
            });
        },
        onRetry() {
            if (this.data.loadFailed) return this.setData({
                isLoadingProfile: !0,
                inlineError: "",
                loadFailed: !1
            }), void ("edit-stage" === this.data.pageMode ? this.loadStageEdit() : this._isModeSwitch ? this.loadCareChoice() : this.loadExistingProfile());
            "edit-stage" === this.data.pageMode ? this.onSaveStageEdit() : this.onFinish();
        },
        async onClearLocalData() {
            if (this._clearPromise) return this._clearPromise;
            const e = (async () => {
                const e = createLocalDataClearController({
                    repository: t(),
                    confirm: async () => {
                        const e = await i();
                        return e && this.setData({
                            isClearing: !0,
                            clearError: "",
                            clearNotice: ""
                        }), e;
                    }
                }), a = await e.run();
                return a.ok && a.data && a.data.cancelled ? a : a.ok ? (this._loadToken = (this._loadToken || 0) + 1,
                this._guidanceStatus = "pending", this._isModeSwitch = !1, this.setData(Object.assign({
                    pageMode: "onboarding",
                    inlineError: "",
                    isSubmitting: !1,
                    isLoadingProfile: !1,
                    loadFailed: !1,
                    isClearing: !1,
                    clearError: "",
                    clearNotice: CLEAR_SUCCESS_NOTICE,
                    guideStep: "",
                    isGuideVisible: !1
                }, pageState(createOnboardingState()))), a) : (this.setData({
                    isClearing: !1,
                    clearError: CLEAR_LOCAL_ERROR,
                    clearNotice: ""
                }), a);
            })();
            this._clearPromise = e;
            try {
                return await e;
            } finally {
                this._clearPromise = null;
            }
        }
    };
}

"function" == typeof Page && Page(withFontSizePreference(createOnboardingPageDefinition())),
module.exports = {
    CONSENT_VERSION: CONSENT_VERSION,
    JOURNEY_ROUTE: JOURNEY_ROUTE,
    AWARENESS_ROUTE: AWARENESS_ROUTE,
    createOnboardingController: createOnboardingController,
    createOnboardingPageDefinition: createOnboardingPageDefinition,
    createStageEditController: createStageEditController,
    profileCanEnterJourney: profileCanEnterJourney
};